import 'server-only';
import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { cookies, headers } from 'next/headers';

const DATA_DIR = path.join(process.cwd(), 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'seo-config.json');

export const SESSION_COOKIE = 'tdn_seo_session';
export const HOST_SESSION_COOKIE = '__Host-tdn_seo_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 4; // 4 hours
export const MIN_PASSWORD_LENGTH = 12;
const MIN_SECRET_LENGTH = 32;

const FIXED_COMPARE_KEY = crypto.randomBytes(32);

interface AuthConfig {
  /** scrypt hash: salt:hash (hex) */
  passwordHash: string;
  /** random secret used to sign session cookies; rotated on password change */
  sessionSecret: string;
  createdAt: string;
}

export function isProductionEnv(): boolean {
  return Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production';
}

function hasValidEnvAuth(): boolean {
  const pw = process.env.SEO_ADMIN_PASSWORD ?? '';
  const sec = process.env.SEO_SESSION_SECRET ?? '';
  return pw.length >= MIN_PASSWORD_LENGTH && sec.length >= MIN_SECRET_LENGTH;
}

async function readLocalDevConfig(): Promise<AuthConfig | null> {
  // Never fall back to file-based credentials in production
  if (isProductionEnv()) return null;
  try {
    return JSON.parse(await fs.readFile(CONFIG_FILE, 'utf8')) as AuthConfig;
  } catch {
    return null;
  }
}

async function writeLocalDevConfig(cfg: AuthConfig) {
  if (isProductionEnv()) {
    throw new Error('File-based credentials are disabled in production. Use environment variables.');
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${CONFIG_FILE}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(cfg, null, 2), { encoding: 'utf8', mode: 0o600 });
  await fs.rename(tmp, CONFIG_FILE);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `${salt}:${hash}`;
}

function verifyHash(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash || !/^[0-9a-f]{32}$/i.test(salt) || !/^[0-9a-f]{128}$/i.test(hash)) return false;
  const attempt = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  const expected = Buffer.from(hash, 'hex');
  return attempt.length === expected.length && crypto.timingSafeEqual(attempt, expected);
}

/** Constant-time string comparison that does NOT leak string length. */
function constantTimeEqual(a: string, b: string): boolean {
  const ha = crypto.createHmac('sha256', FIXED_COMPARE_KEY).update(a).digest();
  const hb = crypto.createHmac('sha256', FIXED_COMPARE_KEY).update(b).digest();
  return crypto.timingSafeEqual(ha, hb) && a.length === b.length;
}

/** In production, requires both SEO_ADMIN_PASSWORD (>=12 chars) and SEO_SESSION_SECRET (>=32 chars). */
export async function authState(): Promise<{ configured: boolean; viaEnv: boolean }> {
  if (hasValidEnvAuth()) return { configured: true, viaEnv: true };
  if (isProductionEnv()) return { configured: false, viaEnv: true };
  return { configured: !!(await readLocalDevConfig()), viaEnv: false };
}

function isLocalHost(host: string | null): boolean {
  const h = (host ?? '').split(':')[0].toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1';
}

