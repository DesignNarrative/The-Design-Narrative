import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    key: 'about',
    label: 'About Us',
    path: '/about',
    title: 'About Us | The Design Narrative (TDN)',
    description:
      'Meet The Design Narrative — a strategic brand design company and social media agency in Pune building un-ignorable brands and digital experiences.',
  });
}

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
