// Soru modunun ekranları: hazırlık, bekleme, okuma, sonuç, karşılaştırma.
// Gözlükte ve bilgisayarda aynıdır; ölçümü soru.js yapar, buraya yalnız mesajı gelir.
import { GOSTERGE, seviye, sn } from './soru.js';

const KONTROL = 2, CEVAPSIZ_MS = 10000;
const el = (etiket, sinif, ...ic) => { const e = document.createElement(etiket); e.className = sinif; e.append(...ic); return e; };

export class SoruEkran {
  // kaynak: yüzün çizildiği canvas; sor(kontrolMu): okumayı başlatır; kapat: canlı ekrana döner
  constructor(kok, { kaynak, sor, kapat }) {
    Object.assign(this, { kok, kaynak, sor, kapat });
    kok.classList.add('soru');
    this.yuz = Object.assign(el('canvas', 'yuz'), { width: 280, height: 270 });
    this.sifirla();
  }
  sifirla() { clearTimeout(this.bekleZ); this.faz = 'hazirlik'; this.kontrol = 0; this.normal = null; this.sorular = []; this.son = null; this.not = ''; }

  ac() {
    this.acik = true;
    clearInterval(this.yuzZ);
    const yuzCiz = () => this.yuz.getContext('2d').drawImage(this.kaynak, 0, 0);
    yuzCiz();
    this.yuzZ = setInterval(yuzCiz, 66);
    this.ciz(this.faz === 'hazirlik' || this.faz === 'oku' ? this.faz : 'bekle');
  }
  cik() { this.acik = false; clearInterval(this.yuzZ); this.kapat(); }
  birak() { this.acik = false; clearInterval(this.yuzZ); }

  basla() {
    if (this.okuyor) return;
    this.okuyor = true; this.not = '';
    this.kontrolMu = this.faz === 'hazirlik';
    this.son = { olay: [{ t: 0, ad: 'Soru bitti' }] };
    clearTimeout(this.bekleZ);
    this.bekleZ = setTimeout(() => this.birakOku('Okuma gelmedi, tekrar dene'), CEVAPSIZ_MS);
    this.ciz(this.kontrolMu ? 'hazirlik' : 'oku');
    this.sor(this.kontrolMu);
  }
  birakOku(not) { clearTimeout(this.bekleZ); this.okuyor = false; this.not = not; this.ciz(this.kontrolMu ? 'hazirlik' : 'bekle'); }

  al(m) {
    if (m.faz === 'oku') { if (this.okuyor && !m.kontrol) { this.son = m; this.ciz('oku'); } return; }
    if (!this.okuyor) return; // geç kalan ya da başkasına ait mesaj
    if (m.faz === 'hazirdegil') return this.birakOku(m.not);
    if (m.gecersiz && m.kontrol) return this.birakOku(`${m.yorum}, tekrar sor`);
    clearTimeout(this.bekleZ);
    this.okuyor = false;
    if (m.faz === 'kontrol') { this.kontrol = m.sayi; this.normal = m.normal; this.ciz(m.sayi >= KONTROL ? 'bekle' : 'hazirlik'); return; }
    this.son = m;
    if (!m.gecersiz) this.sorular.push(m);
    this.ciz('sonuc');
  }

  ciz(faz) {
    this.faz = faz;
    if (!this.acik) return;
    this.kok.replaceChildren(...this[faz]());
    this.kok.querySelector('.ana')?.focus();
  }
  dugmeler(...d) {
    return el('div', 'alt', ...d.map(([ad, is, ana]) => { const b = el('button', ana ? 'ana' : '', ad); b.onclick = is; return b; }));
  }
  pencere(kucuk) { return el('div', 'yuzKutu' + (kucuk ? ' kucuk' : ''), this.yuz); }

