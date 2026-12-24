import type { Metadata, Viewport } from 'next';
import { Bodoni_Moda, Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { ArenaBackdrop } from '@/components/brand/arena-backdrop';
import { siteMetadata } from '@/lib/site-metadata';
import '@/styles/globals.css';

// Downloaded at build time and served from our own domain: players' browsers never call Google.
// The crown room (ADR-0043): Bodoni Moda for display. Its optical-size axis is left out: with
// it, thin strokes vanish at large sizes.
const bodoni = Bodoni_Moda({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-bodoni',
  display: 'swap',
});
const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = siteMetadata;

export const viewport: Viewport = {
  themeColor: '#0a0712',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${bodoni.variable} ${inter.variable}`}>
      <body>
        <ArenaBackdrop />
        {children}
      </body>
    </html>
  );
}
