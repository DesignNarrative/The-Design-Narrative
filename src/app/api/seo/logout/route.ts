import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  HOST_SESSION_COOKIE,
  isSecureRequest,
  revokeSessionToken,
  sameOrigin,
  SESSION_COOKIE,
} from '@/lib/seo/auth';
import { fail } from '@/lib/seo/api';

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail('Cross-site request blocked.', 403);

  const store = await cookies();
  revokeSessionToken(store.get(HOST_SESSION_COOKIE)?.value);
  revokeSessionToken(store.get(SESSION_COOKIE)?.value);

  const secure = isSecureRequest(req);
  const res = NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'strict', secure, path: '/', maxAge: 0 });
  if (secure) {
    res.cookies.set(HOST_SESSION_COOKIE, '', { httpOnly: true, sameSite: 'strict', secure: true, path: '/', maxAge: 0 });
  }
  return res;
}
