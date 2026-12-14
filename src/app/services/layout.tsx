import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    key: 'services',
    label: 'Services',
    path: '/services',
    title: 'Our Services | Branding, UI/UX, SEO & Social Media | The Design Narrative',
    description:
      'Explore end-to-end brand design, UI/UX web design, technical SEO, and social media marketing services by The Design Narrative in Pune.',
  });
}

export default function ServicesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
