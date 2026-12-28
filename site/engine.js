// İfade motoru: kare kare gelen yüz ölçümlerinden (MediaPipe blendshape) kısa ve
// uzun süren hareketleri ayırır. Tarayıcıdan bağımsızdır, test/engine.test.mjs ile sınanır.

const avg = (a, b) => (b === undefined ? a : (a + b) / 2);

// min: bir hareketin sayılması için gereken en küçük değişim (0-1 ölçeğinde).
export const CHANNELS = {
  icKas:     { ad: 'iç kaş kalktı',       bolge: 'kas',  min: 0.07, src: ['browInnerUp'] },
  disKas:    { ad: 'dış kaş kalktı',      bolge: 'kas',  min: 0.07, src: ['browOuterUpLeft', 'browOuterUpRight'] },
  kasCat:    { ad: 'kaş indi',            bolge: 'kas',  min: 0.06, src: ['browDownLeft', 'browDownRight'] },
  gozAc:     { ad: 'üst kapak açıldı',    bolge: 'goz',  min: 0.06, src: ['eyeWideLeft', 'eyeWideRight'] },
  gozKis:    { ad: 'göz kısıldı',         bolge: 'goz',  min: 0.09, src: ['eyeSquintLeft', 'eyeSquintRight'] },
  burun:     { ad: 'burun kırıştı',       bolge: 'agiz', min: 0.04, src: ['noseSneerLeft', 'noseSneerRight'] },
  ustDudak:  { ad: 'üst dudak kalktı',    bolge: 'agiz', min: 0.07, src: ['mouthUpperUpLeft', 'mouthUpperUpRight'] },
  gulus:     { ad: 'dudak kenarı kalktı', bolge: 'agiz', min: 0.08, src: ['mouthSmileLeft', 'mouthSmileRight'] },
  dudakAsagi:{ ad: 'dudak kenarı indi',   bolge: 'agiz', min: 0.06, src: ['mouthFrownLeft', 'mouthFrownRight'] },
  dudakGer:  { ad: 'dudak yana gerildi',  bolge: 'agiz', min: 0.07, src: ['mouthStretchLeft', 'mouthStretchRight'] },
  dudakSik:  { ad: 'dudak bastırıldı',    bolge: 'agiz', min: 0.08, src: ['mouthPressLeft', 'mouthPressRight'] },
  dudakInce: { ad: 'dudak inceldi',       bolge: 'agiz', min: 0.10, src: ['dudakIncelme'] }, // yüz noktalarından ölçülür
  ceneKas:   { ad: 'çene ucu kalktı',     bolge: 'agiz', min: 0.08, src: ['mouthShrugLower'] },
  tekYan:    { ad: 'tek yanlı dudak',     bolge: 'agiz', min: 0.10, src: null },
  cene:      { ad: 'çene açıldı',         bolge: 'agiz', min: 0.12, src: ['jawOpen'] },
};
const KEYS = Object.keys(CHANNELS);

export const EMOTIONS = {
  mutlu: 'Mutluluk', saskin: 'Şaşkınlık', uzgun: 'Üzüntü', korku: 'Korku',
  kizgin: 'Öfke', tiksinti: 'Tiksinti', kucumseme: 'Küçümseme',
};

export const MICRO_MAX_MS = 500;
export const ONSET_MAX_MS = 260;
const CALIB_MIN_FRAMES = 25;

export function channelsFrom(bs) {
  const out = {};
  for (const k of KEYS) {
    const s = CHANNELS[k].src;
    if (s) out[k] = avg(...s.map((n) => bs[n] ?? 0));
  }
  out.tekYan = Math.abs((bs.mouthSmileLeft ?? 0) - (bs.mouthSmileRight ?? 0));
  return out;
}

const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[s.length >> 1] : 0;
};
const clamp = (x) => Math.max(0, Math.min(1, x));

