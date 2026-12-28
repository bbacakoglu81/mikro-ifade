import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../site/engine.js';

// Tekrarlanabilir gürültü
function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());

function run({ fps = 60, sec = 10, noise = 0.012, events = [], pose = () => [0, 0, 0], seed = 7, engine = new Engine({ calibMs: 3000 }) }) {
  const r = rng(seed), micros = [], states = [];
  for (let i = 0; i < sec * fps; i++) {
    const t = (i * 1000) / fps, bs = {};
    for (const n of ['browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'browDownLeft', 'browDownRight', 'eyeWideLeft',
      'eyeWideRight', 'eyeSquintLeft', 'eyeSquintRight', 'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft',
      'mouthFrownRight', 'mouthPressLeft', 'mouthPressRight', 'mouthStretchLeft', 'mouthStretchRight', 'jawOpen',
      'eyeBlinkLeft', 'eyeBlinkRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight', 'mouthShrugLower', 'dudakIncelme'])
      bs[n] = 0.1 + noise * gauss(r);
    for (const e of events) {
      const p = (t - e.at) / e.ms;
      if (p >= 0 && p <= 1) for (const [n, amp] of Object.entries(e.bs)) bs[n] += amp * Math.sin(Math.PI * p);
    }
    const o = engine.push({ t, bs, pose: pose(t), size: 0.3 });
    if (o.micro) micros.push(o.micro);
    states.push({ t, ...o });
  }
  return { micros, states };
}
const smile = (a) => ({ mouthSmileLeft: a, mouthSmileRight: a });

test('nötr yüzde 2 dakikada yanlış alarm yok', () => {
  assert.equal(run({ sec: 120 }).micros.length, 0);
});
test('200 ms gülümseme mikro olarak yakalanır', () => {
  const { micros } = run({ events: [{ at: 5000, ms: 200, bs: smile(0.4) }] });
  assert.equal(micros.length, 1);
  assert.equal(micros[0].key, 'mutlu');
  assert.ok(micros[0].strong, JSON.stringify(micros[0]));
});
test('1,5 sn süren gülümseme mikro değil, süren durumdur', () => {
  const { micros, states } = run({ events: [{ at: 5000, ms: 1500, bs: smile(0.5) }] });
  assert.equal(micros.length, 0);
  assert.ok(states.some((s) => s.state?.key === 'mutlu'));
  assert.ok(Math.max(...states.map((s) => s.bars?.[0] ?? 0)) > 0.7);
});
test('göz kırpma mikro ifade sayılmaz', () => {
  const { micros } = run({ events: [{ at: 5000, ms: 180, bs: { eyeBlinkLeft: 0.8, eyeBlinkRight: 0.8, eyeSquintLeft: 0.3, eyeSquintRight: 0.3, browDownLeft: 0.2, browDownRight: 0.2 } }] });
  assert.equal(micros.length, 0);
});
test('hızlı baş dönüşündeki hareket elenir', () => {
  const { micros } = run({ events: [{ at: 5000, ms: 200, bs: smile(0.4) }], pose: (t) => (t > 4950 && t < 5250 ? [(t - 4950) * 0.1, 0, 0] : t >= 5250 ? [30, 0, 0] : [0, 0, 0]) });
  assert.equal(micros.length, 0);
});
test('kaş kalkması + göz açılması: şaşkınlık', () => {
  const { micros } = run({ events: [{ at: 5000, ms: 250, bs: { browInnerUp: 0.4, browOuterUpLeft: 0.4, browOuterUpRight: 0.4, eyeWideLeft: 0.3, eyeWideRight: 0.3 } }] });
  assert.equal(micros.length, 1);
  assert.equal(micros[0].key, 'saskin');
});
test('yüz kaybolunca sıfırlanır, öğrenilen nötr korunur', () => {
  const e = new Engine({ calibMs: 3000 });
  run({ sec: 4, engine: e });
  e.push(null);
  assert.ok(e.base);
});
test('konuşma sırasında ağız hareketleri belirgin mikro sayılmaz', () => {
  const events = [];
  for (let i = 0; i < 30; i++) events.push({ at: 4000 + i * 230, ms: 200, bs: { jawOpen: 0.3, mouthStretchLeft: 0.15, mouthStretchRight: 0.15 } });
  const { micros, states } = run({ sec: 11, events });
  assert.ok(states.some((s) => s.speaking));
  assert.equal(micros.filter((m) => m.t > 5000 && m.strong).length, 0);
});
test('gülümserken geçen öfke izi, altındaki ifadeyle birlikte bildirilir', () => {
  const { micros } = run({ sec: 12, events: [{ at: 5000, ms: 5000, bs: smile(0.5) }, { at: 7400, ms: 260, bs: { mouthPressLeft: 0.3, mouthPressRight: 0.3, dudakIncelme: 0.4 } }] });
  const m = micros.find((x) => x.key === 'kizgin');
  assert.ok(m, JSON.stringify(micros));
  assert.equal(m.altinda, 'mutlu');
});
test('30 karede süre ölçümü kare arası kestirimle 35 ms içinde', () => {
  // Yarım sinüste ölçülen süre: eşik üstünden tepe yarısına, 60 fps ile karşılaştırılır.
  const e = [{ at: 5011, ms: 300, bs: smile(0.4) }];
  const a = run({ fps: 60, noise: 0.004, events: e }).micros[0], b = run({ fps: 30, noise: 0.004, events: e }).micros[0];
  assert.ok(Math.abs(a.ms - b.ms) <= 35, `${a.ms} ${b.ms}`);
});
// Yakalama oranı: kare hızının sınırını ölçer.
test('yakalama tablosu', () => {
  for (const genlik of [0.3, 0.12]) for (const fps of [30, 20, 10]) {
    const row = {};
    for (const ms of [40, 67, 100, 200, 400]) {
      let hit = 0; const N = 100;
      for (let i = 0; i < N; i++) hit += run({ fps, sec: 6, seed: i + 1, events: [{ at: 4500 + i * 0.67, ms, bs: smile(genlik) }] }).micros.length > 0;
      row[ms] = hit;
    }
    console.log(`genlik ${genlik}  ${fps} fps  ` + Object.entries(row).map(([k, v]) => `${k} ms: %${v}`).join('  '));
    if (fps === 30 && genlik === 0.3) assert.ok(row[200] >= 90);
  }
});
