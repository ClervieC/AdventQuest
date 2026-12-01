// Génère public/og-image.jpg (1200 × 630, JPEG léger : WhatsApp ignore les aperçus trop lourds) : l'aperçu affiché quand on partage un lien du site
// (défi, récap) dans WhatsApp, Messages, Discord...
// Usage : node scripts/generate-og-image.mjs   (macOS : sips ; rsvg-convert : brew install librsvg)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'og-image.jpg');
const W = 1200;
const H = 630;
const LOGO = 540;

// Logo réduit d'abord (l'original fait 1,8 Mo), puis intégré dans le SVG
const work = mkdtempSync(join(tmpdir(), 'og-'));
const smallLogo = join(work, 'logo.png');
execFileSync('sips', ['-Z', String(LOGO * 2), join(ROOT, 'assets/images/logo.png'), '--out', smallLogo], { stdio: 'ignore' });
const logo = readFileSync(smallLogo).toString('base64');

// Flocons toujours au même endroit (image stable d'une génération à l'autre)
const flakes = Array.from({ length: 60 }, (_, i) => {
  const x = (i * 397) % W;
  const y = (i * 613) % H;
  const r = 1.5 + (i % 4);
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" fill-opacity="0.28"/>`;
}).join('');

const FONT = "'Avenir Next', 'Helvetica Neue', Arial, sans-serif";
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0c1521"/>
      <stop offset="0.55" stop-color="#1a1240"/>
      <stop offset="1" stop-color="#2e1a5c"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#fbbf24" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#fbbf24" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="round"><rect x="40" y="${(H - LOGO) / 2}" width="${LOGO}" height="${LOGO}" rx="48"/></clipPath>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  ${flakes}
  <circle cx="${40 + LOGO / 2}" cy="${H / 2}" r="${LOGO / 2 + 40}" fill="url(#glow)"/>
  <image href="data:image/png;base64,${logo}" x="40" y="${(H - LOGO) / 2}" width="${LOGO}" height="${LOGO}" clip-path="url(#round)"/>
  <rect x="40" y="${(H - LOGO) / 2}" width="${LOGO}" height="${LOGO}" rx="48" fill="none" stroke="#fbbf24" stroke-opacity="0.6" stroke-width="4"/>

  <g font-family="${FONT}">
    <text x="630" y="190" font-size="30" font-weight="700" fill="#fbbf24" letter-spacing="3">CALENDRIER DE L’AVENT</text>
    <text x="630" y="280" font-size="76" font-weight="800" fill="#ffffff">24 mini-jeux</text>
    <text x="630" y="350" font-size="40" font-weight="600" fill="#c4b5fd">pour réparer le Cœur de Noël</text>
    <rect x="630" y="398" width="440" height="78" rx="39" fill="#7f1d1d" stroke="#f87171" stroke-width="3"/>
    <text x="850" y="449" font-size="34" font-weight="800" fill="#ffffff" text-anchor="middle">Relève le défi !</text>
    <text x="630" y="545" font-size="26" font-weight="500" fill="#b7c8da">advent-quest.vercel.app</text>
  </g>
</svg>`;

const svgPath = join(work, 'og.svg');
writeFileSync(svgPath, svg);
const png = join(work, 'og.png');
execFileSync('rsvg-convert', ['-w', String(W), '-h', String(H), svgPath, '-o', png]);
execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '85', png, '--out', OUT], { stdio: 'ignore' });
console.log(`✔ ${OUT}`);
