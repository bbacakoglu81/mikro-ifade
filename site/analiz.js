// Bir videodan sürekli okuma: yüz noktaları -> motor -> okuma mesajları.
// Gözlükte ve bilgisayarda aynı kod çalışır.
import { Engine } from './engine.js';
import { mikroYorum, durumYorum } from './yorum.js';
import { SoruModu } from './soru.js';

const SIFIR = [0, 0, 0];
const url = (p) => new URL(p, import.meta.url).href;
let model;

export async function modelYukle({ islemci = 'GPU', yuz = 1 } = {}) {
  if (model) return model;
  const { FaceLandmarker } = await import('./vendor/vision_bundle.mjs');
  const wasm = { wasmLoaderPath: url('vendor/vision_wasm_internal.js'), wasmBinaryPath: url('vendor/vision_wasm_internal.wasm') };
  const kur = (delegate) => FaceLandmarker.createFromOptions(wasm, {
    baseOptions: { modelAssetPath: url('vendor/face_landmarker.task'), delegate },
    runningMode: 'VIDEO', numFaces: yuz, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
  });
  try { model = await kur(islemci); } catch (e) { if (islemci === 'CPU') throw e; console.warn('GPU olmadı, CPU deneniyor', e); model = await kur('CPU'); }
  return model;
}

const acilar = (m) => { // 4x4, sütun düzeni -> derece
  const d = 180 / Math.PI;
  return [Math.atan2(m[8], m[10]) * d, Math.asin(Math.max(-1, Math.min(1, -m[9]))) * d, Math.atan2(m[1], m[5]) * d];
};
const uzak = (a, b, o) => Math.hypot((a.x - b.x) * o, a.y - b.y, (a.z - b.z) * o);

export class Analiz {
  constructor({ video, kirpik, onDurum, onMikro, onSoru = () => {}, hassas = 5, ogrenmeMs = 20000, model: ayar = {} }) {
    Object.assign(this, { video, kirpik, onDurum, onMikro, onSoru, ayar });
    this.soru = new SoruModu(onSoru);
    this.g = kirpik.getContext('2d', { alpha: false });
    this.motor = new Engine({ sensitivity: hassas, calibMs: ogrenmeMs });
    this.tur = 0;
    this.kayit = [];
  }
  async basla() {
    this.model = await modelYukle(this.ayar);
    this.tur++;
    this.sonT = -1; this.sonDurum = 0; this.kutu = null; this.sonuc = null; this.islemMs = [];
    this.ogren();
    this.dongu(this.tur);
  }
  ogren() { this.motor.recalibrate(); this.soru.sifirla(); }
  soruBasla(kontrol) {
    if (!this.soru.basla(this.sonT, kontrol) && !this.soru.aktif) this.onSoru({ t: 'q', faz: 'hazirdegil', not: 'Önce normal yüzünü öğrenmem gerek, birkaç saniye bekle' });
  }
  dur() { this.tur++; }

  dongu(tur) {
    const v = this.video;
    const isle = (t) => {
      if (tur !== this.tur) return;
      this.dongu(tur);
      if (t > this.sonT && v.videoWidth) { this.sonT = t; this.kare(t); }
    };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback((_, m) => isle(m.captureTime ?? performance.now()));
    else requestAnimationFrame(() => { const yeni = v.currentTime !== this.sonCT; this.sonCT = v.currentTime; if (yeni) isle(performance.now()); else if (tur === this.tur) this.dongu(tur); });
  }

