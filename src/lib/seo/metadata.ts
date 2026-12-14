import 'server-only';
import type { Metadata } from 'next';
import { PROJECTS, type Project } from '@/data/projects';
import { readDb } from './store';
import { effectiveSnippet } from './snippet';

export const PRIMARY_DOMAIN = 'https://thedesignnarrative.in';

/**
 * Normalizes any path or URL into a canonical URL strictly on https://thedesignnarrative.in.
 * - '/' -> 'https://thedesignnarrative.in/'
 * - '/about' or '/about/' -> 'https://thedesignnarrative.in/about'
 * - Any www.thedesignnarrative.in or *.vercel.app URL -> rewritten to https://thedesignnarrative.in
 */
export function toCanonicalUrl(pathOrUrl: string): string {
  const raw = (pathOrUrl || '/').trim();
  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      if (
        u.hostname === 'thedesignnarrative.in' ||
        u.hostname === 'www.thedesignnarrative.in' ||
        u.hostname.endsWith('.vercel.app')
      ) {
        const cleanPath = u.pathname === '/' ? '/' : u.pathname.replace(/\/+$/, '');
        return `${PRIMARY_DOMAIN}${cleanPath}`;
      }
      return u.toString();
    } catch {
      return `${PRIMARY_DOMAIN}/`;
    }
  }

  const withLeadingSlash = raw.startsWith('/') ? raw : `/${raw}`;
  const cleanPath = withLeadingSlash === '/' ? '/' : withLeadingSlash.replace(/\/+$/, '');
  return `${PRIMARY_DOMAIN}${cleanPath}`;
}

/**
 * Resolves a project by exact slug or legacy alias (matching src/app/work/[id]/page.tsx).
 */
export function resolveProjectBySlug(id: string): Project | undefined {
  return (
    PROJECTS.find((p) => p.id === id) ||
    (id === 'tamanna-punjabi' ? PROJECTS.find((p) => p.id === 'iceboat') : undefined) ||
    (id === 'dangayach' ? PROJECTS.find((p) => p.id === 'dangayach-group') : undefined) ||
    (id === 'citara' || id === 'citara-cinema' ? PROJECTS.find((p) => p.id === 'citara-cinema-showbiz') : undefined) ||
    (id === 'abhinav' ? PROJECTS.find((p) => p.id === 'abhinav-group') : undefined) ||
    (id === 'ace-hospital' ? PROJECTS.find((p) => p.id === 'ace-hospitals') : undefined) ||
    (id === 'dds' ? PROJECTS.find((p) => p.id === 'dds-dental-clinic') : undefined) ||
    (id === 'odaisy' ? PROJECTS.find((p) => p.id === 'odaisy-preschool') : undefined) ||
    (id === 'pinkwest' ? PROJECTS.find((p) => p.id === 'pink-west') : undefined) ||
    (id === 'amtoam' ? PROJECTS.find((p) => p.id === 'am-to-am') : undefined) ||
    (id === 'pink-walk' ? PROJECTS.find((p) => p.id === 'pinkwalk') : undefined) ||
    (id === 'dream-space' ? PROJECTS.find((p) => p.id === 'dream-space-architects') : undefined) ||
    (id === 'dnl' ? PROJECTS.find((p) => p.id === 'dnl-properties') : undefined) ||
    (id === 'rel-group' || id === 'rural-enhancers' ? PROJECTS.find((p) => p.id === 'rel') : undefined)
  );
}

interface BuildMetadataOptions {
  key: string;
  label: string;
  path: string;
  title: string;
  description: string;
  canonicalPath?: string;
}

export async function buildPageMetadata(opts: BuildMetadataOptions): Promise<Metadata> {
  const db = await readDb();
  const seo = db.pages[opts.key];

  const resolved = seo
    ? effectiveSnippet(seo, db.settings, opts.label, {
        title: opts.title,
        description: opts.description,
      })
    : { title: opts.title, description: opts.description };

  const canonical = toCanonicalUrl(seo?.canonical?.trim() || opts.canonicalPath || opts.path);

  const ogTitle = seo?.og?.title?.trim() || resolved.title;
  const ogDescription = seo?.og?.description?.trim() || resolved.description;
  const ogImage = seo?.og?.image?.trim() || db.settings.defaultOgImage?.trim() || undefined;

  const robots = seo?.robots
    ? {
        index: seo.robots.index,
        follow: seo.robots.follow,
        noarchive: seo.robots.noarchive || undefined,
        nosnippet: seo.robots.nosnippet || undefined,
      }
    : {
        index: true,
        follow: true,
      };

  return {
    title: resolved.title,
    description: resolved.description,
    alternates: {
      canonical,
    },
    robots,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: canonical,
      siteName: db.settings.siteName || 'The Design Narrative',
      type: 'website',
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
    },
    twitter: {
      card: seo?.twitter?.card || 'summary_large_image',
      title: seo?.twitter?.title?.trim() || ogTitle,
      description: seo?.twitter?.description?.trim() || ogDescription,
      ...(seo?.twitter?.image?.trim()
        ? { images: [seo.twitter.image.trim()] }
        : ogImage
          ? { images: [ogImage] }
          : {}),
    },
  };
}
