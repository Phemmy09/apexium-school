import type { Metadata } from 'next';
import { EB_Garamond, Source_Sans_3 } from 'next/font/google';
import './globals.css';

const sourceSans = Source_Sans_3({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-source-sans',
});

const ebGaramond = EB_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-eb-garamond',
});

export const metadata: Metadata = {
  title: 'Apexium Schools — Websites & Digital Portals for Distinguished Schools',
  description:
    'Bespoke school websites, online admissions, fee management, and parent portals for independent and private schools.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${sourceSans.variable} ${ebGaramond.variable}`}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
