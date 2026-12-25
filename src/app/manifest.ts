import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Apexium',
    short_name: 'Apexium',
    description:
      'Bespoke school websites, online admissions, academic reporting, and bursary management for distinguished schools.',
    start_url: '/',
    display: 'standalone',
    background_color: '#132238',
    theme_color: '#132238',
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
