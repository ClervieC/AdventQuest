import { Platform } from 'react-native';
import { shareText, ShareOutcome } from './share';

// Images à partager (récap de la saison, défi à un ami) : une carte 1080 × 1350 (format des posts et stories),
// dessinée directement dans le navigateur. Sur téléphone, le menu de partage reçoit l'image + le texte ;
// sur ordi (pas de partage de fichiers), l'image est téléchargée et le texte copié.
// Dans l'appli native : texte seulement (voir share.ts).

export type CardOutcome = ShareOutcome | 'downloaded';

const W = 1080;
const H = 1350;
const FONT = "'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif";
const COLORS = {
  gold: '#fbbf24',
  purple: '#c4b5fd',
  text: '#e2e8f0',
  muted: '#b7c8da',
  won: '#34d399',
  retried: '#fbbf24',
  failed: '#f87171',
  empty: '#2c4262',
};

export interface RecapCardData {
  title: string; // « Ma saison AdventQuest »
  username: string;
  bigLine: string; // « ❤️‍🔥 18 / 24 fragments »
  subLine: string; // « 42 350 pts · 🏆 3e »
  grid: string; // 24 emojis 🟩🟨🟥⬛ (4 rangées de 6)
  lines: string[]; // meilleur jeu, défi...
  footer: string; // adresse du site
}

export interface ChallengeCardData {
  title: string; // « ⚔️ Défi ! »
  intro: string; // « Clervie a fait »
  score: string; // « 1 850 pts »
  game: string; // « sur 🍎 Pomme d’argent (jour 7) »
  question: string; // « Tu fais mieux ? »
  footer: string;
}

export const cardsAvailable = Platform.OS === 'web' && typeof document !== 'undefined';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function logoUrl(): string | null {
  const asset = require('../assets/images/logo.png');
  if (typeof asset === 'string') return asset;
  return asset?.uri ?? asset?.default ?? null;
}

function background(ctx: CanvasRenderingContext2D) {
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, '#0c1521');
  gradient.addColorStop(0.55, '#1a1240');
  gradient.addColorStop(1, '#2e1a5c');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
  // Flocons (toujours les mêmes, pour une carte stable)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  for (let i = 0; i < 70; i++) {
    const x = (i * 397) % W;
    const y = (i * 613) % H;
    const r = 2 + (i % 4);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cadre doré
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 6;
  roundRect(ctx, 30, 30, W - 60, H - 60, 48);
  ctx.stroke();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx: CanvasRenderingContext2D, value: string, y: number, size: number, color: string, weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Trop long : on réduit la police pour tenir dans la carte
  let fontSize = size;
  while (ctx.measureText(value).width > W - 160 && fontSize > 20) {
    fontSize -= 2;
    ctx.font = `${weight} ${fontSize}px ${FONT}`;
  }
  ctx.fillText(value, W / 2, y);
}

async function header(ctx: CanvasRenderingContext2D): Promise<number> {
  const url = logoUrl();
  const logo = url ? await loadImage(url) : null;
  if (logo) {
    const size = 220;
    ctx.drawImage(logo, (W - size) / 2, 80, size, size);
    return 80 + size + 40;
  }
  text(ctx, '🎄 AdventQuest', 150, 70, COLORS.gold, 800);
  return 230;
}

function canvas(): { el: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const el = document.createElement('canvas');
  el.width = W;
  el.height = H;
  return { el, ctx: el.getContext('2d')! };
}

const GRID_COLORS: Record<string, string> = { '🟩': COLORS.won, '🟨': COLORS.retried, '🟥': COLORS.failed, '⬛': COLORS.empty };

/** Carte du récap de la saison */
export async function drawRecapCard(data: RecapCardData): Promise<HTMLCanvasElement> {
  const { el, ctx } = canvas();
  background(ctx);
  let y = await header(ctx);
  text(ctx, data.title, y, 54, COLORS.text, 800);
  y += 66;
  text(ctx, data.username, y, 44, COLORS.purple, 700);
  y += 100;
  text(ctx, data.bigLine, y, 76, COLORS.gold, 800);
  y += 80;
  text(ctx, data.subLine, y, 44, COLORS.text, 600);
  y += 70;

  // Grille des 24 jours : 4 rangées de 6 cases colorées
  const cells = Array.from(data.grid.replace(/\s/g, ''));
  const size = 96;
  const gap = 18;
  const left = (W - (6 * size + 5 * gap)) / 2;
  cells.slice(0, 24).forEach((cell, i) => {
    const x = left + (i % 6) * (size + gap);
    const cy = y + Math.floor(i / 6) * (size + gap);
    ctx.fillStyle = GRID_COLORS[cell] ?? COLORS.empty;
    roundRect(ctx, x, cy, size, size, 18);
    ctx.fill();
    ctx.font = `700 30px ${FONT}`;
    ctx.fillStyle = cell === '⬛' ? '#8ea6c0' : '#0c1521';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), x + size / 2, cy + size / 2);
  });
  y += 4 * size + 3 * gap + 60;

  data.lines.slice(0, 2).forEach((line) => {
    text(ctx, line, y, 36, COLORS.text, 600);
    y += 54;
  });
  text(ctx, data.footer, H - 90, 30, COLORS.muted, 600);
  return el;
}

/** Carte d'un défi envoyé à un ami */
export async function drawChallengeCard(data: ChallengeCardData): Promise<HTMLCanvasElement> {
  const { el, ctx } = canvas();
  background(ctx);
  let y = (await header(ctx)) + 30;
  text(ctx, data.title, y, 96, COLORS.gold, 800);
  y += 150;
  text(ctx, data.intro, y, 50, COLORS.text, 600);
  y += 140;
  text(ctx, data.score, y, 150, '#ffffff', 900);
  y += 140;
  text(ctx, data.game, y, 46, COLORS.purple, 700);
  y += 150;
  // Bouton « Tu fais mieux ? »
  ctx.fillStyle = '#7c3aed';
  roundRect(ctx, 190, y - 60, W - 380, 120, 60);
  ctx.fill();
  text(ctx, data.question, y, 52, '#ffffff', 800);
  text(ctx, data.footer, H - 90, 30, COLORS.muted, 600);
  return el;
}

function toBlob(el: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => el.toBlob((blob) => resolve(blob), 'image/png'));
}

/** Ordi (ou partage refusé) : l'image est téléchargée et le texte copié */
async function downloadAndCopy(blob: Blob, message: string, fileName: string): Promise<CardOutcome> {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  await navigator.clipboard?.writeText(message).catch(() => {});
  return 'downloaded';
}

/**
 * Partage une carte : image + texte via le menu de partage (téléphone, Windows...) quand il accepte les fichiers,
 * sinon (ou s'il échoue) téléchargement de l'image + texte copié. Sans image possible : texte seul.
 */
export async function shareCard(draw: () => Promise<HTMLCanvasElement>, message: string, fileName: string): Promise<CardOutcome> {
  if (!cardsAvailable) return shareText(message);
  let blob: Blob | null = null;
  try {
    blob = await toBlob(await draw());
  } catch {
    blob = null;
  }
  if (!blob) return shareText(message);
  const file = new File([blob], fileName, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text: message, title: 'AdventQuest' });
      return 'shared';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
      // Menu de partage indisponible : on retombe sur le téléchargement
    }
  }
  try {
    return await downloadAndCopy(blob, message, fileName);
  } catch {
    return shareText(message);
  }
}
