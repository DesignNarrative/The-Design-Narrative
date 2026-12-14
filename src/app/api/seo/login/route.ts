import { NextResponse } from 'next/server';
import {
  authState,
  checkPassword,
  clientIp,
  createSessionToken,
  HOST_SESSION_COOKIE,
  rateLimitCheck,
  rateLimitFail,
  rateLimitReset,
  sameOrigin,
  SESSION_COOKIE,
  sessionCookieForRequest,
} from '@/lib/seo/auth';
import { fail, json, readBody } from '@/lib/seo/api';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail('Cross-site request blocked.', 403);
  const ip = clientIp(req);
  const limit = rateLimitCheck(ip, 'login');
  if (!limit.ok) {
    return fail(
      `Too many attempts. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      429,
      { 'Retry-After': String(limit.retryAfterSec) }
    );
  }
  if (!(await authState()).configured) {
    return fail('Admin authentication is not configured.', 409);
  }

  const body = await readBody<{ password?: string }>(req, 4_096);
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!password || !(await checkPassword(password))) {
    rateLimitFail(ip, 'login');
    await new Promise((r) => setTimeout(r, 400));
    return fail('Incorrect password.', 401);
  }

  rateLimitReset(ip, 'login');
  const cookie = sessionCookieForRequest(req);
  const res = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
  // Clear legacy non-__Host cookie if upgrading to __Host-
  if (cookie.name === HOST_SESSION_COOKIE) {
    res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'strict', secure: true, path: '/', maxAge: 0 });
  }
  res.cookies.set(cookie.name, await createSessionToken(), cookie.options);
  return res;
}

export const GET = () => json({ error: 'Method not allowed' }, 405);
