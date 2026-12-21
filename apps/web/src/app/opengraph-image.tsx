import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { t } from '@/copy';

/** The site-wide link preview: what a shared Quiz Crown link shows in chat apps (Phase A, B1). */
export const alt = t('og.alt');
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpenGraphImage() {
  const root = process.cwd();
  const [font, mark] = await Promise.all([
    readFile(join(root, 'assets', 'fonts', 'unbounded-latin-800-normal.woff')),
    readFile(join(root, 'public', 'brand', 'mark.svg')),
  ]);
  const markSrc = `data:image/svg+xml;base64,${mark.toString('base64')}`;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'radial-gradient(circle at 50% 30%, #1D2652 0%, #060918 70%)',
        color: '#F5F7FF',
        fontFamily: 'Unbounded',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by next/og */}
      <img src={markSrc} width={220} height={220} alt="" />
      <div style={{ display: 'flex', fontSize: 104, marginTop: 18, letterSpacing: -2 }}>
        <span>{t('logo.quiz')}</span>
        <span style={{ marginLeft: 30, color: '#FFC53D' }}>{t('logo.crown')}</span>
      </div>
      <div style={{ fontSize: 38, marginTop: 22, color: '#B4BCE3' }}>{t('app.tagline')}</div>
    </div>,
    { ...size, fonts: [{ name: 'Unbounded', data: font, weight: 800, style: 'normal' }] },
  );
}
