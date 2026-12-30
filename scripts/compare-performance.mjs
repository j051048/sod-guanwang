// Before/after lab: node scripts/compare-performance.mjs <runs> <mobile|desktop> <oldPort,newPort> <paths>
// Example: npm run perf:compare -- 7 mobile 4640,4642 /,/about,/product,/quality,/contact
// Results are written to .review/compare-<mode>.json. Both builds must run on loopback.
import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';

const runs = Number(process.argv[2] || 7);
const mode = process.argv[3] || 'mobile';
const ports = (process.argv[4] || '4641,4640').split(',').map(Number);
const paths = (process.argv[5] || '/,/about').split(',');
const browser = await chromium.launch({ channel: 'chrome' });
const mobile = mode === 'mobile';
const contextOptions = mobile
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const out = [];
try {
  for (let run = 1; run <= runs; run++) for (const path of paths) {
    const order = run % 2 ? ports : [...ports].reverse();
    for (const port of order) {
      const origin = 'http://127.0.0.1:' + port;
      const context = await browser.newContext(contextOptions);
      const page = await context.newPage();
      const session = await context.newCDPSession(page);
      await session.send('Performance.enable');
      await session.send('Network.enable');
      await session.send('Network.emulateNetworkConditions', {
        offline: false, latency: 80, downloadThroughput: 500000, uploadThroughput: 125000, connectionType: 'cellular4g'
      });
      await session.send('Emulation.setCPUThrottlingRate', { rate: 2 });
      await page.addInitScript(() => {
        window.__probe = { long: [], fcp: 0, lcpEntries: [] };
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) if (e.name === 'first-contentful-paint') window.__probe.fcp = Math.round(e.startTime);
        }).observe({ type: 'paint', buffered: true });
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) window.__probe.lcpEntries.push({
            start: Math.round(e.startTime), render: Math.round(e.renderTime), load: Math.round(e.loadTime),
            size: e.size, element: e.element?.tagName || '', cls: e.element?.className || '', url: e.url || ''
          });
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) window.__probe.long.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) });
        }).observe({ type: 'longtask', buffered: true });
      });
      const response = await page.goto(origin + path, { waitUntil: 'load', timeout: 60000 });
      if (!response?.ok()) throw new Error('HTTP ' + response?.status());
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1000);
      const metricsRaw = (await session.send('Performance.getMetrics')).metrics;
      const metrics = Object.fromEntries(metricsRaw.map(m => [m.name, m.value]));
      const data = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const resources = [nav, ...performance.getEntriesByType('resource')].map(e => ({
          path: new URL(e.name).pathname, start: Math.round(e.startTime), responseStart: Math.round(e.responseStart),
          responseEnd: Math.round(e.responseEnd), bytes: e.transferSize, encoded: e.encodedBodySize,
          decoded: e.decodedBodySize, protocol: e.nextHopProtocol || ''
        }));
        return {
          ...window.__probe,
          nav: { ttfb: Math.round(nav.responseStart), dcl: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd), domInteractive: Math.round(nav.domInteractive) },
          resources,
          lcp: window.__probe.lcpEntries.at(-1)?.start || 0
        };
      });
      out.push({
        port, path, run, mode, ...data,
        metrics: Object.fromEntries(['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','JSHeapUsedSize','Nodes','LayoutCount','RecalcStyleCount'].map(k => [k, metrics[k]])),
        bytes: data.resources.reduce((s, r) => s + r.bytes, 0), requests: data.resources.filter(r => r.bytes > 0).length
      });
      await context.close();
    }
  }
} finally {
  await mkdir('.review', { recursive: true });
  await writeFile(`.review/compare-${mode}.json`, JSON.stringify({ version: browser.version(), out }, null, 2));
  await browser.close();
}
