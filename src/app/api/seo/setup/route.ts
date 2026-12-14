import { NextResponse } from 'next/server';
import {
  clientIp,
  createSessionToken,
  isProductionEnv,
  rateLimitCheck,
  rateLimitFail,
  sameOrigin,
  sessionCookieForRequest,
  setupPassword,
} from '@/lib/seo/auth';
import { fail, readBody, safeServerError } from '@/lib/seo/api';

export async function POST(req: Request) {
  if (isProductionEnv()) {
    return fail('First-time setup is disabled in production. Set SEO_ADMIN_PASSWORD and SEO_SESSION_SECRET.', 403);
  }
  if (!sameOrigin(req)) return fail('Cross-site request blocked.', 403);

  const ip = clientIp(req);
  const limit = rateLimitCheck(ip, 'setup');
  if (!limit.ok) {
    return fail('Too many requests. Please try again later.', 429, { 'Retry-After': String(limit.retryAfterSec) });
  }

  const body = await readBody<{ password?: string }>(req, 4_096);
  const password = typeof body?.password === 'string' ? body.password : '';
  try {
    await setupPassword(password, req.headers.get('host'));
  } catch (e) {
    rateLimitFail(ip, 'setup', 5, 15 * 60 * 1000);
    if (e instanceof Error && !('code' in e)) {
      return fail(e.message, 400);
    }
    return safeServerError(e, 'Setup failed.');
  }

  const cookie = sessionCookieForRequest(req);
  const res = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
  res.cookies.set(cookie.name, await createSessionToken(), cookie.options);
  return res;
}
