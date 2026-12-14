import { mutateDb, sanitizeSettings } from '@/lib/seo/store';
import { fail, guard, json, readBody, safeServerError } from '@/lib/seo/api';

export async function PUT(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;
  const body = await readBody<{ settings?: unknown }>(req, 100_000);
  if (!body || typeof body.settings !== 'object') return fail('Invalid data.');
  const settings = sanitizeSettings(body.settings);
  try {
    const db = await mutateDb('Edited site-wide settings', (d) => {
      d.settings = settings;
    });
    return json({ ok: true, settings: db.settings });
  } catch (e) {
    return safeServerError(e, 'Could not save settings.');
  }
}
