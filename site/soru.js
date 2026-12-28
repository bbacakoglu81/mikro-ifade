// Soru modu ve üç sürekli gösterge: emin değil, kaçınma, şüphe.
// Hepsi kişinin kendi normalinden sapmadır. Yalanı gösteren güvenilir bir yüz ya da göz
// işareti bilinmiyor (PMC7767987), bu yüzden "şüphe" hiçbir zaman hüküm olarak yazılmaz.
// Emin olmamanın işaretleri (gecikme, kaş, "tuhaf yüz") Swerts ve Krahmer 2005'ten.
export const GOSTERGE = ['Emin değil', 'Kaçınma', 'Şüphe'];
export const seviye = (v) => (v > 0.65 ? 'yüksek' : v > 0.35 ? 'orta' : 'düşük');

const GERI_MS = 1000;       // çimdik geç kalabilir, bu kadar geriden okunur
const EN_UZUN_MS = 6000;    // bu sürede konuşmazsa "cevap vermedi"
const CEVAP_SONRASI_MS = 1200;
const VARSAYILAN_GECIKME = 900;
const OLUMSUZ = { tiksinti: 'Tiksinti izi', kizgin: 'Öfke izi', korku: 'Endişe izi', kucumseme: 'Küçümseme izi', uzgun: 'Üzüntü izi' };
const clamp = (x) => Math.max(0, Math.min(1, x));
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

// Bakış yönü, derece: baş açısı + göz (blendshape 1 yaklaşık 30 derece).
export function bakis(bs, pose) {
  const g = (k) => bs[k] ?? 0;
  const yan = (g('eyeLookOutLeft') - g('eyeLookInLeft') + g('eyeLookInRight') - g('eyeLookOutRight')) / 2;
  const dik = (g('eyeLookUpLeft') + g('eyeLookUpRight') - g('eyeLookDownLeft') - g('eyeLookDownRight')) / 2;
  return [pose[0] + 30 * yan, pose[1] + 30 * dik];
}

// Konuşma başlangıcı: çene açılıp en az bir kez geri kapanıyorsa (tek açılış esneme/şaşkınlık olabilir).
export function konusmaBasi(k, t0) {
  for (let i = 0; i < k.length; i++) {
    if (k[i].t < t0 || k[i].cene < 0.25) continue;
    let tepe = k[i].cene, indi = false;
    for (let j = i + 1; j < k.length && k[j].t - k[i].t < 900; j++) {
      tepe = Math.max(tepe, k[j].cene);
      if (!indi && k[j].cene < tepe * 0.6) indi = true;
      if (indi && k[j].cene > 0.25 && k[j].cene > k[j - 1].cene) return k[i].t;
    }
  }
  return null;
}

// Koşulun kesintisiz en az enAz ms sürdüğü parçalar.
function parcalar(k, kosul, enAz) {
  const out = []; let bas = null, son = null;
  for (const f of k) {
    if (kosul(f)) { bas ??= f.t; son = f.t; }
    else { if (bas !== null && son - bas >= enAz) out.push([bas, son]); bas = null; }
  }
  if (bas !== null && son - bas >= enAz) out.push([bas, son]);
  return out;
}

export class SoruModu {
  constructor(yolla) { this.yolla = yolla; this.sifirla(); }
  sifirla() {
    this.k = []; this.ogren = []; this.merkez = null; this.esik = 12;
    this.mikrolar = []; this.aktif = null; this.kontrol = []; this.sorular = []; this.g = [0, 0, 0]; this.sonT = null;
  }

  push(t, bs, pose, sonuc) {
    const b = bakis(bs, pose);
    if (sonuc.status === 'ogreniyor') { this.ogren.push(b); return; }
    if (sonuc.status !== 'canli') return;
    if (!this.merkez) {
      const x = median(this.ogren.map((o) => o[0])), y = median(this.ogren.map((o) => o[1]));
      this.merkez = [x, y];
      this.esik = Math.max(12, Math.min(25, 4 * median(this.ogren.map((o) => Math.hypot(o[0] - x, o[1] - y)))));
      this.ogren = [];
    }
    const h = sonuc.ham;
    this.k.push({
      t, kacis: Math.hypot(b[0] - this.merkez[0], b[1] - this.merkez[1]) / this.esik, // 1 ve üstü: başka yere bakıyor
      cene: sonuc.cene, kas: Math.max(h.icKas, h.disKas, h.kasCat), sik: Math.max(h.dudakSik, h.dudakInce), goz: sonuc.blink > 0.4, hareketli: sonuc.moving,
    });
    while (this.k.length && t - this.k[0].t > 9000) this.k.shift();
    if (sonuc.micro) this.mikrolar.push(sonuc.micro);
    this.mikrolar = this.mikrolar.filter((m) => t - m.t < 9000);
    this.surekli(t);
    if (this.aktif) this.izle(t);
  }

