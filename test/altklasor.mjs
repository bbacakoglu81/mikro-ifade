// Uygulama /mikro-ifade/ altında (GitHub Pages gibi) model dahil açılıyor mu?
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const p = await b.newPage({ viewport: { width: 600, height: 600 } }); const kotu = [];
p.on('response', (r) => r.status() >= 400 && kotu.push(r.url())); p.on('pageerror', (e) => kotu.push(e.message));
await p.goto('http://localhost:8095/mikro-ifade/?islemci=cpu');
await p.click('#basla'); await p.waitForSelector('#canli:not([hidden])', { timeout: 40000 });
await p.waitForFunction(() => window.__analiz.sonuc, null, { timeout: 15000 });
console.log('durum', await p.textContent('#panel .durum'), 'sorun', kotu);
await p.click('#dur'); await p.click('#bilgisayar'); await p.waitForTimeout(500);
console.log('pc adresi', await p.textContent('#panel .kanit'));
await b.close();
