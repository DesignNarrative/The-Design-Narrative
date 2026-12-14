import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    key: 'blogs',
    label: 'Blogs',
    path: '/blogs',
    title: 'Insights, Blogs & Resources | The Design Narrative',
    description:
      'Read actionable insights and playbooks on brand strategy, UI/UX design trends, packaging, and SEO growth from The Design Narrative.',
  });
}

export default function BlogsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
