import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = 'C:/Users/Kalki/Downloads/Finora 2.0/.screens';
fs.mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  defaultViewport: { width: 1440, height: 950 },
  args: ['--no-sandbox'],
});
const page = await browser.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle2' });
await page.screenshot({ path: `${out}/01-login.png` });

await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Open demo company'));
  btn.click();
});
await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 20000 });
await page.waitForNetworkIdle({ idleTime: 800 });
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: `${out}/02-dashboard.png`, fullPage: true });

for (const [name, path] of [
  ['03-journal', '/journal'],
  ['04-accounts', '/accounts'],
  ['05-audit', '/audit'],
]) {
  await page.goto(`http://localhost:3000${path}`, { waitUntil: 'networkidle2' });
  await new Promise((r) => setTimeout(r, 900));
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
}

await page.setViewport({ width: 390, height: 844 });
await page.goto('http://localhost:3000/dashboard', { waitUntil: 'networkidle2' });
await new Promise((r) => setTimeout(r, 900));
await page.screenshot({ path: `${out}/06-mobile.png`, fullPage: true });

console.log('console errors:', JSON.stringify(errors, null, 1));
await browser.close();