// v: kanal -> 0..1 şiddet. Kas-duygu eşlemesi FACS araştırmacı kılavuzundaki bileşimlerden
// (özet tablo: PMC7264164, Tablo 3). Duygu adı bir tahmindir, ölçüm değildir.
export function guessEmotion(v) {
  const g = (k) => v[k] ?? 0;
  const kasUst = Math.max(g('icKas'), g('disKas'));
  const sikma = Math.max(g('dudakSik'), g('dudakInce')); // AU23/24, istemli taklidi zor
  const s = {
    mutlu: g('gulus') ? 0.75 * g('gulus') + 0.25 * g('gozKis') : 0,                                   // 12, 6+12
    saskin: kasUst || (g('gozAc') && g('cene')) ? 0.55 * kasUst + 0.25 * g('gozAc') + 0.2 * g('cene') : 0, // 1+2+5, 5+26
    korku: g('dudakGer') || (g('gozAc') && g('icKas') && g('kasCat'))
      ? 0.6 * g('dudakGer') + 0.3 * g('gozAc') + 0.15 * g('icKas') + 0.15 * g('kasCat') : 0,           // 20, 5+20, 1+2+4
    uzgun: g('dudakAsagi') || (g('icKas') && !g('disKas'))
      ? 0.5 * g('dudakAsagi') + 0.4 * (g('disKas') ? 0 : g('icKas')) + 0.15 * g('kasCat') + 0.1 * g('ceneKas') : 0, // 1, 1+4, 15
    kizgin: g('kasCat') || sikma
      ? 0.45 * g('kasCat') + 0.45 * sikma + 0.15 * Math.max(g('gozAc'), g('gozKis')) + 0.1 * g('ceneKas') : 0, // 4+5/7, 17+24, 23
    tiksinti: Math.min(1, 0.6 * g('burun') + 0.6 * g('ustDudak')),                                     // 9, 10
    kucumseme: g('tekYan') > g('gulus') ? 0.8 * g('tekYan') : 0,                                       // tek yanlı 12/14
  };
  const order = Object.entries(s).sort((a, b) => b[1] - a[1]);
  const [best, second] = order;
  if (best[1] < 0.15 || best[1] - second[1] < 0.04) return { key: null, score: best[1] };
  return { key: best[0], score: best[1] };
}

function barsFrom(v) {
  return [
    v.gulus,
    0.7 * Math.max(v.icKas, v.disKas) + 0.3 * v.gozAc,
    0.8 * v.kasCat + 0.2 * v.gozKis,
    0.7 * v.dudakAsagi + 0.3 * v.icKas,
    Math.max(v.dudakSik, v.dudakInce, v.dudakGer, 0.5 * v.kasCat),
  ];
}

export class Engine {
  constructor({ sensitivity = 5, calibMs = 20000 } = {}) {
    this.calibMs = calibMs;
    this.setSensitivity(sensitivity);
    this.nextId = 1;
    this.recalibrate();
  }

  // 1 (az hassas) .. 10 (çok hassas)
  setSensitivity(s) { this.gain = 2 ** ((5 - s) / 4); }

  recalibrate() {
    this.calib = { start: null, rows: [] };
    this.base = null;
    this.sigma = null;
    this.reset();
  }

  reset() {
    this.active = {};
    this.cooling = {}; // biten hareket eşiğin iyice altına inmeden yenisi başlamaz
    this.pending = null;
    this.last = null;
    this.blinkUntil = -1e9;
    this.moveUntil = -1e9;
    this.jaw = [];
    this.speakUntil = -1e9;
    this.stateCand = null;
    this.state = { key: null, level: 0 };
    this.dts = [];
    this.bars = [0, 0, 0, 0, 0];
    this.prevD = null;
    this.prevT = null;
  }

  // Değer iki kare arasında eşiği geçtiyse geçiş anını doğrusal kestirir.
  cross(k, d, level, t) {
    const p = this.prevD?.[k];
    if (p === undefined || this.prevT === null || p === d) return t;
    return this.prevT + clamp((level - p) / (d - p)) * (t - this.prevT);
  }

  threshold(k) { return Math.max(CHANNELS[k].min, 5 * this.sigma[k]) * this.gain; }

