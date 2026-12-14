import 'server-only';
import { isAuthed, isProductionEnv, sameOrigin } from './auth';
import { PRIMARY_DOMAIN } from './metadata';

export { isAuthed, sameOrigin };

/**
 * Returns a trusted origin for internal page inspection (prevents Host-header SSRF).
 * In production, strictly uses PRIMARY_DOMAIN; in local dev, allows localhost/127.0.0.1 only.
 */
export function PRIMARY_INTERNAL_ORIGIN(req: Request): string {
  if (isProductionEnv()) return PRIMARY_DOMAIN;
  try {
    const u = new URL(req.url);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
      return `${u.protocol === 'https:' ? 'https:' : 'http:'}//${u.host}`;
    }
  } catch {
    // fall through
  }
  return PRIMARY_DOMAIN;
}
