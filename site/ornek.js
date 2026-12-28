// Kamera olmadan ekranı görmek için çizilmiş yüz ve uydurma okumalar.
const ANLAR = [
  { y: { ac: 9 }, b: [0.08, 0.06, 0.05], iz: [0.5, 0.1, 0.1], durum: 'Normal', yorum: 'Kendi normalinde konuşuyor', sor: 'Dinlemeye devam et' },
  { y: { agiz: 16, goz: 6 }, b: [0.05, 0.05, 0.04], iz: [2.4, 1, 0.2], durum: 'Keyifli', kanit: 'Süren ifade: dudak kenarı kalktı', yorum: 'Bu hoşuna gidiyor olabilir', sor: 'Bu konuda kal' },
  { y: { kasIc: 9, goz: 6 }, b: [0.2, 0.3, 0.42], iz: [2.9, 0.4, 1.6], mikro: { etiket: 'Mikro, 230 ms (±33)', durum: 'Öfke izi', kanit: "Ağız: dudak inceldi, 90 ms'de tepe", yorum: 'Gülümserken altından öfke geçti, saklıyor olabilir', sor: 'Sor: “Buna katılmadığın bir yer var mı?”' }, durum: 'Keyifli', yorum: '', sor: '' },
  { y: { kas: -11, goz: 12, ac: 10 }, b: [0.78, 0.46, 0.2], iz: [0.8, 2.2, 2.6], durum: 'Emin değil', kanit: 'Duraksadı, kaşı oynadı, bakışı kaydı', yorum: 'Söylediğinden pek emin görünmüyor', sor: 'Sor: “Bundan ne kadar eminsin?”' },
];
const SORULAR = [
  { v: [0.35, 0.8, 0.55], baslik: 'Kaçındı', etiket: 'kaçınma: yüksek', yorum: 'Bu konudan kaçıyor ya da düşünüyor olabilir', sor: 'Başka kelimelerle sor. Şüphe yalan kanıtı değil.', ozet: 'Tiksinti izi, bakışını kaçırdı, 2,1 sn sonra cevap',
    olay: [{ t: 0, ad: 'Soru bitti' }, { t: 300, ad: 'Tiksinti izi, 180 ms', mikro: true }, { t: 800, ad: 'Bakışını kaçırdı' }, { t: 2100, ad: 'Cevaba başladı, normali 0,7 sn' }] },
  { v: [0.82, 0.25, 0.18], baslik: 'Emin değil', etiket: 'emin değil: yüksek', yorum: 'Cevabı bilmiyor ya da tahmin ediyor olabilir', sor: 'Sor: “Ne kadar eminsin?”', ozet: 'Kaşı oynadı, 1,9 sn sonra cevap',
    olay: [{ t: 0, ad: 'Soru bitti' }, { t: 600, ad: 'Kaşı oynadı' }, { t: 1900, ad: 'Cevaba başladı, normali 0,7 sn' }] },
  { v: [0.12, 0.08, 0.1], baslik: 'Normal tepki', etiket: 'normal', yorum: 'Kendi normalinden belirgin sapmadı', sor: 'Sonraki soruya geç', ozet: '0,6 sn sonra cevap',
    olay: [{ t: 0, ad: 'Soru bitti' }, { t: 600, ad: 'Cevaba başladı, normali 0,7 sn' }] },
];
function ciz(c, y) {
  const g = c.getContext('2d'), f = { kas: 0, kasIc: 0, goz: 8, agiz: 0, ac: 0, ...y }, e = (x, yy, a, b, r) => { g.fillStyle = r; g.beginPath(); g.ellipse(x, yy, a, b, 0, 0, 7); g.fill(); };
  g.save(); g.translate(0, -24);
  g.fillStyle = '#22303a'; g.fillRect(0, 0, 280, 316);
  e(140, 330, 120, 86, '#3f7f86'); g.fillStyle = '#c98f6d'; g.fillRect(110, 210, 60, 46);
  e(140, 112, 86, 100, '#33231f'); e(140, 130, 74, 104, '#e2ab87');
  for (const s of [-1, 1]) {
    e(140 + s * 30, 128, 13, f.goz, '#fdf6ef'); e(140 + s * 30, 128, 6, Math.min(f.goz, 6), '#2b1d18');
    g.strokeStyle = '#33231f'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath();
    g.moveTo(140 + s * 46, 108 + f.kas); g.lineTo(140 + s * 14, 106 + f.kas + f.kasIc); g.stroke();
  }
  g.strokeStyle = '#8f3f3c'; g.fillStyle = '#5b2424'; g.lineWidth = 6; g.beginPath();
  if (f.ac) { g.ellipse(140, 196, 18, f.ac, 0, 0, 7); g.fill(); } else { g.moveTo(110, 194); g.quadraticCurveTo(140, 196 + 2 * f.agiz, 170, 194); }
  g.stroke(); g.restore();
}
export function ornekBaslat(canvas, yolla) {
  let n = 0, onceki = -1, iz = [0, 0, 0];
  const z = setInterval(() => {
    const i = Math.floor(n++ / 42) % ANLAR.length, a = ANLAR[i];
    if (i !== onceki) { onceki = i; ciz(canvas, a.y); if (a.mikro) yolla({ t: 'm', id: 'o' + n, guc: 'örnek', ...a.mikro }); }
    iz = iz.map((v, k) => v + 0.3 * (a.iz[k] * (a.mikro && n % 42 > 4 ? 0.3 : 1) - v));
    yolla({ t: 's', etiket: 'Örnek', bars: a.b, iz, durum: a.durum, kanit: a.kanit ?? '', yorum: a.yorum, sor: a.sor });
  }, 100);
  let soruZ = [], sira = 0, kontrol = 0;
  const soru = (kontrolMu) => {
    if (kontrolMu) { soruZ.push(setTimeout(() => yolla({ t: 'q', faz: 'kontrol', sayi: ++kontrol, normal: 700 }), 1200)); return; }
    const o = SORULAR[sira % SORULAR.length], no = ++sira;
    o.olay.forEach((e, i) => soruZ.push(setTimeout(() => yolla({ t: 'q', faz: 'oku', olay: o.olay.slice(0, i + 1) }), Math.max(0, e.t))));
    soruZ.push(setTimeout(() => yolla({ t: 'q', faz: 'sonuc', no, ...o }), o.olay.at(-1).t + 1000));
  };
  return { soru, dur: () => { clearInterval(z); soruZ.forEach(clearTimeout); soruZ = []; } };
}
