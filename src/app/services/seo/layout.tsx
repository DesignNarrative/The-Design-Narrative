import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    key: 'service-seo',
    label: 'SEO & Growth',
    path: '/services/seo',
    title: 'SEO Services & Organic Growth Agency in Pune | The Design Narrative',
    description:
      'Technical SEO, on-page optimization, local SEO, and search growth strategies that drive qualified organic traffic — by The Design Narrative.',
  });
}

export default function SeoServiceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
