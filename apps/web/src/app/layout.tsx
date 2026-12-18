import type { Metadata, Viewport } from 'next';
import { Inter, Unbounded } from 'next/font/google';
import type { ReactNode } from 'react';
import { ArenaBackdrop } from '@/components/brand/arena-backdrop';
import { t } from '@/copy';
import '@/styles/globals.css';

// Downloaded at build time and served from our own domain: players' browsers never call Google.
const unbounded = Unbounded({
  subsets: ['latin'],
  weight: ['700', '800'],
  variable: '--font-unbounded',
  display: 'swap',
});
const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: t('app.name'), template: `%s · ${t('app.name')}` },
  description: t('app.description'),
  applicationName: t('app.name'),
};

export const viewport: Viewport = {
  themeColor: '#060918',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${unbounded.variable} ${inter.variable}`}>
      <body>
        <ArenaBackdrop />
        {children}
      </body>
    </html>
  );
}
