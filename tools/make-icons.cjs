// Renders the app icons (Turbo's head on lantern amber) to public/icons/*.png.
// Usage: node tools/make-icons.cjs   (needs Playwright with Chromium)
const { chromium } = require('playwright');
const { mkdirSync } = require('node:fs');

const head = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
  <rect width="120" height="120" fill="#22170f"/>
  <circle cx="60" cy="62" r="${54 - pad}" fill="#f2a541"/>
  <g transform="translate(60 64) scale(${(1 - pad / 60).toFixed(3)}) translate(-62 -46)">
    <path d="M30 28 L22 2 L46 20Z" fill="#e8ece9" stroke="#2b3a33" stroke-width="3" stroke-linejoin="round"/>
    <path d="M82 20 L98 0 L96 30Z" fill="#e8ece9" stroke="#2b3a33" stroke-width="3" stroke-linejoin="round"/>
    <path d="M27 14 L36 20 M90 10 L92 22" stroke="#2f7a52" stroke-width="3"/>
    <rect x="20" y="16" width="84" height="60" rx="26" fill="#e8ece9" stroke="#2b3a33" stroke-width="3"/>
    <rect x="30" y="26" width="72" height="38" rx="18" fill="#1b2220"/>
    <path d="M44 42 l4 4 l4 -4 l4 4 M72 42 l4 4 l4 -4 l4 4" stroke="#3dffa8" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </g></svg>`;

(async () => {
mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, pad] of [['icon-192', 192, 4], ['icon-512', 512, 4], ['icon-maskable-512', 512, 14]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${head(pad).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`);
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: false });
}
await browser.close();
console.log('icons written');
})();