  // f: { t (ms), bs: {blendshape: 0..1}, pose: [yaw, pitch, roll] derece, size: yüz genişliği (0..1) }
  // f null ise yüz görünmüyor.
  push(f) {
    if (!f) { this.reset(); return { status: 'yuz-yok', micro: null }; }
    const { t, bs, pose = [0, 0, 0], size = 0.3 } = f;
    const dt = this.last ? t - this.last.t : 0;
    if (this.last && dt <= 0) return { status: 'atlandi', micro: null };
    if (dt > 600) this.reset();
    if (dt > 0 && dt <= 600) { this.dts.push(dt); if (this.dts.length > 30) this.dts.shift(); }

    const x = channelsFrom(bs);
    const blink = avg(bs.eyeBlinkLeft ?? 0, bs.eyeBlinkRight ?? 0);

    // Baş hareketi: hızlı dönüş ya da yaklaşma ölçümü bozar.
    if (this.last && dt > 0) {
      const win = this.poseHist.filter((p) => t - p.t <= 150);
      const ref = win[0] ?? this.last;
      const span = Math.max(t - ref.t, 1) / 1000;
      const speed = Math.max(...pose.map((p, i) => Math.abs(p - ref.pose[i]))) / Math.max(span, 0.1);
      const zoom = Math.abs(size - ref.size) / Math.max(ref.size, 0.01) / Math.max(span, 0.1);
      if (speed > 45 || zoom > 1.2) this.moveUntil = t + 200;
      this.poseHist = win;
    } else this.poseHist = [];
    this.poseHist.push({ t, pose, size });
    this.last = { t, pose, size };

    // Öğrenme: ilk calibMs içindeki yüz (konuşurken de olabilir) kişinin normali sayılır.
    if (!this.base) {
      const c = this.calib;
      c.start ??= t;
      if (blink < 0.35 && t > this.moveUntil) c.rows.push(x);
      const progress = Math.min(1, (t - c.start) / this.calibMs, c.rows.length / CALIB_MIN_FRAMES);
      if (progress < 1) return { status: 'ogreniyor', progress, micro: null };
      this.base = {}; this.sigma = {};
      for (const k of KEYS) {
        const col = c.rows.map((r) => r[k]);
        this.base[k] = median(col);
        this.sigma[k] = 1.4826 * median(col.map((v) => Math.abs(v - this.base[k])));
      }
      c.rows = [];
    }

    if (blink > 0.35) this.blinkUntil = t + 180;
    const moving = t <= this.moveUntil;
    const speaking = this.updateSpeech(t, x.cene);

    const level = {};
    const raw0 = {};
    const iz = { agiz: 0, goz: 0, kas: 0 }; // bölge başına, eşiğe oranla hareket (1 = eşik)
    const raw = {}; // çubuklar için eşiksiz, sürekli şiddet
    let micro = null;
    for (const k of KEYS) {
      const d = x[k] - this.base[k];
      const talkMul = speaking && CHANNELS[k].bolge === 'agiz' ? 2 : 1;
      const thr = this.threshold(k) * talkMul;
      const a = this.active[k];
      raw0[k] = d;
      if (!moving && !(blink > 0.35 && CHANNELS[k].bolge !== 'agiz')) iz[CHANNELS[k].bolge] = Math.max(iz[CHANNELS[k].bolge], d / thr);
      raw[k] = moving ? 0 : clamp(d / (3 * thr));
      if (!a) {
        if (d < 0.6 * thr) delete this.cooling[k];
        if (d > thr && !this.cooling[k]) this.active[k] = { t0: this.cross(k, d, thr, t), altinda: this.state.key, peak: d, tPeak: t, frames: 1, bad: false, thr };
        else {
          const w = 1 - Math.exp(-Math.max(dt, 0) / 5000);
          if (!moving) this.base[k] += w * d;
        }
      } else {
        const off = Math.max(a.thr * 0.6, a.peak * 0.5);
        if (d > a.peak) { a.peak = d; a.tPeak = t; }
        if (d < off) {
          delete this.active[k];
          this.cooling[k] = true;
          this.finish(k, a, this.cross(k, d, off, t));
        } else {
          a.frames++;
          // 15 sn'den uzun kalan ifade artık kişinin duruşudur, nötr yavaşça oraya kayar.
          if (t - a.t0 > 15000 && !moving) this.base[k] += (1 - Math.exp(-dt / 20000)) * d;
        }
      }
      const now = this.active[k];
      if (now) {
        if (moving) now.bad = true;
        if (t <= this.blinkUntil && CHANNELS[k].bolge !== 'agiz') now.bad = true;
        if (speaking && CHANNELS[k].bolge === 'agiz') now.talk = true;
        if (t - now.t0 > MICRO_MAX_MS) level[k] = clamp(d / (3 * now.thr));
      }
    }
    this.prevD = raw0;
    if (this.pending && t - this.pending.tEnd > 120) { micro = this.emit(); }
    this.prevT = t;

    const mix = 1 - Math.exp(-Math.max(dt, 1) / 180);
    const target = barsFrom(raw);
    this.bars = this.bars.map((b, i) => b + mix * (target[i] - b));

    // Süren ifade: yarım saniyeden uzun kalan hareketler.
    const g = guessEmotion(level);
    const moves = Object.entries(level).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
    const candKey = g.key ?? (moves.length ? 'belirsiz' : null);
    if (candKey !== this.stateCand?.key) this.stateCand = { key: candKey, since: t };
    if (t - this.stateCand.since >= 200) this.state = { key: candKey };
    return {
      status: 'canli', micro, speaking, moving, bars: this.bars, iz, blink,
      ham: raw, cene: raw0.cene / (3 * this.threshold('cene')), // cene: konuşma eşiği katlanmadan
      state: { key: this.state.key, level: this.state.key ? clamp(g.score) : 0, moves },
    };
  }