  kare(t) {
    const bas = performance.now(), v = this.video, r = this.model.detectForVideo(v, t);
    let en = -1, gen = 0;
    r.faceLandmarks.forEach((l, i) => {
      let a = 1, b = 0;
      for (const p of l) { if (p.x < a) a = p.x; if (p.x > b) b = p.x; }
      if (b - a > gen) { gen = b - a; en = i; }
    });
    if (en < 0) { this.sonuc = this.motor.push(null); this.kutu = null; this.soru.yuzYok(t); }
    else {
      const l = r.faceLandmarks[en], bs = {}, o = v.videoWidth / v.videoHeight;
      for (const c of r.faceBlendshapes[en].categories) bs[c.categoryName] = c.score;
      // Dudak kalınlığı (üst: 0-13, alt: 14-17) göz arası uzaklığa oranla; incelme pozitif olsun.
      const kalin = (uzak(l[0], l[13], o) + uzak(l[14], l[17], o)) / uzak(l[33], l[263], o);
      bs.dudakIncelme = 1 - 2.5 * kalin;
      let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
      for (const p of l) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      const h = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, h: y1 - y0 }, k = this.kutu;
      this.kutu = k ? { cx: k.cx + 0.15 * (h.cx - k.cx), cy: k.cy + 0.15 * (h.cy - k.cy), h: k.h + 0.1 * (h.h - k.h) } : h;
      this.yuzPx = Math.round(gen * v.videoWidth);
      const pose = acilar(r.facialTransformationMatrixes[en].data);
      this.sonuc = this.motor.push({ t, bs, pose, size: gen });
      this.soru.push(t, bs, pose, this.sonuc);
      this.bs = bs;
      const m = this.sonuc.micro;
      if (m) {
        const y = mikroYorum(m);
        this.kayit.push({ saat: new Date().toISOString(), sure_ms: m.ms, hata_ms: m.hataMs, tepe_ms: m.tepeMs, kare: m.frames, guc: y.guc, tahmin: m.key ?? '', altinda: m.altinda ?? '', hareket: m.moves.join('+'), oran: m.ratio });
        this.onMikro({ t: 'm', id: `${this.tur}-${m.id}`, ...y });
      }
    }
    this.kirp();
    this.islemMs.push(performance.now() - bas);
    if (this.islemMs.length > 30) this.islemMs.shift();
    if (bas - this.sonDurum > 95) { this.sonDurum = bas; this.onDurum(this.durum()); }
  }

  get fps() { return this.motor.frameMs ? Math.round(1000 / this.motor.frameMs) : 0; }

  durum() {
    const s = this.sonuc, ek = { t: 's', fps: this.fps };
    if (!s || s.status === 'yuz-yok') return { ...ek, etiket: 'Durum', durum: 'Yüz yok', kanit: '', yorum: 'Karşındaki kadrajda değil', sor: 'Yüzüne doğru bak', bars: SIFIR, iz: null };
    if (s.status !== 'canli') return { ...ek, etiket: `Hazırlık, %${Math.round((s.progress ?? 0) * 100)}`, durum: 'Öğreniyor', kanit: '', yorum: 'Kişinin normal yüzünü öğreniyorum', sor: 'Havadan sudan konuş', bars: SIFIR, iz: null };
    const d = this.soru.metin() ?? durumYorum(s.state, s.speaking);
    // Yüz küçükse mikro hareket birkaç pikselin altında kalır.
    if (s.moving) d.kanit = 'Baş hareketi var, okuma bekliyor';
    else if (this.yuzPx < 110) d.kanit = 'Yüz çok uzak, biraz yaklaş';
    return { ...ek, etiket: 'Şu an', ...d, bars: this.soru.g.map((b) => +b.toFixed(2)), iz: [s.iz.agiz, s.iz.goz, s.iz.kas].map((x) => +Math.max(0, x).toFixed(2)) };
  }

  // Pencere için yüzü ortalar.
  kirp() {
    const v = this.video, W = v.videoWidth, H = v.videoHeight, w = this.kirpik.width, h = this.kirpik.height;
    const k = this.kutu ?? { cx: 0.5, cy: 0.5, h: 0.6 };
    let sh = Math.min(H, Math.max(H * 0.12, k.h * H * 1.6)), sw = (sh * w) / h;
    if (sw > W) { sw = W; sh = (sw * h) / w; }
    this.g.drawImage(v, Math.max(0, Math.min(W - sw, k.cx * W - sw / 2)), Math.max(0, Math.min(H - sh, k.cy * H - sh * 0.54)), sw, sh, 0, 0, w, h);
  }

  csv() {
    if (!this.kayit.length) return null;
    const k = Object.keys(this.kayit[0]);
    return '\ufeff' + [k.join(';'), ...this.kayit.map((r) => k.map((x) => r[x]).join(';'))].join('\n');
  }
}
