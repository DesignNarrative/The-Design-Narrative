import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    key: 'contact',
    label: 'Say Hello (Contact)',
    path: '/contact',
    title: 'Contact Us | Say Hello | The Design Narrative Pune',
    description:
      'Get in touch with The Design Narrative at our F.C. Road, Pune HQ for branding, UI/UX website design, SEO, and social media collaborations.',
  });
}

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
