// Gözlük uygulaması. Kendi kamerasıyla tek başına çalışır; istenirse kamerayı
// bilgisayardaki sayfaya (bilgisayar.html) aktarır, hesap orada yapılır.
import { Panel } from './panel.js';
import { SoruEkran } from './soruEkran.js';
import { Link, newCode, gathered, ICE, BROKERS } from './link.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const brokers = q.get('araci') ? q.get('araci').split(',') : BROKERS; // yalnız test için
const panel = new Panel($('panel')), video = $('video');
let ekran = 'giris', mod = null, akis, analiz, link, pc, teklif, ornek, sonMesaj = 0;

const soru = new SoruEkran($('soruKok'), {
  kaynak: panel.kirpik,
  sor: (kontrol) => { if (ornek) ornek.soru(kontrol); else if (mod === 'pc') link?.send({ t: 'soru', kontrol }); else analiz?.soruBasla(kontrol); },
  kapat: () => goster('canli'),
});

function goster(ad) {
  ekran = ad;
  for (const e of ['giris', 'canli', 'liste', 'soru']) $(e).hidden = e !== ad;
  if (ad === 'soru') soru.ac(); else { soru.birak(); ($(ad).querySelector('.ana') ?? $(ad).querySelector('button')).focus(); }
}

const HATA = {
  NotFoundError: 'Kamera bu uygulamaya kapalı. Meta hesabının doğrulanmış ve Geliştirici Modu\'nun açık olması gerekiyor.',
  NotAllowedError: 'Kamera izni verilmedi. Başlat\'a basıp izin ver.',
  NotReadableError: 'Kamera şu an başka bir şeyde kullanılıyor (arama ya da çekim olabilir).',
};
async function kamera(yuksek) {
  const iste = (v) => navigator.mediaDevices.getUserMedia({ video: v, audio: false });
  try { return await iste({ width: { ideal: yuksek ? 720 : 480 }, height: { ideal: yuksek ? 1280 : 640 }, frameRate: { ideal: 30 } }); }
  catch (e) { if (e.name !== 'OverconstrainedError') throw e; return iste(true); }
}

async function basla(yeni) {
  $('hata').textContent = 'Kamera açılıyor';
  try {
    akis = await kamera(yeni === 'pc');
    video.srcObject = akis;
    await video.play();
    akis.getVideoTracks()[0].onended = () => { kapat(); $('hata').textContent = 'Kamera kapandı.'; };
    mod = yeni;
    if (mod === 'pc') pcBaslat();
    else {
      $('hata').textContent = 'Yüz modeli yükleniyor, ilk seferde biraz sürer';
      const { Analiz } = await import('./analiz.js');
      analiz ??= new Analiz({
        video, kirpik: panel.kirpik, onMikro: (m) => panel.al(m), onDurum: yerelDurum, onSoru: (m) => soru.al(m),
        ogrenmeMs: +(q.get('ogrenme') ?? 20000), hassas: +(q.get('hassas') ?? 5),
        model: { islemci: (q.get('islemci') ?? 'GPU').toUpperCase(), yuz: +(q.get('yuz') ?? 1) },
      });
      window.__analiz = analiz;
      await analiz.basla();
      if (mod !== yeni) return; // yüklenirken kapatıldı
    }
    panel.bos.hidden = true;
    $('hata').textContent = '';
    goster('canli');
  } catch (e) {
    console.error(e);
    kapat();
    $('hata').textContent = HATA[e.name] ?? 'Açılamadı: ' + e.message;
  }
}
function yerelDurum(m) {
  // 15 karenin altında kısa ifadeler kaçar, bunu gizleme.
  if (m.fps && m.fps < 15 && m.iz) m.etiket = `Yavaş: ${m.fps} kare/sn`;
  else if (m.fps && m.etiket === 'Şu an') m.etiket = `Şu an, ${m.fps} kare/sn`;
  panel.al(m);
}
function kapat() {
  mod = null;
  analiz?.dur();
  ornek?.dur(); ornek = null;
  soru.birak(); soru.sifirla();
  akis?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); akis = null;
  video.srcObject = null;
  pc?.close(); pc = null; teklif = null;
  link?.close(); link = null;
  panel.bos.hidden = false;
  if (ekran !== 'giris') goster('giris');
}

