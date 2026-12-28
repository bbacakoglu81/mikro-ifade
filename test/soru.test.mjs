import test from 'node:test';
import assert from 'node:assert/strict';
import { SoruModu, konusmaBasi } from '../site/soru.js';

const HAM = { cene: 0, icKas: 0, disKas: 0, kasCat: 0, dudakSik: 0, dudakInce: 0 };
// senaryo(ms) -> { yaw, cene, kas, micro }; soru anları listesi
function kos(senaryo, sorular, son) {
  const cikti = [], s = new SoruModu((m) => cikti.push(m));
  for (let t = 0; t < 5000; t += 33) s.push(t, {}, [(t % 5) - 2, 0, 0], { status: 'ogreniyor' });
  const sira = [...sorular];
  for (let t = 5000; t < son; t += 33) {
    const x = senaryo(t);
    if (sira.length && t >= sira[0][0]) s.basla(t, sira.shift()[1]);
    s.push(t, {}, [x.yaw ?? 0, 0, 0], { status: 'canli', cene: x.cene ?? 0, ham: { ...HAM, icKas: x.kas ?? 0 }, blink: 0, moving: false, micro: x.micro });
  }
  return { cikti, s, sonuc: cikti.filter((m) => m.faz === 'sonuc') };
}
const konus = (t, bas, bit) => (t >= bas && t < bit ? 0.35 + 0.35 * Math.sin((t - bas) / 40) : 0);
const kontroller = (t) => konus(t, 7700, 9500) || konus(t, 12700, 14500); // sorular 7000 ve 12000, gecikme 0,7 sn

test('konuşma başlangıcı tek çene açılışından ayrılır', () => {
  const k = (f) => Array.from({ length: 60 }, (_, i) => ({ t: i * 33, cene: f(i * 33) }));
  assert.equal(konusmaBasi(k((t) => (t > 500 && t < 1500 ? 0.6 : 0)), 0), null);
  assert.ok(Math.abs(konusmaBasi(k((t) => konus(t, 600, 1900)), 0) - 600) < 120);
});
test('hızlı ve sakin cevap: normal tepki', () => {
  const { sonuc, s } = kos((t) => ({ cene: kontroller(t) || konus(t, 20700, 23000) }), [[7000, true], [12000, true], [20000, false]], 26000);
  assert.ok(Math.abs(s.normalGecikme - 700) < 120, s.normalGecikme);
  assert.equal(sonuc[0].baslik, 'Normal tepki', JSON.stringify(sonuc[0]));
});
test('geç cevap ve kaş: emin değil', () => {
  const { sonuc } = kos((t) => ({ cene: kontroller(t) || konus(t, 22200, 25000), kas: t > 20500 && t < 22000 ? 0.7 : 0 }), [[7000, true], [12000, true], [20000, false]], 27000);
  assert.equal(sonuc[0].baslik, 'Emin değil', JSON.stringify(sonuc[0]));
});
test('bakış kaçırma ve tiksinti izi: kaçındı, olaylar sırayla', () => {
  const { sonuc } = kos((t) => ({ cene: kontroller(t) || konus(t, 21200, 24000), yaw: t > 20500 && t < 22400 ? 25 : 0,
    micro: Math.abs(t - 20550) < 17 ? { t: 20300, ms: 180, key: 'tiksinti' } : null }), [[7000, true], [12000, true], [20000, false]], 27000);
  assert.equal(sonuc[0].baslik, 'Kaçındı', JSON.stringify(sonuc[0]));
  assert.deepEqual(sonuc[0].olay.map((e) => e.ad.split(',')[0]), ['Soru bitti', 'Tiksinti izi', 'Bakışını kaçırdı', 'Cevaba başladı']);
});
test('geç çimdik: çimdikten önceki tepki de okunur', () => {
  const { sonuc } = kos((t) => ({ cene: kontroller(t) || konus(t, 20900, 23000), micro: Math.abs(t - 19700) < 17 ? { t: 19500, ms: 180, key: 'tiksinti' } : null }), [[7000, true], [12000, true], [20000, false]], 26000);
  assert.ok(sonuc[0].olay.some((e) => e.mikro && e.t <= -490 && e.t >= -540));
});
test('doğru cevapta da bakış kaçıran kişide bu işaret sayılmaz', () => {
  const kac = (t) => [7000, 12000, 20000].some((b) => t > b + 100 && t < b + 1500);
  const { sonuc } = kos((t) => ({ cene: kontroller(t) || konus(t, 20700, 23000), yaw: kac(t) ? 25 : 0 }), [[7000, true], [12000, true], [20000, false]], 26000);
  assert.equal(sonuc[0].baslik, 'Normal tepki', JSON.stringify(sonuc[0]));
});
test('konuşmazsa cevap vermedi', () => {
  const { sonuc } = kos((t) => ({ cene: kontroller(t) }), [[7000, true], [12000, true], [20000, false]], 28000);
  assert.equal(sonuc[0].baslik, 'Cevap vermedi');
  assert.ok(sonuc[0].olay.some((e) => /başlamadı/.test(e.ad)));
});
test('hiçbir metin yalan hükmü vermez', async () => {
  const { readFileSync } = await import('node:fs');
  const m = readFileSync(new URL('../site/soru.js', import.meta.url), 'utf8').replace(/\/\/.*/g, '');
  assert.ok(!/yalan söylüyor/i.test(m));
});
