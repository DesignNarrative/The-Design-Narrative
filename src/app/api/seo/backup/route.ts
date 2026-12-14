import { importDb, readDb } from '@/lib/seo/store';
import { fail, guard, json, readBody, safeServerError } from '@/lib/seo/api';

/** Download a full JSON backup. */
export async function GET(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;
  const db = await readDb();
  return new Response(JSON.stringify(db, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="seo-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/** Restore from an exported backup. */
export async function POST(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;
  const body = await readBody(req, 2_000_000);
  if (!body) return fail('Invalid or oversized backup payload.');
  try {
    await importDb(body);
  } catch (e) {
    if (e instanceof Error && e.message === 'Not a valid SEO database export.') {
      return fail(e.message, 400);
    }
    return safeServerError(e, 'Database import failed.');
  }
  return json({ ok: true });
}