  // Yüz kaybolursa soru yarım kalmasın.
  yuzYok(t) { if (this.aktif && t - this.aktif.bas > EN_UZUN_MS) this.bitir(t); }

  // Son 4 saniye.
  surekli(t) {
    const k = this.k.filter((f) => f.t > t - 4000);
    if (k.length < 5) return;
    const oran = (f) => k.filter(f).length / k.length;
    const kacis = oran((f) => f.kacis > 1), kas = oran((f) => f.kas > 0.33), sik = oran((f) => f.sik > 0.33);
    // Konuşma içinde duraksama: önce de sonra da konuşuyor, arada en az 600 ms çene durgun.
    const sus = parcalar(k, (f) => f.cene < 0.15, 600).filter(([a, b]) => k.some((f) => f.t < a && f.cene > 0.3) && k.some((f) => f.t > b && f.cene > 0.3)).length;
    const neg = this.mikrolar.filter((m) => m.t > t - 4000 && OLUMSUZ[m.key]).length;
    const hedef = [
      clamp(0.4 * Math.min(1, sus) + 0.45 * kas + 0.25 * kacis),
      clamp(0.75 * kacis + 0.3 * Math.min(1, neg)),
      clamp(0.25 * kacis + 0.3 * Math.min(1, neg) + 0.2 * sik + 0.2 * Math.min(1, sus)),
    ];
    const m = 1 - Math.exp(-(t - (this.sonT ?? t)) / 500);
    this.sonT = t;
    this.g = this.g.map((v, i) => v + m * (hedef[i] - v));
    this.neden = [sus && 'duraksadı', kas > 0.3 && 'kaşı oynadı', kacis > 0.3 && 'bakışı kaydı', neg && 'olumsuz iz geçti', sik > 0.3 && 'dudağını sıktı'].filter(Boolean);
  }

  // Süren gösterge metni; belirgin bir şey yoksa null.
  metin() {
    const i = this.g.indexOf(Math.max(...this.g));
    if (this.g[i] < 0.5 || !this.neden?.length) return null;
    const kanit = this.neden.slice(0, 3).join(', ');
    return { kanit: kanit.charAt(0).toLocaleUpperCase('tr') + kanit.slice(1), ...[
      { durum: 'Emin değil', yorum: 'Söylediğinden pek emin görünmüyor', sor: 'Sor: “Bundan ne kadar eminsin?”' },
      { durum: 'Kaçınıyor', yorum: 'Konudan uzaklaşıyor ya da düşünüyor olabilir', sor: 'Aynı konuya başka yoldan dön' },
      { durum: 'Normalinden saptı', yorum: 'Birkaç işaret birden değişti', sor: 'Soru moduna geç, açık bir soru sor' }][i] };
  }

  basla(t, kontrolMu) {
    if (!this.merkez || this.aktif) return false;
    this.aktif = { bas: t, kontrol: kontrolMu, gonderilen: -1, cevap: null };
    return true;
  }

  olaylar(t) {
    const { bas } = this.aktif, k = this.k.filter((f) => f.t >= bas - GERI_MS), ol = [{ t: 0, ad: 'Soru bitti' }];
    for (const m of this.mikrolar) if (m.t >= bas - GERI_MS) ol.push({ t: m.t - bas, ad: `${OLUMSUZ[m.key] ?? (m.key === 'mutlu' ? 'Keyif izi' : m.key === 'saskin' ? 'Şaşkınlık izi' : 'Belirsiz iz')}, ${m.ms} ms`, mikro: true, neg: !!OLUMSUZ[m.key], bas: m.t });
    const kac = parcalar(k, (f) => f.kacis > 1 && !f.goz, 250), kas = parcalar(k, (f) => f.kas > 0.33 && !f.goz, 500);
    if (kac.length) ol.push({ t: kac[0][0] - bas, ad: 'Bakışını kaçırdı' });
    if (kas.length) ol.push({ t: kas[0][0] - bas, ad: 'Kaşı oynadı' });
    this.aktif.cevap ??= konusmaBasi(k, bas - 300);
    const c = this.aktif.cevap;
    if (c !== null) ol.push({ t: Math.max(0, c - bas), ad: 'Cevaba başladı', cevap: true });
    return { ol: ol.sort((a, b) => a.t - b.t), k, kac, kas };
  }

  izle(t) {
    const { ol } = this.olaylar(t), a = this.aktif;
    if (ol.length !== a.gonderilen) { a.gonderilen = ol.length; this.yolla({ t: 'q', faz: 'oku', kontrol: a.kontrol, olay: ol.map(sade) }); }
    if ((a.cevap !== null && t - Math.max(a.cevap, a.bas) > CEVAP_SONRASI_MS) || t - a.bas > EN_UZUN_MS) this.bitir(t);
  }

