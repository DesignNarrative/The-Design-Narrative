import { NextResponse } from 'next/server';
import {
  changePassword,
  checkPassword,
  clientIp,
  createSessionToken,
  rateLimitCheck,
  rateLimitFail,
  rateLimitReset,
  sessionCookieForRequest,
} from '@/lib/seo/auth';
import { fail, guard, readBody, safeServerError } from '@/lib/seo/api';

export async function POST(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;

  const ip = clientIp(req);
  const limit = rateLimitCheck(ip, 'password');
  if (!limit.ok) {
    return fail('Too many attempts. Please wait before trying again.', 429, {
      'Retry-After': String(limit.retryAfterSec),
    });
  }

  const body = await readBody<{ current?: string; next?: string }>(req, 4_096);
  const current = typeof body?.current === 'string' ? body.current : '';
  const next = typeof body?.next === 'string' ? body.next : '';
  if (!current || !(await checkPassword(current))) {
    rateLimitFail(ip, 'password');
    await new Promise((r) => setTimeout(r, 400));
    return fail('Current password is incorrect.', 401);
  }
  try {
    await changePassword(next);
  } catch (e) {
    if (e instanceof Error && !('code' in e)) {
      return fail(e.message, 400);
    }
    return safeServerError(e, 'Could not change password.');
  }

  rateLimitReset(ip, 'password');
  const cookie = sessionCookieForRequest(req);
  const res = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
  res.cookies.set(cookie.name, await createSessionToken(), cookie.options);
  return res;
}
