import type { BrawlerId } from '@brainbrawl/contracts';
import { t } from '@/copy';
import type { ShareCardContent } from '@/room/share-card';

// Draws the share card (design guide §13; mockup flow-finale "13 · Share card", here at 3×) as a
// 1080 × 1350 PNG, in the browser, from data already on the phone. Nothing is uploaded.

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;
const PAD_X = 72;
const INNER = CARD_WIDTH - PAD_X * 2;

interface Palette {
  base: string;
  raised: string;
  text: string;
  secondary: string;
  electric: string;
  highlight: string;
  brand: string;
  display: string;
  ui: string;
}

/** Colours and font stacks from the design tokens, as the page has them. */
function palette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    base: read('--bb-semantic-bg-base', '#060918'),
    raised: read('--bb-semantic-bg-raised', '#131A3A'),
    text: read('--bb-semantic-text-primary', '#F5F7FF'),
    secondary: read('--bb-semantic-text-secondary', '#B4BCE3'),
    electric: read('--bb-semantic-accent-electric', '#22D3EE'),
    highlight: read('--bb-semantic-accent-highlight', '#FFC53D'),
    brand: read('--bb-semantic-accent-brand', '#8B5CF6'),
    display: read('--bb-font-family-display', 'system-ui, sans-serif'),
    ui: read('--bb-font-family-ui', 'system-ui, sans-serif'),
  };
}