  get frameMs() { return this.dts.length ? median(this.dts) : 0; }

  updateSpeech(t, jaw) {
    const h = this.jaw;
    h.push({ t, v: jaw });
    while (h.length && t - h[0].t > 1200) h.shift();
    const swing = Math.max(0.06, 8 * this.sigma.cene);
    let turns = 0, dir = 0, ext = h[0].v;
    for (const p of h) {
      const d = p.v - ext;
      if (dir >= 0 && d > 0) ext = p.v;
      else if (dir <= 0 && d < 0) ext = p.v;
      if (dir <= 0 && d > swing) { dir = 1; turns++; ext = p.v; }
      else if (dir >= 0 && d < -swing) { dir = -1; turns++; ext = p.v; }
    }
    if (turns >= 4) this.speakUntil = t + 700;
    return t <= this.speakUntil;
  }

  finish(k, a, t) {
    const ms = t - a.t0;
    if (a.bad || ms > MICRO_MAX_MS || a.tPeak - a.t0 > ONSET_MAX_MS) return;
    const part = { k, ...a, ms };
    if (this.pending && a.t0 - this.pending.tEnd < 120) {
      this.pending.parts.push(part);
      this.pending.tEnd = Math.max(this.pending.tEnd, t);
    } else this.pending = { parts: [part], tEnd: t };
  }

  emit() {
    const { parts } = this.pending;
    this.pending = null;
    parts.sort((a, b) => b.peak / b.thr - a.peak / a.thr);
    const v = {};
    for (const p of parts) v[p.k] = clamp(p.peak / (3 * p.thr));
    const top = parts[0];
    const t0 = Math.min(...parts.map((p) => p.t0));
    const frames = Math.max(...parts.map((p) => p.frames));
    const g = guessEmotion(v);
    // "belirgin": en az 3 karede görüldü, eşiği iyice aştı ve konuşmaya denk gelmedi.
    const strong = frames >= 3 && top.peak >= 1.6 * top.thr && !parts.some((p) => p.talk);
    return {
      id: this.nextId++, t: t0, ms: Math.round(Math.max(...parts.map((p) => p.t0 + p.ms)) - t0),
      tepeMs: Math.max(0, Math.round(top.tPeak - t0)), hataMs: Math.round(this.frameMs),
      bolge: CHANNELS[top.k].bolge, altinda: top.altinda,
      frames, strong, key: g.key, moves: parts.slice(0, 3).map((p) => p.k),
      ratio: +(top.peak / top.thr).toFixed(2),
    };
  }
}
