import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  // /resources renders the exact same component as /blogs, so point canonical to /blogs to prevent duplicate indexing.
  return buildPageMetadata({
    key: 'resources',
    label: 'Resources',
    path: '/resources',
    canonicalPath: '/blogs',
    title: 'Insights, Blogs & Resources | The Design Narrative',
    description:
      'Read actionable insights and playbooks on brand strategy, UI/UX design trends, packaging, and SEO growth from The Design Narrative.',
  });
}

export default function ResourcesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
