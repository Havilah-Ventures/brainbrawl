import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { t } from '@/copy';

// Link-preview images (Phase A B1) in the crown room (ADR-0043): words in Bodoni Moda on the
// room's dark, a gold hairline, no crown picture and no cards. Drawn on the server from the
// bundled fonts (next.config.ts traces them into the functions). Colours are the tokens' values.

import { OG_SIZE } from './og-size';

export { OG_SIZE };

const BASE = '#0a0712';
const TEXT = '#f4ead6';
const SOFT = '#ddd3c1';
const GOLD = '#e2b35a';

async function fonts() {
  const dir = join(process.cwd(), 'assets', 'fonts');
  const [regular, italic] = await Promise.all([
    readFile(join(dir, 'bodoni-moda-latin-400-normal.woff')),
    readFile(join(dir, 'bodoni-moda-latin-500-italic.woff')),
  ]);
  return [
    { name: 'Bodoni', data: regular, weight: 400 as const, style: 'normal' as const },
    { name: 'Bodoni', data: italic, weight: 500 as const, style: 'italic' as const },
  ];
}

const stage = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '0 90px',
  background: BASE,
  color: TEXT,
  fontFamily: 'Bodoni',
  textAlign: 'center',
} as const;

/** Small gold capitals over the title. */
const kicker = { fontSize: 30, color: GOLD, letterSpacing: 8 } as const;

/** The gold hairline under the name: the one gold mark on every card. */
function Rule() {
  return <div style={{ width: 160, height: 3, marginTop: 34, background: GOLD }} />;
}

/** The name in words, never the crown mark (one crown per screen). */
function Wordmark({ size }: { size: number }) {
  return <div style={{ fontSize: size, letterSpacing: 1 }}>{t('app.name')}</div>;
}

async function respond(node: React.ReactElement) {
  return new ImageResponse(node, { ...OG_SIZE, fonts: await fonts() });
}

/** The site-wide card: the name, a gold rule and the tagline. */
export async function siteCard() {
  return respond(
    <div style={stage}>
      <Wordmark size={132} />
      <Rule />
      <div
        style={{ fontSize: 48, marginTop: 34, color: SOFT, fontStyle: 'italic', fontWeight: 500 }}
      >
        {t('app.tagline')}
      </div>
    </div>,
  );
}

/** An invite to one room. It shows the code and nothing else about the room or its players. */
export async function inviteCard(code: string) {
  return respond(
    <div style={stage}>
      <Wordmark size={44} />
      <div style={{ fontSize: 84, marginTop: 40 }}>{t('og.invite.title')}</div>
      <div
        style={{
          display: 'flex',
          marginTop: 26,
          paddingBottom: 10,
          borderBottom: `3px solid ${GOLD}`,
          fontSize: 150,
          letterSpacing: 18,
        }}
      >
        {code}
      </div>
      <div style={{ fontSize: 36, marginTop: 36, color: SOFT }}>{t('og.invite.sub')}</div>
    </div>,
  );
}

/**
 * A friend's challenge (design guide §16, D5): the day's theme and the score, which the route has
 * checked is one this server signed. Never a question, a name or anything about the sharer.
 */
export async function challengeCard(score: number, theme: string | null) {
  return respond(
    <div style={stage}>
      <Wordmark size={44} />
      <div style={{ ...kicker, marginTop: 52 }}>{t('og.challenge.kicker')}</div>
      {theme ? (
        <div
          style={{ fontSize: 58, marginTop: 16, fontStyle: 'italic', fontWeight: 500, color: SOFT }}
        >
          {theme}
        </div>
      ) : null}
      <div style={{ fontSize: theme ? 104 : 120, marginTop: 14 }}>
        {t('og.challenge.title', { score })}
      </div>
      <Rule />
      <div style={{ fontSize: 36, marginTop: 30, color: SOFT }}>{t('og.challenge.sub')}</div>
    </div>,
  );
}

/**
 * A shared steal (design guide §20, C10): what happened. A name only when the sharer ticked Show
 * names; never an id, a question or anything else about the crew.
 */
export async function stealCard(kind: 'claimed' | 'stolen', winner: string | null) {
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
      <Wordmark size={44} />
      <div style={{ ...kicker, marginTop: 56 }}>{t('og.steal.kicker')}</div>
      <div style={{ fontSize: 96, marginTop: 20, maxWidth: 1040, lineHeight: 1.1 }}>{title}</div>
      <Rule />
      <div
        style={{ fontSize: 46, marginTop: 30, color: SOFT, fontStyle: 'italic', fontWeight: 500 }}
      >
        {t('og.steal.sub')}
      </div>
    </div>,
  );
}
