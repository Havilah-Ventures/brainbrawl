import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { tv } from '@/copy/tv';
import { tvEnabled } from '@/env';
import { TvApp } from '@/features/tv/tv-app';

export const metadata: Metadata = {
  title: tv('tv.title'),
  robots: { index: false, follow: false },
};

/** TV and big screen (ADR-0035, design guide §21): off unless `TV_MODE=on`. */
export default async function TvPage() {
  await connection();
  if (!tvEnabled()) notFound();
  return <TvApp />;
}
