import { t } from '@/copy';
import { tr } from '@/copy/room';
import type { ShareCardContent } from '@/room/share-card';

// Draws the share card (design guide §13) as a 1080 × 1350 PNG, in the browser, from data already
// on the phone. Nothing is uploaded. In the crown room (ADR-0043): names only, Bodoni on the
// room's dark, hairline rows and one gold rule; no pictures, glows or boxes.

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;
const PAD_X = 84;
const RIGHT = CARD_WIDTH - PAD_X;

interface Palette {
  base: string;
  text: string;
  secondary: string;
  line: string;
  gold: string;
  display: string;
  ui: string;
}

/** Colours and font stacks from the design tokens, as the page has them. */
function palette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    base: read('--qc-semantic-bg-base', '#0a0712'),
    text: read('--qc-semantic-text-primary', '#f4ead6'),
    secondary: read('--qc-semantic-text-secondary', '#ddd3c1'),
    line: read('--qc-semantic-border-subtle', '#3f3650'),
    gold: read('--qc-semantic-accent-highlight', '#e2b35a'),
    display: read('--qc-font-family-display', 'Georgia, serif'),
    ui: read('--qc-font-family-ui', 'system-ui, sans-serif'),
  };
}

/** '"Bodoni Moda", "Bodoni Moda Fallback", serif' → '"Bodoni Moda"'. */
function firstFamily(stack: string): string {
  return stack.split(',')[0]?.trim() ?? stack;
}

/** Shortens text with an ellipsis until it fits. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

function spacing(ctx: CanvasRenderingContext2D, px: number) {
  // letterSpacing is newer than the rest of canvas text; without it, text is just a little tighter.
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${String(px)}px`;
}

function hairline(ctx: CanvasRenderingContext2D, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(PAD_X, y, RIGHT - PAD_X, 2);
}

/** Draws the card and returns it as a PNG. Waits for the fonts it uses. */
export async function drawShareCard(card: ShareCardContent): Promise<Blob> {
  const p = palette();
  // Only the first family of each stack: next/font's fallback face points at a local Arial, and
  // where there's none (Linux, many Android phones) loading the whole stack rejects. A font that
  // still fails to load just leaves the card in the fallback font.
  const display = firstFamily(p.display);
  const ui = firstFamily(p.ui);
  await Promise.allSettled([
    document.fonts.load(`400 110px ${display}`),
    document.fonts.load(`italic 500 40px ${display}`),
    document.fonts.load(`600 30px ${ui}`),
    document.fonts.load(`400 32px ${ui}`),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  ctx.textBaseline = 'alphabetic';

  // The name in words at the top, never the crown mark (one crown per screen).
  ctx.textAlign = 'center';
  ctx.fillStyle = p.text;
  ctx.font = `400 52px ${p.display}`;
  ctx.fillText(t('app.name'), CARD_WIDTH / 2, 150);

  // The winner: small gold capitals, the name(s) large, the points, then the gold rule.
  ctx.fillStyle = p.gold;
  ctx.font = `600 30px ${p.ui}`;
  spacing(ctx, 8);
  ctx.fillText(card.championLabel.toUpperCase(), CARD_WIDTH / 2, 320);
  spacing(ctx, 0);
  ctx.fillStyle = p.text;
  const names = card.champions.map((c) => c.nickname).join(' & ');
  const width = RIGHT - PAD_X;
  ctx.font = `400 110px ${p.display}`;
  if (ctx.measureText(names).width > width) ctx.font = `400 76px ${p.display}`;
  ctx.fillText(fit(ctx, names, width), CARD_WIDTH / 2, 440);
  ctx.fillStyle = p.secondary;
  ctx.font = `italic 500 44px ${p.display}`;
  ctx.fillText(card.championPoints, CARD_WIDTH / 2, 515);
  ctx.fillStyle = p.gold;
  ctx.fillRect(CARD_WIDTH / 2 - 80, 568, 160, 3);

  // Standings: hairline rows, place and name left, score right; the sharer's row says "You".
  const top = 650;
  const bottom = CARD_HEIGHT - 170;
  const rowH = Math.min(120, Math.floor((bottom - top) / Math.max(card.rows.length, 1)));
  let y = top;
  hairline(ctx, y, p.line);
  card.rows.forEach((row, i) => {
    const previous = card.rows[i - 1];
    if (previous && row.rank > previous.rank + 1 && i >= 4) {
      y += 14; // the sharer, further down: a gap and a second line
      hairline(ctx, y, p.line);
    }
    const mid = y + rowH / 2;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = p.secondary;
    ctx.font = `400 44px ${p.display}`;
    ctx.fillText(String(row.rank), PAD_X, mid);
    ctx.textAlign = 'right';
    ctx.fillStyle = p.text;
    ctx.font = `600 40px ${p.ui}`;
    ctx.fillText(row.score, RIGHT, mid);
    const scoreWidth = ctx.measureText(row.score).width;
    let you = 0;
    if (row.isMe) {
      ctx.fillStyle = p.gold;
      ctx.font = `600 28px ${p.ui}`;
      spacing(ctx, 4);
      const mark = tr('board.youMark').toUpperCase();
      ctx.fillText(mark, RIGHT - scoreWidth - 36, mid);
      you = ctx.measureText(mark).width + 36;
      spacing(ctx, 0);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = p.text;
    ctx.font = `400 52px ${p.display}`;
    const nameX = PAD_X + 88;
    ctx.fillText(fit(ctx, row.nickname, RIGHT - scoreWidth - you - 40 - nameX), nameX, mid);
    y += rowH;
    hairline(ctx, y, p.line);
  });

  // Footer: what was played on the left, the tagline on the right.
  const footY = CARD_HEIGHT - 84;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.fillStyle = p.secondary;
  ctx.font = `italic 500 38px ${p.display}`;
  ctx.fillText(card.tagline, RIGHT, footY);
  const taglineWidth = ctx.measureText(card.tagline).width;
  ctx.textAlign = 'left';
  ctx.font = `400 30px ${p.ui}`;
  const room = RIGHT - PAD_X - taglineWidth - 40;
  const details =
    ctx.measureText(card.details.full).width <= room ? card.details.full : card.details.short;
  ctx.fillText(fit(ctx, details, room), PAD_X, footY);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode the card'));
    }, 'image/png');
  });
}

/**
 * Opens the phone's share sheet with the card, or downloads it where files can't be shared.
 * Closing the share sheet is not an error.
 */
export async function shareCard(blob: Blob, card: ShareCardContent, title: string) {
  const file = new File([blob], card.fileName, { type: 'image/png' });
  const data: ShareData = { files: [file], title };
  if (typeof navigator.canShare === 'function' && navigator.canShare(data)) {
    try {
      await navigator.share(data);
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      // Refused (often: too long since the tap). Fall through to the download.
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = card.fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}
