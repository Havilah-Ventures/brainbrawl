import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { t } from '@/copy';

// Link-preview images (Phase A B1): the site card and the per-room invite. Drawn on the server
// from the bundled font and mark (next.config.ts traces both into the functions).

import { OG_SIZE } from './og-size';

export { OG_SIZE };

const GOLD = '#FFC53D';
const TEXT = '#F5F7FF';
const SOFT = '#B4BCE3';

async function assets() {
  const root = process.cwd();
  const [font, mark] = await Promise.all([
    readFile(join(root, 'assets', 'fonts', 'unbounded-latin-800-normal.woff')),
    readFile(join(root, 'public', 'brand', 'mark.svg')),
  ]);
  return { font, mark: `data:image/svg+xml;base64,${mark.toString('base64')}` };
}

const stage = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'radial-gradient(circle at 50% 30%, #1D2652 0%, #060918 70%)',
  color: TEXT,
  fontFamily: 'Unbounded',
} as const;

function respond(node: React.ReactElement, font: Buffer) {
  return new ImageResponse(node, {
    ...OG_SIZE,
    fonts: [{ name: 'Unbounded', data: font, weight: 800, style: 'normal' }],
  });
}

/** The site-wide card: the crown, the name and the tagline. */
export async function siteCard() {
  const { font, mark } = await assets();
  return respond(
    <div style={stage}>
      {/* eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by next/og */}
      <img src={mark} width={220} height={220} alt="" />
      <div style={{ display: 'flex', fontSize: 104, marginTop: 18, letterSpacing: -2 }}>
        <span>{t('logo.quiz')}</span>
        <span style={{ marginLeft: 30, color: GOLD }}>{t('logo.crown')}</span>
      </div>
      <div style={{ fontSize: 38, marginTop: 22, color: SOFT }}>{t('app.tagline')}</div>
    </div>,
    font,
  );
}

/** An invite to one room. It shows the code and nothing else about the room or its players. */
export async function inviteCard(code: string) {
  const { font, mark } = await assets();
  return respond(
    <div style={stage}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by next/og */}
        <img src={mark} width={96} height={96} alt="" />
        <div style={{ display: 'flex', fontSize: 52, marginLeft: 22 }}>
          <span>{t('logo.quiz')}</span>
          <span style={{ marginLeft: 16, color: GOLD }}>{t('logo.crown')}</span>
        </div>
      </div>
      <div style={{ fontSize: 76, marginTop: 44 }}>{t('og.invite.title')}</div>
      <div
        style={{
          display: 'flex',
          marginTop: 30,
          padding: '18px 30px 18px 44px',
          border: `4px solid ${GOLD}`,
          borderRadius: 28,
          color: GOLD,
          fontSize: 92,
          letterSpacing: 14,
        }}
      >
        {code}
      </div>
      <div style={{ fontSize: 32, marginTop: 34, color: SOFT }}>{t('og.invite.sub')}</div>
    </div>,
    font,
  );
}

/**
 * A friend's challenge (design guide §16, D5): the day's theme and the score, which the route has
 * checked is one this server signed. Never a question, a name or anything about the sharer.
 */
export async function challengeCard(score: number, theme: string | null) {
  const { font, mark } = await assets();
  return respond(
    <div style={stage}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by next/og */}
        <img src={mark} width={96} height={96} alt="" />
        <div style={{ display: 'flex', fontSize: 52, marginLeft: 22 }}>
          <span>{t('logo.quiz')}</span>
          <span style={{ marginLeft: 16, color: GOLD }}>{t('logo.crown')}</span>
        </div>
      </div>
      <div style={{ fontSize: 34, marginTop: 48, color: SOFT, letterSpacing: 6 }}>
        {t('og.challenge.kicker')}
      </div>
      {theme ? <div style={{ fontSize: 56, marginTop: 14 }}>{theme}</div> : null}
      <div style={{ fontSize: theme ? 84 : 96, marginTop: 18, color: GOLD }}>
        {t('og.challenge.title', { score })}
      </div>
      <div style={{ fontSize: 32, marginTop: 34, color: SOFT }}>{t('og.challenge.sub')}</div>
    </div>,
    font,
  );
}

/**
 * A shared steal (design guide §20, C10): the crown and what happened. A name only when the
 * sharer ticked Show names; never an id, a question or anything else about the crew.
 */
export async function stealCard(kind: 'claimed' | 'stolen', winner: string | null) {
  const { font, mark } = await assets();
  const title =
    kind === 'stolen'
      ? winner
        ? t('og.steal.title', { winner })
        : t('og.steal.titleAnon')
      : winner
        ? t('og.steal.claim', { winner })
        : t('og.steal.claimAnon');
  return respond(
    <div style={stage}>
      {/* eslint-disable-next-line @next/next/no-img-element -- rendered to PNG by next/og */}
      <img src={mark} width={150} height={150} alt="" />
      <div style={{ fontSize: 34, marginTop: 36, color: SOFT, letterSpacing: 6 }}>
        {t('og.steal.kicker')}
      </div>
      <div
        style={{ fontSize: 78, marginTop: 18, color: GOLD, textAlign: 'center', maxWidth: 1040 }}
      >
        {title}
      </div>
      <div style={{ fontSize: 40, marginTop: 30 }}>{t('og.steal.sub')}</div>
    </div>,
    font,
  );
}
