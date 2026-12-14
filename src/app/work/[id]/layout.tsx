import type { Metadata } from 'next';
import { buildPageMetadata, resolveProjectBySlug } from '@/lib/seo/metadata';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const project = resolveProjectBySlug(id);

  if (!project) {
    return {
      title: 'Project Not Found | The Design Narrative',
      alternates: {},
      robots: { index: false, follow: false },
    };
  }

  const displayName = project.id === 'dds-dental-clinic' ? 'DDS Dental Clinic' : project.title;

  return buildPageMetadata({
    key: `work-${project.id}`,
    label: `Case Study: ${displayName}`,
    path: `/work/${project.id}`,
    title: `${displayName} — ${project.category} Case Study | The Design Narrative`,
    description: project.brief,
  });
}

export default function WorkCaseStudyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
