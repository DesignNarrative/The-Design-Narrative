import { PRIMARY_DOMAIN } from '@/lib/seo/metadata';
import { readDb } from '@/lib/seo/store';

export async function GET() {
  const db = await readDb();
  const domain = PRIMARY_DOMAIN;

  if (db.settings.technical.customRobotsTxt?.trim()) {
    const normalizedCustom = db.settings.technical.customRobotsTxt
      .trim()
      .replace(/https?:\/\/(www\.thedesignnarrative\.in|the-design-narrative\.vercel\.app)/gi, PRIMARY_DOMAIN);
    return new Response(normalizedCustom, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }

  const content = `# Robots.txt for ${db.settings.siteName}
User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/seo

# Sitemaps
Sitemap: ${domain}/sitemap.xml
`;

  return new Response(content, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
