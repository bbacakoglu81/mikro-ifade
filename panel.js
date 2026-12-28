// Okuma panosu: gözlükte ve bilgisayarda aynı görünüm.
import { GOSTERGE, seviye } from './soru.js';
const MIKRO_MS = 4000, PENCERE_MS = 5000;
const RENK = ['#ffffff', '#a9d2ff', '#ffd27a'], AD = ['Ağız', 'Göz', 'Kaş'];
const yaz = (el, t) => { if (el.textContent !== t) el.textContent = t; };

export class Panel {
  constructor(kok) {
    kok.innerHTML = `
<div class="ust"><div class="pencere"><canvas class="kirpik" width="280" height="270"></canvas><span class="bos">Görüntü yok</span></div>
<div class="sag"><div><div class="etiket"></div><h1 class="durum">…</h1></div><div class="cubuklar">${GOSTERGE.map((a) => `<div><div class="ad">${a}<span></span></div><div class="yol"><div class="dolu"></div></div></div>`).join('')}</div></div></div>
<canvas class="iz" width="552" height="70" role="img" aria-label="Son 5 saniyede ağız, göz ve kaş hareketi"></canvas>
<div class="yazi"><div class="kanit"></div><div class="yorum"></div><div class="sor"></div></div>`;
    const $ = (c) => kok.querySelector('.' + c);
    Object.assign(this, { kok, kirpik: $('kirpik'), bos: $('bos'), etiket: $('etiket'), durum: $('durum'), kanit: $('kanit'), yorum: $('yorum'), sor: $('sor'), izC: $('iz') });
    this.g = this.izC.getContext('2d');
    this.satir = [...$('cubuklar').children];
    this.sev = this.satir.map((s) => s.querySelector('span'));
    this.dolu = this.satir.map((s) => s.querySelector('.dolu'));
    this.nokta = []; this.isaret = []; this.bitis = 0; this.olaylar = [];
  }
  al(m) {
    const t = performance.now();
    if (m.t === 'm') {
      this.olaylar.unshift({ ...m, saat: Date.now() });
      this.olaylar.length = Math.min(this.olaylar.length, 50);
      this.isaret.push(t);
      this.bitis = t + MIKRO_MS;
      this.kok.classList.add('mikro');
      this.metin({ ...m, etiket: `${m.etiket}, ${m.guc}` });
      return;
    }
    this.cubuk(m.bars);
    if (m.iz) this.nokta.push([t, ...m.iz]); else this.nokta = [];
    this.ciz(t);
    if (t < this.bitis) return;
    this.kok.classList.remove('mikro');
    this.metin(m);
  }
  metin(m) { for (const k of ['etiket', 'durum', 'kanit', 'yorum', 'sor']) yaz(this[k], m[k] ?? ''); }
  cubuk(b) {
    b.forEach((v, i) => { this.dolu[i].style.transform = `scaleX(${v})`; this.satir[i].classList.toggle('en', v > 0.65); yaz(this.sev[i], seviye(v)); });
  }
  ciz(t) {
    const { g } = this, W = this.izC.width, H = this.izC.height, X = (z) => 58 + ((z - t + PENCERE_MS) / PENCERE_MS) * (W - 58);
    this.nokta = this.nokta.filter((n) => n[0] > t - PENCERE_MS);
    this.isaret = this.isaret.filter((n) => n > t - PENCERE_MS);
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,157,176,.45)';
    for (const z of this.isaret) g.fillRect(X(z) - 14, 0, 14, H);
    g.font = '600 16px system-ui, sans-serif'; g.textBaseline = 'middle'; g.lineWidth = 2.5; g.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const y0 = (H / 3) * (i + 1) - 3, h = H / 3 - 5;
      g.fillStyle = g.strokeStyle = RENK[i];
      g.fillText(AD[i], 0, y0 - 7);
      g.beginPath();
      this.nokta.forEach((n, j) => { const y = y0 - (h * Math.min(n[i + 1], 3)) / 3; if (j) g.lineTo(X(n[0]), y); else g.moveTo(X(n[0]), y); });
      g.stroke();
    }
  }
  sifirla(m) { this.kok.classList.remove('mikro'); this.bitis = 0; this.nokta = []; this.cubuk([0, 0, 0]); this.g.clearRect(0, 0, 999, 99); this.metin(m); }
}
