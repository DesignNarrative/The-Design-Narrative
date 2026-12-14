import type { NextConfig } from "next";

const PRIMARY_ORIGIN = 'https://thedesignnarrative.in';

const nextConfig: NextConfig = {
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
    ];
  },
  async headers() {
    return [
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
