import { findPage } from '@/lib/seo/pages';
import { fetchPageContent } from '@/lib/seo/extract';
import { fail, guard, json, PRIMARY_INTERNAL_ORIGIN } from '@/lib/seo/api';

type Ctx = { params: Promise<{ key: string }> };

/** Fetches what the live page actually renders (headings, text, images, links, current meta tags). */
export async function GET(req: Request, { params }: Ctx) {
  const blocked = await guard(req);
  if (blocked) return blocked;
  const { key } = await params;
  const entry = findPage(key);
  if (!entry) return fail('Unknown page.', 404);
  try {
    // Both origin and path come strictly from trusted server constants/registry (no SSRF).
    const content = await fetchPageContent(PRIMARY_INTERNAL_ORIGIN(req), entry.path);
    return json({ content });
  } catch {
    return fail('Could not read the target page.', 502);
  }
}
