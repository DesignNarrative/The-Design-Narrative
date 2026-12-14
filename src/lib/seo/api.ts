import 'server-only';
import { NextResponse } from 'next/server';
import { isAuthed, PRIMARY_INTERNAL_ORIGIN, sameOrigin } from './api-helpers';

export { PRIMARY_INTERNAL_ORIGIN };

export const json = (data: unknown, status = 200, extraHeaders?: Record<string, string>) =>
  NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });

export const fail = (message: string, status = 400, extraHeaders?: Record<string, string>) =>
  json({ error: message }, status, extraHeaders);

/** Maps unexpected internal/filesystem exceptions (e.g. EROFS on serverless) to safe client errors. */
export function safeServerError(err: unknown, fallbackMessage = 'Operation could not be completed.'): NextResponse {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
  if (code === 'EROFS' || code === 'EACCES' || code === 'EPERM') {
    return fail(
      'Runtime filesystem writes are disabled in serverless production. Edit SEO files locally and deploy via Git.',
      503
    );
  }
  return fail(fallbackMessage, 500);
}

/**
 * Returns a Response if the request must be rejected, otherwise null.
 * Every SEO API route (except login/setup/session) calls this first.
 */
export async function guard(req: Request): Promise<NextResponse | null> {
  if (req.method !== 'GET' && req.method !== 'HEAD' && !sameOrigin(req)) {
    return fail('Cross-site request blocked.', 403);
  }
  if (!(await isAuthed())) return fail('Please sign in.', 401);
  return null;
}

export async function readBody<T = Record<string, unknown>>(req: Request, maxBytes = 500_000): Promise<T | null> {
  try {
    const contentLength = Number(req.headers.get('content-length') ?? '0');
    if (Number.isFinite(contentLength) && contentLength > maxBytes) return null;

    const text = await req.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) return null;
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as T;
  } catch {
    return null;
  }
}
