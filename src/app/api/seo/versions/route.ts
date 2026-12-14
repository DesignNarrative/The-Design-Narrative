import { listVersions, restoreVersion } from '@/lib/seo/store';
import { fail, guard, json, readBody, safeServerError } from '@/lib/seo/api';

export async function GET(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;
  return json({ versions: await listVersions() });
}

export async function POST(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;
  const body = await readBody<{ id?: string }>(req, 4_096);
  if (!body || typeof body.id !== 'string' || body.id.length > 80) return fail('Invalid request.');
  try {
    const db = await restoreVersion(body.id);
    if (!db) return fail('Version not found.', 404);
    return json({ ok: true });
  } catch (e) {
    return safeServerError(e, 'Could not restore version.');
  }
}