// --- Bilgisayarda hesaplama ---
function pcBaslat() {
  let kod;
  try { kod = localStorage.kod || (localStorage.kod = newCode()); } catch { kod = newCode(); }
  const adres = (location.host + location.pathname).replace(/index\.html$/, '') + 'bilgisayar.html';
  const bekle = () => panel.sifirla({ etiket: 'Bilgisayardaki kod', durum: kod.slice(0, 4) + ' ' + kod.slice(4), kanit: adres, yorum: 'Bu sayfayı bilgisayarda aç, kodu yaz', sor: 'Kamera görüntün yalnız o bilgisayara gider' });
  bekle();
  sonMesaj = 0;
  link = new Link({ code: kod, role: 'gozluk', brokers, onMessage: (m) => {
    if (m.t === 'merhaba') { if (!m.video && (!teklif || performance.now() - teklif.t > 10000)) teklifEt(); return; }
    if (m.t === 'answer') { if (teklif?.id === m.id && pc?.signalingState === 'have-local-offer') pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(console.warn); return; }
    if (m.t === 'q') { soru.al(m); return; }
    if (m.t === 's' || m.t === 'm') { sonMesaj = performance.now(); panel.al(m); }
  } });
  const g = panel.kirpik.getContext('2d'), benim = link;
  const ciz = setInterval(() => {
    if (link !== benim) { clearInterval(ciz); return; }
    if (video.videoWidth) { const s = Math.min(video.videoWidth, video.videoHeight); g.drawImage(video, (video.videoWidth - s) / 2, (video.videoHeight - s) / 2, s, (s * 270) / 280, 0, 0, 280, 270); }
    if (sonMesaj && performance.now() - sonMesaj > 5000) { sonMesaj = 0; bekle(); }
  }, 66);
}
async function teklifEt() {
  pc?.close();
  const benim = (teklif = { id: Math.random().toString(36).slice(2), t: performance.now() });
  const p = (pc = new RTCPeerConnection({ iceServers: ICE })), iz = akis.getVideoTracks()[0];
  iz.contentHint = 'detail'; // küçük hareket için keskinlik önemli
  const s = p.addTrack(iz, akis);
  await p.setLocalDescription(await p.createOffer());
  const par = s.getParameters();
  if (par.encodings?.length) { Object.assign(par.encodings[0], { maxBitrate: 8000000, maxFramerate: 30 }); par.degradationPreference = 'maintain-framerate'; s.setParameters(par).catch(() => {}); }
  const sdp = await gathered(p);
  if (teklif === benim) link?.send({ t: 'offer', id: benim.id, sdp });
}

// --- Düğmeler ---
$('basla').onclick = () => basla('yerel');
$('bilgisayar').onclick = () => basla('pc');
$('ornek').onclick = async () => {
  const { ornekBaslat } = await import('./ornek.js');
  panel.bos.hidden = true;
  goster('canli');
  ornek = ornekBaslat(panel.kirpik, (m) => (m.t === 'q' ? soru.al(m) : panel.al(m)));
};
$('dur').onclick = () => { kapat(); panel.olaylar.length = 0; panel.sifirla({}); };
$('geri').onclick = () => goster('canli');
$('soruAc').onclick = () => goster('soru');
$('ogren').onclick = () => { soru.sifirla(); if (mod === 'pc') link.send({ t: 'ogren' }); else analiz?.ogren(); goster('canli'); };
$('anlar').onclick = () => {
  const el = (t, c, x) => Object.assign(document.createElement(t), { className: c, textContent: x });
  $('satirlar').replaceChildren(...(panel.olaylar.length ? panel.olaylar.slice(0, 5).map((o) => {
    const d = el('div', 'satir', ''), g = el('div', '', '');
    g.append(el('b', '', o.durum), el('div', 'pembe', `${o.etiket}. ${o.kanit}`));
    d.append(el('span', '', new Date(o.saat).toLocaleTimeString('tr', { hour: '2-digit', minute: '2-digit' })), g);
    return d;
  }) : [el('p', '', 'Henüz mikro ifade yakalanmadı')]));
  goster('liste');
};
// Bileklik ve şakak kaydırması ok tuşu olarak gelir.
document.addEventListener('keydown', (e) => {
  const yon = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (e.key === 'Escape' && (ekran === 'liste' || ekran === 'soru')) { goster('canli'); return; }
  if (!yon) return;
  e.preventDefault();
  const b = [...$(ekran).querySelectorAll('button')];
  b[(b.indexOf(document.activeElement) + yon + b.length) % b.length].focus();
});
// Meta kuralı: sayfa görünmezken kamera açık kalmaz.
document.addEventListener('visibilitychange', () => { if (document.hidden && akis) { kapat(); $('hata').textContent = 'Ekran kapandığı için durdu.'; } });
$('basla').focus();
