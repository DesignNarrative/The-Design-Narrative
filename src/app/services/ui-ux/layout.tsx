import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    key: 'service-ui-ux',
    label: 'UI/UX Design',
    path: '/services/ui-ux',
    title: 'UI/UX & Website Design Agency in Pune | The Design Narrative',
    description:
      'High-converting UI/UX design and custom web experiences engineered for speed, clarity, and scalable business growth by The Design Narrative.',
  });
}

export default function UiUxLayout({ children }: { children: React.ReactNode }) {
  return children;
}
