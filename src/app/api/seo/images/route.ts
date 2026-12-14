import { getPageRegistry } from '@/lib/seo/pages';
import { fetchPageContent } from '@/lib/seo/extract';
import { mutateDb, readDb } from '@/lib/seo/store';
import { clientIp, consumeRateLimit } from '@/lib/seo/auth';
import { fail, guard, json, PRIMARY_INTERNAL_ORIGIN, readBody, safeServerError } from '@/lib/seo/api';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isValidImageSrc(v: string): boolean {
  if (!v || v.length > 500 || FORBIDDEN_KEYS.has(v)) return false;
  if (v.startsWith('/') && !v.startsWith('//')) return true;
  return /^https?:\/\//i.test(v);
}

export async function GET(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;

  const ip = clientIp(req);
  const rl = consumeRateLimit(ip, 'images-scan', 10, 5 * 60 * 1000);
  if (!rl.ok) {
    return fail('Image scan rate limit reached. Please wait a moment.', 429, {
      'Retry-After': String(rl.retryAfterSec),
    });
  }

  const db = await readDb();
  const origin = PRIMARY_INTERNAL_ORIGIN(req);
  const registry = getPageRegistry();

  const imageMap = new Map<string, { src: string; pages: string[]; defaultAlt: string | null }>();

  for (const page of registry) {
    try {
      const content = await fetchPageContent(origin, page.path);
      for (const img of content.images) {
        if (!img.src) continue;
        const entry = imageMap.get(img.src) || { src: img.src, pages: [], defaultAlt: img.alt };
        if (!entry.pages.includes(page.label)) {
          entry.pages.push(page.label);
        }
        if (!entry.defaultAlt && img.alt) {
          entry.defaultAlt = img.alt;
        }
        imageMap.set(img.src, entry);
      }
    } catch {
      // Continue even if a single page fails
    }
  }

  const items = Array.from(imageMap.values()).map((item) => {
    const saved = db.imageAlts[item.src];
    return {
      src: item.src,
      pages: item.pages,
      alt: saved?.alt ?? item.defaultAlt ?? '',
      title: saved?.title ?? '',
      isCustom: !!saved,
      updatedAt: saved?.updatedAt ?? null,
    };
  });

  return json({ images: items });
}

export async function POST(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;

  const body = await readBody<{ src?: string; alt?: string; title?: string }>(req, 16_384);
  const src = typeof body?.src === 'string' ? body.src.trim() : '';
  if (!isValidImageSrc(src)) return fail('Invalid image source.');

  const alt = typeof body?.alt === 'string' ? body.alt.trim().slice(0, 300) : '';
  const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 200) : '';

  try {
    const db = await mutateDb(`Updated Alt text for ${src}`, (d) => {
      d.imageAlts[src] = {
        src,
        alt,
        title,
        updatedAt: new Date().toISOString(),
      };
    });

    return json({ ok: true, imageAlt: db.imageAlts[src] });
  } catch (e) {
    return safeServerError(e, 'Could not update image metadata.');
  }
}
