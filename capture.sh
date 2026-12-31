#!/usr/bin/env bash
set -euo pipefail

run() { /usr/bin/time -p "$@"; }
: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL.}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to an evidence directory outside the source tree.}"
run mkdir -p "$CAPTURE_DIR"

run node <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const url = process.env.CAPTURE_URL;
const output = process.env.CAPTURE_DIR;
const runtime = path.join(process.env.HOME, '.local/share/omgithub-playwright');
let target;
try { target = new URL(url); }
catch { console.error('CAPTURE_URL must be an absolute URL.'); process.exit(1); }
if (!['http:', 'https:'].includes(target.protocol)) {
  console.error('CAPTURE_URL must use HTTP or HTTPS.');
  process.exit(1);
}

const transient = error => Object.assign(error instanceof Error ? error : new Error(String(error)), { exitCode: 75 });
const defect = message => Object.assign(new Error(message), { exitCode: 1 });
const elapsed = (label, start) => console.log(`${label}: ${(performance.now() - start).toFixed(0)}ms`);
(async () => {
  let browser;
  let code = 0;
  try {
    let chromium, config;
    try {
      const require = createRequire(path.join(runtime, 'package.json'));
      ({ chromium } = require('playwright'));
      config = JSON.parse(fs.readFileSync(path.join(runtime, process.platform === 'darwin' ? 'metal.json' : 'linux.json'), 'utf8'));
      if (process.platform === 'linux') process.env.DISPLAY ||= ':' + fs.readFileSync(path.join(runtime, 'display'), 'utf8').trim();
    } catch (error) { throw transient(`Browser runtime is unavailable: ${error.message}`); }

    let mark = performance.now();
    try { browser = await chromium.launch({ ...config.browser.launchOptions, timeout: 30000 }); }
    catch (error) { throw transient(`Browser launch failed: ${error.message}`); }
    elapsed('browser launch', mark);

    for (const [name, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
      mark = performance.now();
      let page;
      try { page = await browser.newPage({ viewport: { width, height } }); }
      catch (error) { throw transient(`Could not create ${name} page: ${error.message}`); }
      page.setDefaultTimeout(30000);
      const failures = [];
      page.on('pageerror', error => failures.push(`JavaScript error: ${error.message}`));
      page.on('response', response => {
        if (response.status() >= 400 && new URL(response.url()).origin === target.origin) {
          failures.push(`HTTP ${response.status()}: ${response.url()}`);
        }
      });
      let response;
      try { response = await page.goto(url, { waitUntil: 'load', timeout: 45000 }); }
      catch (error) { throw transient(`Navigation failed for ${name}: ${error.message}`); }
      if (!response) throw transient(`No response while loading ${name} capture.`);
      if (response.status() >= 500 || response.status() === 408 || response.status() === 429) {
        throw transient(`Temporary preview response HTTP ${response.status()}.`);
      }
      if (!response.ok()) throw defect(`Preview returned HTTP ${response.status()}.`);
      try {
        await page.locator('body').waitFor({ state: 'visible' });
        await page.waitForFunction(() => document.fonts.status === 'loaded');
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await page.waitForTimeout(1000);
      } catch (error) { throw defect(`Page did not render for ${name}: ${error.message}`); }
      const visibleContent = await page.evaluate(() => {
        const body = document.body;
        if (!body || body.getBoundingClientRect().width <= 0 || body.getBoundingClientRect().height <= 0) return false;
        const text = (body.innerText || '').trim();
        const visual = [...document.querySelectorAll('canvas,img,video,svg')].some(el => {
          const r = el.getBoundingClientRect();
          return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden';
        });
        return text.length > 0 || visual;
      });
      if (!visibleContent) throw defect(`Rendered page is blank at ${name} viewport.`);
      elapsed(`${name} navigation and render`, mark);
      if (failures.length) throw defect(`Render errors at ${name}: ${failures.join('; ')}`);

      mark = performance.now();
      try { await page.screenshot({ path: path.join(output, `final-${name}.png`), timeout: 30000 }); }
      catch (error) { throw transient(`Screenshot failed for ${name}: ${error.message}`); }
      elapsed(`${name} screenshot`, mark);
      await page.close().catch(() => {});
    }
  } catch (error) {
    console.error(error.stack || error.message || error);
    code = error.exitCode || 1;
  } finally {
    if (browser) {
      try { await browser.close(); }
      catch (error) { console.error(`Browser cleanup failed: ${error.message}`); if (!code) code = 75; }
    }
  }
  process.exitCode = code;
})();
NODE