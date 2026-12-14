import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    key: 'careers',
    label: 'Careers',
    path: '/careers',
    title: 'Careers | Join Our Creative Team | The Design Narrative',
    description:
      'Explore open roles in brand design, UI/UX, video editing, SEO, and social media at The Design Narrative in Pune.',
  });
}

export default function CareersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