  hazirlik() {
    const satir = (i) => {
      const bitti = this.kontrol > i;
      const ad = bitti ? `${i + 1}. soru okundu` : this.kontrol === i && this.okuyor ? 'Cevabını okuyorum' : `${i + 1}. soru bekleniyor`;
      return el('div', 'adim', el('span', bitti ? 'tamam' : '', bitti ? '✓' : String(i + 1)), ad);
    };
    return [
      el('h1', '', 'Önce iki kolay soru sor'),
      el('p', 'gri', 'Cevabını bildiğin sorular olsun. Doğru cevap verirken yüzü, bakışı ve hızı nasıl, bunu öğreniyorum.'),
      el('div', 'hazir', this.pencere(true), el('div', 'adimlar', satir(0), satir(1))),
      el('p', this.not ? 'pembe' : '', this.not || (this.normal ? `Normal cevap süresi: ${sn(this.normal)}` : 'Sorun biter bitmez “Sorum bitti”ye bas')),
      this.dugmeler(['Çık', () => this.cik()], ['Atla', () => { if (!this.okuyor) this.ciz('bekle'); }], [this.okuyor ? 'Okuyor' : 'Sorum bitti', () => this.basla(), true]),
    ];
  }

  tepki(ust, baslik, v, olay, yorum, sor, dugmeler) {
    if (olay.length > 4) olay = olay.slice(1);
    if (olay.length > 4) olay = [...olay.slice(0, 3), olay.at(-1)];
    const kutu = this.pencere();
    kutu.classList.toggle('iz', !!olay.at(-1)?.mikro);
    return [
      el('div', 'ust', kutu, el('div', 'yan', el('div', '', el('div', 'gri', ust), el('h1', '', baslik)), el('div', 'olcek', ...GOSTERGE.map((ad, i) => {
        const dolu = el('div', v && v[i] > 0.65 ? 'dolu cok' : 'dolu');
        dolu.style.width = `${100 * (v?.[i] ?? 0)}%`;
        return el('div', '', el('div', 'baslik', el('b', '', ad), el('span', 'gri', v ? seviye(v[i]) : '')), el('div', 'yol', dolu));
      })))),
      el('div', 'olay', ...olay.map((e) => el('div', e.mikro ? 'pembe' : '', el('span', 'gri', sn(e.t)), e.ad))),
      el('div', 'yorum', yorum), el('div', 'sor', sor), dugmeler,
    ];
  }
  bekle() {
    return this.tepki('Soru modu', 'Sorunu sor', null, [], this.not || 'Sorun biter bitmez “Sorum bitti”ye bas', 'Tepkiyi son 1 saniyeden başlayarak okurum',
      this.dugmeler(['Çık', () => this.cik()], ['Sorular', () => this.ciz('liste')], ['Sorum bitti', () => this.basla(), true]));
  }
  oku() { return this.tepki('Soru modu', 'Tepkisini okuyorum', null, this.son.olay, '', '', this.dugmeler(['Okuyor', () => {}, true])); }
  sonuc() {
    const m = this.son;
    return this.tepki('Tepki', m.baslik, m.gecersiz ? null : m.v, m.olay, m.yorum, m.sor,
      this.dugmeler(['Çık', () => this.cik()], ['Sorular', () => this.ciz('liste')], ['Yeni soru', () => { this.not = ''; this.ciz('bekle'); }, true]));
  }
  liste() {
    const farkli = this.sorular.filter((s) => s.etiket !== 'normal'), tepe = (s) => Math.max(...s.v);
    const en = farkli.length ? farkli.reduce((a, b) => (tepe(b) > tepe(a) ? b : a)) : null;
    return [
      el('h1', '', en ? `En çok ${en.no}. soruda değişti` : this.sorular.length ? 'Belirgin bir fark yok' : 'Henüz soru yok'),
      el('div', 'sorular', ...this.sorular.slice(-4).map((s) => el('div', '', el('div', '', el('b', '', `${s.no}. soru`), el('div', 'gri', s.ozet)), el('b', s.etiket === 'normal' ? 'gri' : s.etiket.startsWith('şüphe') ? 'pembe' : 'mavi', s.etiket)))),
      el('div', 'sor', en ? `${en.no}. soruyu başka kelimelerle tekrar sor. Aynı tepki dönüyor mu bak.` : ''),
      this.dugmeler(['Geri', () => this.ciz('bekle')], ['Yeni soru', () => this.ciz('bekle'), true]),
    ];
  }
}