/** '"Unbounded", "Unbounded Fallback", system-ui' → '"Unbounded"'. */
function firstFamily(stack: string): string {
  return stack.split(',')[0]?.trim() ?? stack;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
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

/** Hex colour plus alpha, for the backdrop glows. */
function alpha(hex: string, a: number): string {
  const n = Number.parseInt(hex.replace('#', '').slice(0, 6), 16);
  if (Number.isNaN(n)) return `rgba(0, 0, 0, ${String(a)})`;
  return `rgba(${String(n >> 16)}, ${String((n >> 8) & 255)}, ${String(n & 255)}, ${String(a)})`;
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
}

function crown(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, gold: string) {
  // The podium's crown path (24 × 16), scaled.
  const s = width / 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(2, 5);
  ctx.lineTo(7, 9);
  ctx.lineTo(12, 1);
  ctx.lineTo(17, 9);
  ctx.lineTo(22, 5);
  ctx.lineTo(20, 15);
  ctx.lineTo(4, 15);
  ctx.closePath();
  ctx.fillStyle = gold;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#060918';
  ctx.stroke();
  ctx.restore();
}

/** Draws the card and returns it as a PNG. Waits for the fonts and pictures it uses. */
export async function drawShareCard(card: ShareCardContent): Promise<Blob> {
  const p = palette();
  // Only the first family of each stack: next/font's fallback face points at a local Arial, and
  // where there's none (Linux, many Android phones) loading the whole stack rejects. A font that
  // still fails to load just leaves the card in the fallback font.
  const display = firstFamily(p.display);
  const ui = firstFamily(p.ui);
  await Promise.allSettled([
    document.fonts.load(`800 46px ${display}`),
    document.fonts.load(`700 40px ${display}`),
    document.fonts.load(`600 44px ${ui}`),
    document.fonts.load(`500 34px ${ui}`),
  ]);
  const brawlers = new Set<BrawlerId>([
    ...card.champions.map((c) => c.brawler),
    ...card.rows.map((r) => r.brawler),
  ]);
  const [mark, ...pictures] = await Promise.all([
    loadImage('/brand/mark.svg'),
    ...[...brawlers].map((b) => loadImage(`/avatars/${b}.svg`)),
  ]);
  const picture = new Map([...brawlers].map((b, i) => [b, pictures[i]]));

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Backdrop: the arena navy with a purple glow above and a cyan one below.
  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  glow(ctx, CARD_WIDTH / 2, 0, 860, alpha(p.brand, 0.4));
  glow(ctx, CARD_WIDTH / 2, CARD_HEIGHT, 760, alpha(p.electric, 0.27));

  // Logo: the crown mark and the wordmark, "Quiz" in white and "Crown" in gold (design guide §2).
  ctx.drawImage(mark, PAD_X, 78, 99, 99);
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 46px ${p.display}`;
  spacing(ctx, 0);
  ctx.fillStyle = p.text;
  const quiz = `${t('logo.quiz')} `;
  ctx.fillText(quiz, PAD_X + 124, 146);
  const quizWidth = ctx.measureText(quiz).width;
  const gold = ctx.createLinearGradient(0, 110, 0, 150);
  gold.addColorStop(0, '#FFD873');
  gold.addColorStop(1, p.highlight);
  ctx.fillStyle = gold;
  ctx.fillText(t('logo.crown'), PAD_X + 124 + quizWidth, 146);

  // Champion: Brawler with the crown, then the label, name(s) and points.
  const avatarSize = 252;
  const avatarY = 300;
  const shown = card.champions.slice(0, 3);
  const overlap = 0.55;
  shown.forEach((c, i) => {
    const size = shown.length === 1 ? avatarSize : 180;
    const x = PAD_X + i * size * overlap;
    const y = avatarY + (avatarSize - size) / 2;
    const img = picture.get(c.brawler);
    if (!img) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2, size / 2 + 6, 0, Math.PI * 2);
    ctx.fillStyle = p.base;
    ctx.fill();
    ctx.restore();
    ctx.drawImage(img, x, y, size, size);
  });
  const champsWidth = shown.length === 1 ? avatarSize : 180 + (shown.length - 1) * 180 * overlap;
  crown(ctx, PAD_X + champsWidth / 2 - 60, avatarY - 92, 120, p.highlight);

  const textX = PAD_X + champsWidth + 42;
  const textWidth = CARD_WIDTH - PAD_X - textX;
  ctx.fillStyle = p.highlight;
  ctx.font = `600 34px ${p.ui}`;
  spacing(ctx, 6);
  ctx.fillText(card.championLabel.toUpperCase(), textX, avatarY + 76);
  spacing(ctx, 0);
  ctx.fillStyle = p.text;
  ctx.font = `800 72px ${p.display}`;
  const names = card.champions.map((c) => c.nickname).join(' & ');
  if (ctx.measureText(names).width > textWidth) ctx.font = `800 52px ${p.display}`;
  ctx.fillText(fit(ctx, names, textWidth), textX, avatarY + 162);
  ctx.fillStyle = p.highlight;
  ctx.font = `700 46px ${p.display}`;
  ctx.fillText(card.championPoints, textX, avatarY + 228);

  // Standings: rank, Brawler, name, score. The sharer's row is ringed in cyan.
  const gap = 18;
  const top = 630;
  const space = CARD_HEIGHT - 170 - top;
  const rowCount = card.rows.length;
  const rowH = Math.min(114, Math.floor((space - rowCount * gap) / Math.max(rowCount, 1)));
  const avatar = Math.min(84, rowH - 24);
  let y = top;
  card.rows.forEach((row, i) => {
    const previous = card.rows[i - 1];
    if (previous && row.rank > previous.rank + 1 && i >= 4) y += gap; // the sharer, further down
    ctx.fillStyle = alpha(p.raised, 0.8);
    ctx.beginPath();
    ctx.roundRect(PAD_X, y, INNER, rowH, 30);
    ctx.fill();
    if (row.isMe) {
      ctx.lineWidth = 6;
      ctx.strokeStyle = p.electric;
      ctx.stroke();
    }
    const mid = y + rowH / 2;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = p.text;
    ctx.font = `700 40px ${p.display}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(row.rank), PAD_X + 60, mid + 2);
    const img = picture.get(row.brawler);
    if (img) ctx.drawImage(img, PAD_X + 108, mid - avatar / 2, avatar, avatar);
    ctx.textAlign = 'right';
    ctx.fillStyle = p.highlight;
    ctx.fillText(row.score, CARD_WIDTH - PAD_X - 34, mid + 2);
    const scoreWidth = ctx.measureText(row.score).width;
    ctx.textAlign = 'left';
    ctx.fillStyle = p.text;
    ctx.font = `600 44px ${p.ui}`;
    const nameX = PAD_X + 222;
    ctx.fillText(fit(ctx, row.nickname, CARD_WIDTH - PAD_X - 70 - scoreWidth - nameX), nameX, mid);
    y += rowH + gap;
  });

  // Footer: what was played on the left, the tagline on the right.
  const footY = CARD_HEIGHT - 84;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.fillStyle = p.electric;
  ctx.font = `700 34px ${p.display}`;
  spacing(ctx, 2);
  ctx.fillText(card.tagline, CARD_WIDTH - PAD_X, footY);
  const taglineWidth = ctx.measureText(card.tagline).width;
  spacing(ctx, 0);
  ctx.textAlign = 'left';
  ctx.fillStyle = p.secondary;
  ctx.font = `500 34px ${p.ui}`;
  const room = INNER - taglineWidth - 40;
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
