import type { NextConfig } from "next";

const PRIMARY_ORIGIN = 'https://thedesignnarrative.in';
const isDev = process.env.NODE_ENV !== 'production';

// Content Security Policy calibrated for Next.js 16 App Router, Three.js/WebGL, Unsplash, and Google Maps embed
const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://images.unsplash.com https://maps.gstatic.com https://maps.googleapis.com",
  "font-src 'self' data:",
  "media-src 'self' blob: data:",
  "connect-src 'self' blob: data: https://www.googleapis.com",
  "worker-src 'self' blob:",
  "frame-src 'self' https://maps.google.com https://www.google.com",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join('; ');

const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: cspDirectives,
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'X-Frame-Options',
    value: 'DENY',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  {
    key: 'Cross-Origin-Opener-Policy',
    value: 'same-origin-allow-popups',
  },
  {
    key: 'X-DNS-Prefetch-Control',
    value: 'on',
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
    ],
  },
  async redirects() {
    return [
      // Redirect www.thedesignnarrative.in -> https://thedesignnarrative.in (301 Permanent)
      {
        source: '/:path*',
        has: [
          {
            type: 'host',
            value: 'www.thedesignnarrative.in',
          },
        ],
        destination: `${PRIMARY_ORIGIN}/:path*`,
        statusCode: 301,
      },
      // Redirect default Vercel production domain -> https://thedesignnarrative.in (301 Permanent)
      {
        source: '/:path*',
        has: [
          {
            type: 'host',
            value: 'the-design-narrative.vercel.app',
          },
        ],
        destination: `${PRIMARY_ORIGIN}/:path*`,
        statusCode: 301,
      },
      // Permanent 301 portfolio slug corrections (preserve SEO equity & eliminate incorrect slugs)
      {
        source: '/work/skj-jewellers',
        destination: '/work/ace-hospitals',
        statusCode: 301,
      },
      {
        source: '/work/ace-hospital',
        destination: '/work/ace-hospitals',
        statusCode: 301,
      },
      {
        source: '/work/dds-logistics',
        destination: '/work/dds-dental-clinic',
        statusCode: 301,
      },
      {
        source: '/work/dds',
        destination: '/work/dds-dental-clinic',
        statusCode: 301,
      },
      // Permanent 301 redirects for legacy website URLs (eliminate 404s & consolidate SEO equity)
      {
        source: '/about-us',
        destination: '/about',
        statusCode: 301,
      },
      {
        source: '/our-work',
        destination: '/work',
        statusCode: 301,
      },
      {
        source: '/our-work/othentiq',
        destination: '/work',
        statusCode: 301,
      },
      {
        source: '/our-work/the-fish-thali',
        destination: '/work',
        statusCode: 301,
      },
      {
        source: '/our-work/:slug+',
        destination: '/work',
        statusCode: 301,
      },
      {
        source: '/branding-strategies-for-ai-first-businesses-building-trust-in-the-age-of-artificial-intelligence',
        destination: '/blogs',
        statusCode: 301,
      },
    ];
  },
  async headers() {
    return [
      // Apply global HTTP security headers across all routes
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      // Prevent Google from indexing any *.vercel.app preview/deployment URLs
      {
        source: '/:path*',
        has: [
          {
            type: 'host',
            value: '.*\\.vercel\\.app',
          },
        ],
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