export function passwordProblem(pw: string): string | null {
  if (pw.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (!/[a-z]/i.test(pw) || !/[0-9]/.test(pw)) return 'Use a mix of letters and numbers.';
  return null;
}

/** First-time password creation. Strictly disabled in production; allowed only on localhost in dev. */
export async function setupPassword(password: string, host: string | null) {
  if (isProductionEnv() || !isLocalHost(host)) {
    throw new Error(
      'First-time setup is disabled in production. Configure SEO_ADMIN_PASSWORD and SEO_SESSION_SECRET environment variables.'
    );
  }
  if ((await authState()).configured) throw new Error('Admin password is already set.');
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  await writeLocalDevConfig({
    passwordHash: hashPassword(password),
    sessionSecret: crypto.randomBytes(48).toString('hex'),
    createdAt: new Date().toISOString(),
  });
}

// Cache derived 32-byte HMAC key per raw secret fingerprint so requests stay sub-millisecond
let cachedKeyFingerprint = '';
let cachedDerivedKey: Buffer | null = null;

async function getDerivedSigningKey(): Promise<Buffer | null> {
  let rawSecret: string | null = null;
  if (hasValidEnvAuth()) {
    rawSecret = process.env.SEO_SESSION_SECRET!;
  } else if (!isProductionEnv()) {
    rawSecret = (await readLocalDevConfig())?.sessionSecret ?? null;
  }
  if (!rawSecret || rawSecret.length < MIN_SECRET_LENGTH) return null;

  const fingerprint = crypto.createHash('sha256').update(rawSecret).digest('hex');
  if (cachedDerivedKey && cachedKeyFingerprint === fingerprint) {
    return cachedDerivedKey;
  }
  cachedDerivedKey = crypto.scryptSync(rawSecret, 'tdn-seo-session-key-v2', 32);
  cachedKeyFingerprint = fingerprint;
  return cachedDerivedKey;
}

export async function checkPassword(password: string): Promise<boolean> {
  if (!password || password.length > 512) return false;
  if (hasValidEnvAuth()) {
    return constantTimeEqual(password, process.env.SEO_ADMIN_PASSWORD!);
  }
  if (isProductionEnv()) return false;
  const cfg = await readLocalDevConfig();
  return cfg ? verifyHash(password, cfg.passwordHash) : false;
}

export async function changePassword(newPassword: string) {
  if (isProductionEnv() || hasValidEnvAuth()) {
    throw new Error('Password is managed via SEO_ADMIN_PASSWORD and SEO_SESSION_SECRET environment variables.');
  }
  const problem = passwordProblem(newPassword);
  if (problem) throw new Error(problem);
  const cfg = await readLocalDevConfig();
  if (!cfg) throw new Error('Admin is not set up.');
  await writeLocalDevConfig({
    ...cfg,
    passwordHash: hashPassword(newPassword),
    sessionSecret: crypto.randomBytes(48).toString('hex'),
  });
}

/* ---- Server-side session token revocation (in-memory per instance) ---- */
const revokedJtis = new Map<string, number>(); // jti -> expMs

function pruneRevoked(now: number) {
  if (revokedJtis.size < 256) return;
  for (const [jti, exp] of revokedJtis) {
    if (exp <= now) revokedJtis.delete(jti);
  }
}

function signPayload(payload: string, key: Buffer): string {
  return crypto.createHmac('sha256', key).update(payload).digest('hex');
}

export async function createSessionToken(): Promise<string> {
  const key = await getDerivedSigningKey();
  if (!key) throw new Error('Admin authentication is not configured.');
  const now = Date.now();
  const exp = now + SESSION_TTL_MS;
  const jti = crypto.randomBytes(16).toString('hex');
  const payload = `v2.${now}.${exp}.${jti}`;
  return `${payload}.${signPayload(payload, key)}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token || token.length > 256) return false;
  const key = await getDerivedSigningKey();
  if (!key) return false;

  const parts = token.split('.');
  if (parts.length !== 5 || parts[0] !== 'v2') return false;

  const iat = Number(parts[1]);
  const exp = Number(parts[2]);
  const jti = parts[3];
  const sig = parts[4];

  if (!Number.isInteger(iat) || !Number.isInteger(exp) || !/^[0-9a-f]{32}$/.test(jti) || !/^[0-9a-f]{64}$/.test(sig)) {
    return false;
  }

  const payload = `v2.${parts[1]}.${parts[2]}.${jti}`;
  if (!constantTimeEqual(sig, signPayload(payload, key))) return false;

  const now = Date.now();
  if (iat > now + 60_000) return false; // reject future-dated tokens
  if (exp <= now) return false; // expired
  if (exp - iat > SESSION_TTL_MS || exp < iat) return false; // reject forged excessive TTL
  if (revokedJtis.has(jti)) return false;

  return true;
}

export function revokeSessionToken(token: string | undefined) {
  if (!token) return;
  const parts = token.split('.');
  if (parts.length === 5 && parts[0] === 'v2') {
    const exp = Number(parts[2]);
    const jti = parts[3];
    if (Number.isFinite(exp) && /^[0-9a-f]{32}$/.test(jti)) {
      pruneRevoked(Date.now());
      revokedJtis.set(jti, exp);
    }
  }
}

export function isSecureRequest(req?: Request): boolean {
  if (Boolean(process.env.VERCEL)) return true;
  if (!req) return false;
  const xfProto = (req.headers.get('x-forwarded-proto') ?? '').split(',')[0].trim().toLowerCase();
  if (xfProto === 'https') return true;
  return req.url.startsWith('https://');
}

export function sessionCookieForRequest(req?: Request, maxAgeSeconds = SESSION_TTL_MS / 1000) {
  const secure = isSecureRequest(req);
  return {
    name: secure ? HOST_SESSION_COOKIE : SESSION_COOKIE,
    options: {
      httpOnly: true,
      sameSite: 'strict' as const,
      secure,
      path: '/',
      maxAge: maxAgeSeconds,
    },
  };
}

export async function isAuthed(): Promise<boolean> {
  const store = await cookies();
  const hdrs = await headers();
  const xfProto = (hdrs.get('x-forwarded-proto') ?? '').split(',')[0].trim().toLowerCase();
  const mustUseHostCookie = Boolean(process.env.VERCEL) || xfProto === 'https';

  const hostToken = store.get(HOST_SESSION_COOKIE)?.value;
  if (hostToken) return verifySessionToken(hostToken);
  if (mustUseHostCookie) return false;

  const devToken = store.get(SESSION_COOKIE)?.value;
  return verifySessionToken(devToken);
}

/**
 * Strict CSRF same-origin validation for all state-changing requests (POST/PUT/DELETE/PATCH).
 * Rejects cross-site Fetch Metadata and requires Origin (or Referer fallback) to match Host.
 */
export function sameOrigin(req: Request): boolean {
  const fetchSite = (req.headers.get('sec-fetch-site') ?? '').toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return false;
  }

  const host = (req.headers.get('host') ?? '').trim().toLowerCase();
  if (!host) return false;

  const origin = req.headers.get('origin');
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === host;
    } catch {
      return false;
    }
  }

  const referer = req.headers.get('referer');
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === host;
    } catch {
      return false;
    }
  }

  // Require Origin or Referer on all mutating requests
  return false;
}

/* ---- Bounded Rate Limiter (per IP + bucket) ---- */
interface RateRecord {
  count: number;
  first: number;
  lockedUntil: number;
}

const rateBuckets = new Map<string, RateRecord>();
const MAX_RATE_RECORDS = 2000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 6;

function pruneRateBuckets(now: number) {
  if (rateBuckets.size < MAX_RATE_RECORDS) return;
  for (const [k, v] of rateBuckets) {
    if (v.lockedUntil <= now && now - v.first > LOGIN_WINDOW_MS) {
      rateBuckets.delete(k);
    }
  }
  // Hard cap fallback (evict oldest)
  while (rateBuckets.size >= MAX_RATE_RECORDS) {
    const oldestKey = rateBuckets.keys().next().value;
    if (!oldestKey) break;
    rateBuckets.delete(oldestKey);
  }
}

export function rateLimitCheck(ip: string, bucket = 'login'): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const rec = rateBuckets.get(`${bucket}:${ip}`);
  if (rec && rec.lockedUntil > now) {
    return { ok: false, retryAfterSec: Math.ceil((rec.lockedUntil - now) / 1000) };
  }
  return { ok: true, retryAfterSec: 0 };
}

export function rateLimitFail(
  ip: string,
  bucket = 'login',
  maxAttempts = LOGIN_MAX_ATTEMPTS,
  windowMs = LOGIN_WINDOW_MS
) {
  const now = Date.now();
  pruneRateBuckets(now);
  const key = `${bucket}:${ip}`;
  const rec = rateBuckets.get(key);
  if (!rec || now - rec.first > windowMs) {
    rateBuckets.set(key, { count: 1, first: now, lockedUntil: 0 });
    return;
  }
  rec.count += 1;
  if (rec.count >= maxAttempts) rec.lockedUntil = now + windowMs;
}

export function rateLimitReset(ip: string, bucket = 'login') {
  rateBuckets.delete(`${bucket}:${ip}`);
}

/** Fixed-window request throttler for expensive endpoints (e.g. PageSpeed, bulk image scan). */
export function consumeRateLimit(
  ip: string,
  bucket: string,
  maxRequests: number,
  windowMs: number
): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  pruneRateBuckets(now);
  const key = `${bucket}:${ip}`;
  const rec = rateBuckets.get(key);
  if (!rec || now - rec.first > windowMs) {
    rateBuckets.set(key, { count: 1, first: now, lockedUntil: 0 });
    return { ok: true, retryAfterSec: 0 };
  }
  if (rec.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((rec.first + windowMs - now) / 1000));
    return { ok: false, retryAfterSec };
  }
  rec.count += 1;
  return { ok: true, retryAfterSec: 0 };
}

/**
 * Extracts client IP safely: prioritizes Vercel's non-spoofable x-real-ip header,
 * falling back to the rightmost entry of x-forwarded-for.
 */
export function clientIp(req: Request): string {
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);

  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const parts = xff
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1].slice(0, 64);
  }
  return 'local';
}
