import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    key: 'work',
    label: 'Our Work',
    path: '/work',
    title: 'Our Work & Case Studies | The Design Narrative',
    description:
      'Explore branding, packaging, UI/UX website design, and digital campaign case studies crafted by The Design Narrative for ambitious brands.',
  });
}

export default function WorkLayout({ children }: { children: React.ReactNode }) {
  return children;
}
