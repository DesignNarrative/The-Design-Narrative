import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    key: 'service-brand-design',
    label: 'Brand Design',
    path: '/services/brand-design',
    title: 'Brand Design & Identity Agency in Pune | The Design Narrative',
    description:
      'Strategy, naming, logo design, packaging, and visual identity systems crafted to make your business stand out — by The Design Narrative.',
  });
}

export default function BrandDesignLayout({ children }: { children: React.ReactNode }) {
  return children;
}