  get normalGecikme() {
    const g = this.kontrol.filter((c) => c.gecikme !== null).map((c) => c.gecikme);
    return g.length ? g.reduce((a, b) => a + b) / g.length : null;
  }

  bitir(t) {
    const a = this.aktif, { ol, k, kac, kas } = this.olaylar(t);
    this.aktif = null;
    const sure = Math.max(1, t - (a.bas - GERI_MS)), top = (p) => p.reduce((s, [x, y]) => s + y - x, 0) / sure;
    const o = { // ham işaretler
      gecikme: a.cevap === null ? null : Math.max(0, a.cevap - a.bas),
      kacis: clamp(top(kac) * 1.6), kas: clamp(top(kas) * 2), neg: Math.min(1, ol.filter((e) => e.neg).length * 0.7),
      sik: clamp(top(parcalar(k, (f) => f.sik > 0.33, 200)) * 2),
    };
    if (k.length < 20 || k.filter((f) => f.hareketli).length > k.length * 0.5) {
      this.yolla({ t: 'q', faz: 'sonuc', kontrol: a.kontrol, gecersiz: true, baslik: 'Okuyamadım', v: [0, 0, 0], olay: [], yorum: 'Yüz yeterince net görünmedi', sor: 'Yüzüne bakarak tekrar sor' });
      return;
    }
    if (a.kontrol) {
      this.kontrol.push(o);
      this.yolla({ t: 'q', faz: 'kontrol', sayi: this.kontrol.length, normal: this.normalGecikme });
      return;
    }
    // Doğru cevap verirken de yaptığı şeyler sayılmaz.
    const n = this.kontrol.length, ort = (f) => (n ? this.kontrol.reduce((s, c) => s + c[f], 0) / n : 0);
    const f = Object.fromEntries(['kacis', 'kas', 'neg', 'sik'].map((x) => [x, clamp(o[x] - ort(x))]));
    const normal = this.normalGecikme ?? VARSAYILAN_GECIKME;
    const gec = o.gecikme === null ? 1 : clamp((o.gecikme - normal - 250) / 1200);
    const v = [
      clamp(0.55 * gec + 0.35 * f.kas + 0.15 * f.kacis),
      clamp(0.6 * f.kacis + 0.35 * f.neg + (o.gecikme === null ? 0.35 : 0.1 * gec)),
      clamp(0.25 * gec + 0.25 * f.kacis + 0.35 * f.neg + 0.2 * f.sik),
    ].map((x) => +x.toFixed(2));
    const i = v.indexOf(Math.max(...v)), var_ = v[i] > 0.35;
    const METIN = [
      { baslik: 'Emin değil', yorum: 'Cevabı bilmiyor ya da tahmin ediyor olabilir', sor: 'Sor: “Ne kadar eminsin?”' },
      { baslik: 'Kaçındı', yorum: 'Bu konudan kaçıyor ya da düşünüyor olabilir', sor: 'Başka kelimelerle sor. Şüphe yalan kanıtı değil.' },
      { baslik: 'Normalinden saptı', yorum: 'Birkaç işaret birden değişti', sor: 'Ayrıntı iste. Şüphe yalan kanıtı değil.' }];
    const m = o.gecikme === null ? { baslik: 'Cevap vermedi', yorum: 'Düşünüyor ya da kaçınıyor olabilir', sor: 'Bekle ya da başka kelimelerle sor' }
      : var_ ? METIN[i] : { baslik: 'Normal tepki', yorum: 'Kendi normalinden belirgin sapmadı', sor: 'Sonraki soruya geç' };
    const olay = ol.map((e) => sade(e.cevap ? { ...e, ad: `Cevaba başladı, normali ${sn(normal)}${this.normalGecikme === null ? ' (varsayım)' : ''}` } : e));
    if (o.gecikme === null) olay.push({ t: EN_UZUN_MS, ad: 'Konuşmaya başlamadı' });
    const s = { no: this.sorular.length + 1, v, baslik: m.baslik, etiket: var_ ? `${GOSTERGE[i].toLocaleLowerCase('tr')}: ${seviye(v[i])}` : 'normal', ozet: [...ol.filter((e) => e.ad !== 'Soru bitti' && !e.cevap).slice(0, 2).map((e, j) => { const a = e.ad.split(',')[0]; return j ? a.toLocaleLowerCase('tr') : a; }), o.gecikme === null ? 'cevap vermedi' : `${sn(o.gecikme)} sonra cevap`].join(', ') };
    this.sorular.push(s);
    this.yolla({ t: 'q', faz: 'sonuc', olay, ...m, ...s });
  }
}
const sade = ({ t, ad, mikro }) => ({ t: Math.round(t), ad, ...(mikro && { mikro }) });
export const sn = (ms) => (ms / 1000).toFixed(1).replace('.', ',') + ' sn';
