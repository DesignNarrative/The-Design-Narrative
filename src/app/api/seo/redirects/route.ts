import { mutateDb, readDb, sanitizeRedirect } from '@/lib/seo/store';
import { fail, guard, json, readBody, safeServerError } from '@/lib/seo/api';

export async function GET(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;
  const db = await readDb();
  return json({ redirects: db.redirects || [] });
}

export async function POST(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;
  const body = await readBody<{ redirect?: unknown }>(req, 32_768);
  if (!body || typeof body.redirect !== 'object') return fail('Invalid data.');

  const newRule = sanitizeRedirect(body.redirect);
  if (!newRule.source || !newRule.destination) return fail('Invalid redirect source or destination.');

  try {
    const db = await mutateDb(`Added redirect from ${newRule.source} to ${newRule.destination}`, (d) => {
      d.redirects = d.redirects.filter((r) => r.source !== newRule.source);
      d.redirects.unshift(newRule);
    });
    return json({ ok: true, redirects: db.redirects });
  } catch (e) {
    return safeServerError(e, 'Could not save redirect.');
  }
}

export async function PUT(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;
  const body = await readBody<{ id?: string; redirect?: unknown }>(req, 32_768);
  if (!body || typeof body.id !== 'string' || typeof body.redirect !== 'object') return fail('Invalid data.');

  const updated = sanitizeRedirect(body.redirect);
  if (!updated.source || !updated.destination) return fail('Invalid redirect source or destination.');

  try {
    const db = await mutateDb(`Updated redirect ${updated.source}`, (d) => {
      const idx = d.redirects.findIndex((r) => r.id === body.id);
      if (idx >= 0) {
        d.redirects[idx] = { ...d.redirects[idx], ...updated, id: body.id! };
      }
    });
    return json({ ok: true, redirects: db.redirects });
  } catch (e) {
    return safeServerError(e, 'Could not update redirect.');
  }
}

export async function DELETE(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id || id.length > 80) return fail('Missing or invalid redirect id.');

  try {
    const db = await mutateDb(`Deleted redirect ${id}`, (d) => {
      d.redirects = d.redirects.filter((r) => r.id !== id);
    });
    return json({ ok: true, redirects: db.redirects });
  } catch (e) {
    return safeServerError(e, 'Could not delete redirect.');
  }
}
