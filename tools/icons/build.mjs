// Steel Tide app icons ("Add to Home Screen"): the art is drawn here as plain SVG, nothing is downloaded.
//   1. node tools/icons/build.mjs          writes assets/icons/icon.svg, icon-maskable.svg, icon-apple.svg, splash.svg
//   2. open tools/icons/render.html on the local test server (it turns those into the PNG files: see the page)
// The mark: a warship in steel grey on the title screen's night-blue, riding two lines of sea in the game's accent blue.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'icons');
mkdirSync(OUT, { recursive: true });
export const BG = '#0b1a26'; // the same as <meta name="theme-color"> and the manifest's background_color

const defs = `<defs>
  <radialGradient id="bg" cx="0.5" cy="0.36" r="0.8"><stop offset="0" stop-color="#1b4a6d"/><stop offset="0.55" stop-color="#0f2a40"/><stop offset="1" stop-color="#06101a"/></radialGradient>
  <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f6fa"/><stop offset="0.55" stop-color="#c3cfda"/><stop offset="1" stop-color="#8496a8"/></linearGradient>
  <linearGradient id="hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe7ee"/><stop offset="0.5" stop-color="#9fb0c0"/><stop offset="1" stop-color="#5d6f82"/></linearGradient>
  <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12395a"/><stop offset="1" stop-color="#071624"/></linearGradient>
  <linearGradient id="sea2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d2c47"/><stop offset="1" stop-color="#050f19"/></linearGradient>
  <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#8fc6ff" stop-opacity="0.34"/><stop offset="1" stop-color="#8fc6ff" stop-opacity="0"/></radialGradient>
</defs>`;

// the ship and the sea, in a 512 box (bow to the right)
const wave = (y, amp, len, phase) => { let d = `M${-len + phase} ${y}`; for (let x = -len + phase; x < 512 + len; x += len) d += ` q${len / 4} ${-amp} ${len / 2} 0 t${len / 2} 0`; return d; };
const art = `
  <ellipse cx="262" cy="250" rx="230" ry="150" fill="url(#glow)"/>
  <path d="${wave(346, 10, 92, 30)} V560 H-120 Z" fill="url(#sea2)"/>
  <path d="${wave(346, 10, 92, 30)}" fill="none" stroke="#3f86cc" stroke-width="5" stroke-linecap="round" opacity="0.7"/>
  <g>
    <path d="M233 236 V150 H241 V236 Z M214 176 H260 V183 H214 Z M222 142 H252 V152 H222 Z" fill="url(#steel)"/>
    <path d="M205 268 V232 H274 V268 Z" fill="url(#steel)"/>
    <path d="M214 242 H266 V250 H214 Z" fill="#17324a"/>
    <path d="M282 268 L287 240 H306 L302 268 Z" fill="url(#steel)"/>
    <path d="M162 310 V268 H316 V310 Z" fill="url(#steel)"/>
    <path d="M174 280 h10 v8 h-10 z M192 280 h10 v8 h-10 z M210 280 h10 v8 h-10 z M228 280 h10 v8 h-10 z M246 280 h10 v8 h-10 z M264 280 h10 v8 h-10 z M282 280 h10 v8 h-10 z" fill="#17324a"/>
    <path d="M328 310 V288 Q328 282 334 282 H360 Q366 282 366 288 V310 Z M364 289 H424 V296 H364 Z" fill="url(#steel)"/>
    <path d="M100 310 V292 Q100 286 106 286 H130 Q136 286 136 292 V310 Z M52 293 H102 V299 H52 Z" fill="url(#steel)"/>
    <path d="M58 308 H372 L466 292 L424 372 H96 Z" fill="url(#hull)"/>
    <path d="M90 356 H432 L424 372 H96 Z" fill="#1d3850" opacity="0.85"/>
    <path d="M58 308 H372 L466 292 L463 298 L372 314 H60 Z" fill="#ffffff" opacity="0.35"/>
  </g>
  <path d="${wave(376, 12, 104, 0)} V560 H-120 Z" fill="url(#sea)"/>
  <path d="${wave(376, 12, 104, 0)}" fill="none" stroke="#5aa9ff" stroke-width="7" stroke-linecap="round"/>
  <path d="${wave(418, 9, 84, 44)}" fill="none" stroke="#5aa9ff" stroke-width="5" stroke-linecap="round" opacity="0.45"/>`;

const svg = (body, label = 'Steel Tide') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="${label}">${defs}${body}</svg>\n`;
const scaled = (k, dy = 0) => `<g transform="translate(256 ${256 + dy}) scale(${k}) translate(-256 -262)">${art}</g>`;
const clip = (shape) => `<clipPath id="c">${shape}</clipPath>`;

// "any": rounded square, the art fills it. Maskable: full bleed, the art inside the middle 80 % (a launcher may cut a
// circle out of it). Apple: full bleed and opaque (iOS rounds the corners itself).
const files = {
  'icon.svg': svg(`${clip('<rect width="512" height="512" rx="104"/>')}<g clip-path="url(#c)"><rect width="512" height="512" fill="url(#bg)"/>${scaled(1.0)}</g>`),
  'icon-maskable.svg': svg(`${clip('<rect width="512" height="512"/>')}<g clip-path="url(#c)"><rect width="512" height="512" fill="url(#bg)"/>${scaled(0.7)}<rect y="356" width="512" height="156" fill="url(#sea)" opacity="0"/></g>`),
  'icon-apple.svg': svg(`${clip('<rect width="512" height="512"/>')}<g clip-path="url(#c)"><rect width="512" height="512" fill="url(#bg)"/>${scaled(0.9)}</g>`),
  // the start-up picture: the icon and the name on the flat background colour (render.html cuts it to each phone's size)
  'splash.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 560" role="img" aria-label="Steel Tide">${defs}<rect width="1200" height="560" fill="${BG}"/>
  <g transform="translate(490 96) scale(0.43)">${clip('<rect width="512" height="512" rx="104"/>')}<g clip-path="url(#c)"><rect width="512" height="512" fill="url(#bg)"/>${scaled(1.0)}</g></g>
  <text x="600" y="402" text-anchor="middle" font-family="'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif" font-weight="800" font-size="58" letter-spacing="19" fill="#e8f1f7">STEEL TIDE</text></svg>\n`,
};
for (const [name, s] of Object.entries(files)) { const t = s.replace(/\n\s*/g, ''); writeFileSync(join(OUT, name), t + '\n'); console.log(name, t.length + 1, 'bytes'); }
