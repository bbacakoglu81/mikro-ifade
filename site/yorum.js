// Ölçümden metne: hangi duygu izi, kaç ms, ne anlama gelebilir, ne sorulabilir.
// Yorumlar olasılıktır; yüz hareketi düşünceyi ya da yalanı göstermez.
import { CHANNELS } from './engine.js';

const SOZ = {
  mutlu:     { durum: 'Keyifli',   iz: 'Keyif izi',      yorum: 'İçten içe hoşuna gitmiş olabilir',        sor: 'Bu konuda kal: “En sevdiğin yanı ne?”' },
  saskin:    { durum: 'Şaşkın',    iz: 'Şaşkınlık izi',  yorum: 'Bunu beklemiyordu, belli etmek istememiş olabilir', sor: 'Sor: “Bunu biliyor muydun?”' },
  uzgun:     { durum: 'Üzgün',     iz: 'Üzüntü izi',     yorum: 'Bu ona dokunmuş, geçiştiriyor olabilir',  sor: 'Yavaşla: “Bu senin için nasıldı?”' },
  korku:     { durum: 'Endişeli',  iz: 'Endişe izi',     yorum: 'Bir şey onu tedirgin etmiş olabilir',     sor: 'Rahatlat, sonra sor: “Seni düşündüren ne?”' },
  kizgin:    { durum: 'Gergin',    iz: 'Öfke izi',       yorum: 'Karşı çıktığı bir şeyi tutuyor olabilir', sor: 'Sor: “Buna katılmadığın bir yer var mı?”' },
  tiksinti:  { durum: 'Hoşnutsuz', iz: 'Tiksinti izi',   yorum: 'Bunu içinden reddetmiş olabilir',         sor: 'Başka bir seçenek öner, yüzünü izle' },
  kucumseme: { durum: 'Mesafeli',  iz: 'Küçümseme izi',  yorum: 'İkna olmamış ya da üstten bakıyor olabilir', sor: 'Sor: “Sence nasıl olmalı?”' },
};
const ORTU = { saskin: 'şaşkınlık', uzgun: 'üzüntü', korku: 'endişe', kizgin: 'öfke', tiksinti: 'tiksinti', kucumseme: 'küçümseme' };
const BOLGE = { agiz: 'Ağız', goz: 'Göz', kas: 'Kaş' };

const buyuk = (s) => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);
const hareket = (moves, n = 2) => moves.slice(0, n).map((k) => CHANNELS[k].ad).join(', ');

export function mikroYorum(m) {
  const s = SOZ[m.key], ortulu = m.altinda === 'mutlu' && ORTU[m.key];
  return {
    etiket: `Mikro, ${m.ms} ms (±${m.hataMs})`,
    durum: s ? s.iz : 'Belirsiz iz',
    kanit: `${BOLGE[m.bolge]}: ${hareket(m.moves)}, ${m.tepeMs} ms'de tepe`,
    yorum: ortulu ? `Gülümserken altından ${ortulu} geçti, saklıyor olabilir` : s ? s.yorum : 'Bir şey kıpırdadı ama anlamı net değil',
    sor: s ? s.sor : 'Aynı konuya dön, tekrarlıyor mu bak',
    guc: m.strong ? 'belirgin' : 'zayıf',
  };
}

export function durumYorum(st, speaking) {
  const s = SOZ[st.key];
  if (s) return { durum: s.durum, kanit: 'Süren ifade: ' + hareket(st.moves), yorum: s.yorum, sor: s.sor };
  if (st.key) return { durum: 'Belirsiz', kanit: 'Süren hareket: ' + hareket(st.moves), yorum: 'Yorum yapacak kadar işaret yok', sor: 'Dinlemeye devam et' };
  return { durum: 'Normal', kanit: '', yorum: speaking ? 'Kendi normalinde konuşuyor' : 'Yüzü kendi normalinde', sor: 'Dinlemeye devam et' };
}
export { buyuk };
