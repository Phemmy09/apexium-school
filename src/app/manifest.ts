import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Apexium School OS',
    short_name: 'Apexium',
    description:
      'Multi-school website, admissions, parent & student portal, smart attendance, CBT exams, and bursary suite.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0D1017',
    theme_color: '#0D1017',
    orientation: 'portrait-primary',
    icons: [
      {
        src: '/icons/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };
}
