import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    key: 'service-social-media',
    label: 'Social Media Marketing',
    path: '/services/social-media',
    title: 'Social Media Marketing & Management Agency in Pune | The Design Narrative',
    description:
      'Content strategy, reels, creative campaigns, and social media management built to grow brand engagement and demand — by The Design Narrative.',
  });
}

export default function SocialMediaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
