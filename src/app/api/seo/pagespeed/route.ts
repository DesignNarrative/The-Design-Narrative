import { PRIMARY_DOMAIN } from '@/lib/seo/metadata';
import { clientIp, consumeRateLimit } from '@/lib/seo/auth';
import { fail, guard, json } from '@/lib/seo/api';

const SAFE_PATH_RE = /^\/[a-zA-Z0-9\-_/]*$/;

export async function GET(req: Request) {
  const blocked = await guard(req);
  if (blocked) return blocked;

  const ip = clientIp(req);
  const rl = consumeRateLimit(ip, 'pagespeed', 10, 10 * 60 * 1000);
  if (!rl.ok) {
    return fail('PageSpeed rate limit reached. Please try again in a few minutes.', 429, {
      'Retry-After': String(rl.retryAfterSec),
    });
  }

  const { searchParams } = new URL(req.url);
  const rawPath = (searchParams.get('path') || '/').trim();
  if (!SAFE_PATH_RE.test(rawPath) || rawPath.includes('//') || rawPath.includes('..') || rawPath.length > 200) {
    return fail('Invalid page path.', 400);
  }

  const strategy = searchParams.get('strategy') === 'desktop' ? 'desktop' : 'mobile';
  const targetUrl = `${PRIMARY_DOMAIN}${rawPath}`;

  try {
    const apiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(
      targetUrl
    )}&strategy=${strategy}&category=PERFORMANCE&category=SEO&category=ACCESSIBILITY&category=BEST_PRACTICES`;

    const res = await fetch(apiUrl, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(45000),
    });

    if (!res.ok) {
      return fail(`Google PageSpeed API returned HTTP ${res.status}.`, 502);
    }

    const data = await res.json();
    const lighthouse = data.lighthouseResult;

    const scores = {
      performance: Math.round((lighthouse?.categories?.performance?.score ?? 0) * 100),
      seo: Math.round((lighthouse?.categories?.seo?.score ?? 0) * 100),
      accessibility: Math.round((lighthouse?.categories?.accessibility?.score ?? 0) * 100),
      bestPractices: Math.round((lighthouse?.categories?.['best-practices']?.score ?? 0) * 100),
    };

    const metrics = {
      lcp: lighthouse?.audits?.['largest-contentful-paint']?.displayValue ?? 'N/A',
      cls: lighthouse?.audits?.['cumulative-layout-shift']?.displayValue ?? 'N/A',
      fcp: lighthouse?.audits?.['first-contentful-paint']?.displayValue ?? 'N/A',
      tbt: lighthouse?.audits?.['total-blocking-time']?.displayValue ?? 'N/A',
      speedIndex: lighthouse?.audits?.['speed-index']?.displayValue ?? 'N/A',
    };

    return json({ ok: true, targetUrl, strategy, scores, metrics });
  } catch {
    return fail('PageSpeed audit timed out or could not reach Google PageSpeed API.', 504);
  }
}
