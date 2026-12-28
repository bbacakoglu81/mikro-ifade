import { Panel } from './panel.js';
import { Analiz } from './analiz.js';
import { SoruEkran } from './soruEkran.js';
import { Link, cleanCode, gathered, ICE, BROKERS } from './link.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const brokers = q.get('araci') ? q.get('araci').split(',') : BROKERS;
const panel = new Panel($('panel')), video = $('video');
let link, pc, akis, selamZ;
const yaz = (t) => { $('durumYazi').textContent = t; };

const kayit = (s) => { const d = document.createElement('div'); d.textContent = `${new Date().toLocaleTimeString('tr')}  ${s}`; $('kayitlar').prepend(d); };
const soruGoster = (ac) => { $('panel').hidden = ac; $('soruKok').hidden = !ac; if (ac) soru.ac(); else soru.birak(); };
const soru = new SoruEkran($('soruKok'), { kaynak: panel.kirpik, sor: (k) => analiz.soruBasla(k), kapat: () => soruGoster(false) });

const analiz = new Analiz({
  video, kirpik: panel.kirpik, ogrenmeMs: +(q.get('ogrenme') ?? 20000),
  model: { islemci: (q.get('islemci') ?? 'GPU').toUpperCase(), yuz: +(q.get('yuz') ?? 2) },
  // yuz: 2, çünkü model tek yüzde noktaları zaman içinde yumuşatıp hızlı hareketi törpülüyor (test/yumusatma.mjs)
  onDurum: (m) => { if (m.etiket === 'Şu an') m.etiket = `Şu an, ${m.fps} kare/sn`; panel.al(m); link?.send(m); },
  onSoru: (m) => {
    soru.al(m); link?.send(m);
    if (m.faz === 'sonuc' && !m.gecersiz) kayit(`${m.no}. soru: ${m.baslik} (${m.etiket}). ${m.ozet}`);
  },
  onMikro: (m) => {
    panel.al(m); link?.send(m);
    kayit(`${m.durum}. ${m.etiket}, ${m.guc}. ${m.kanit}`);
  },
});
window.__analiz = analiz;

async function kaynak(stream) {
  akis = stream;
  video.srcObject = stream;
  await video.play();
  yaz('Yüz modeli yükleniyor');
  await analiz.basla();
  panel.bos.hidden = true;
  yaz('Okuyor. İlk 20 saniye kişinin normal yüzünü öğrenir.');
  stream.getVideoTracks()[0].onended = () => { dur(); yaz('Görüntü kesildi'); };
}
function dur() {
  soruGoster(false); soru.sifirla();
  analiz.dur();
  clearInterval(selamZ);
  akis?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); akis = null;
  pc?.close(); pc = null; link?.close(); link = null;
  video.srcObject = null; panel.bos.hidden = false; panel.sifirla({}); yaz('');
}
const dene = (f) => async () => { dur(); try { await f(); } catch (e) { console.error(e); dur(); yaz(e.name === 'NotAllowedError' ? 'İzin verilmedi' : 'Açılamadı: ' + e.message); } };

$('web').onclick = dene(async () => kaynak(await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } } })));
$('pencere').onclick = dene(async () => kaynak(await navigator.mediaDevices.getDisplayMedia({ audio: false, video: { frameRate: { ideal: 30 } } })));
$('gozluk').onclick = dene(async () => {
  const kod = cleanCode($('kod').value);
  if (kod.length !== 8) { yaz('Gözlükte görünen 8 karakterlik kodu yaz'); return; }
  try { localStorage.gozlukKod = kod; } catch {}
  yaz('Gözlük bekleniyor');
  const selam = () => link?.send({ t: 'merhaba', video: pc?.connectionState === 'connected' });
  link = new Link({ code: kod, role: 'bilgisayar', brokers, onChange: selam, onMessage: async (m) => {
    if (m.t === 'ogren') analiz.ogren();
    if (m.t === 'soru') analiz.soruBasla(!!m.kontrol);
    if (m.t !== 'offer') return;
    pc?.close();
    const p = (pc = new RTCPeerConnection({ iceServers: ICE }));
    p.ontrack = (e) => { if (p === pc) kaynak(new MediaStream([e.track])).catch((x) => yaz('Açılamadı: ' + x.message)); };
    p.onconnectionstatechange = () => { if (p === pc && p.connectionState === 'failed') yaz('Görüntü bağlanamadı. İki cihaz aynı Wi-Fi ağında mı?'); };
    try {
      await p.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      await p.setLocalDescription(await p.createAnswer());
      link?.send({ t: 'answer', id: m.id, sdp: await gathered(p) });
    } catch (e) { console.warn(e); }
  } });
  selamZ = setInterval(selam, 2500);
});
$('dur').onclick = dur;
$('ogren').onclick = () => { analiz.ogren(); soru.sifirla(); soruGoster(false); };
$('soruAc').onclick = () => { if (akis) soruGoster(true); else yaz('Önce bir görüntü kaynağı seç'); };
$('hassas').oninput = (e) => analiz.motor.setSensitivity(+e.target.value);
$('csv').onclick = () => {
  const c = analiz.csv();
  if (!c) { yaz('Henüz kayıt yok'); return; }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([c], { type: 'text/csv' })), download: 'mikro-ifade.csv' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
try { $('kod').value = localStorage.gozlukKod ?? ''; } catch {}
panel.sifirla({ durum: 'Hazır', yorum: 'Soldan bir görüntü kaynağı seç' });
