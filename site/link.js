// Telefon ile gözlük arasındaki bağ.
// Küçük mesajlar iki açık MQTT aracısından birden geçer (biri düşerse öbürü çalışır) ve
// eşleşme kodundan türetilen anahtarla uçtan uca şifrelenir. Görüntü buradan geçmez,
// WebRTC ile cihazdan cihaza gider; buradan yalnızca bağlantı kurma bilgisi geçer.

export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
export const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];

const enc = new TextEncoder(), dec = new TextDecoder();
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // karışan harfler yok
export const newCode = () => {
  let out = '';
  while (out.length < 8) {
    const b = crypto.getRandomValues(new Uint8Array(1))[0];
    if (b < 248) out += ALPHABET[b % 31];
  }
  return out;
};
export const cleanCode = (s) => s.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);

async function derive(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('mikro-ifade-v1'), iterations: 400000 }, base, 384));
  const topic = 'mi1/' + [...bits.slice(32)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { topic, key };
}

// --- MQTT 3.1.1, yalnız QoS 0 ---
const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, ...parts) {
  const len = parts.reduce((n, p) => n + p.length, 0), head = [type];
  let n = len;
  do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; head.push(b); } while (n);
  const out = new Uint8Array(head.length + len);
  out.set(head);
  let o = head.length;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

class Broker {
  constructor(url, topic, onData, onChange) {
    Object.assign(this, { url, topic, onData, onChange, ready: false, wait: 1000, closed: false });
    this.open();
  }
  open() {
    if (this.closed) return;
    clearTimeout(this.retry);
    let ws;
    try { ws = new WebSocket(this.url, 'mqtt'); } catch { this.later(); return; }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    let buf = new Uint8Array(0);
    ws.onopen = () => {
      const id = 'mi' + [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
      ws.send(packet(0x10, str('MQTT'), [4, 2, 0, 30], str(id)));
    };
    ws.onmessage = (e) => {
      this.heard = Date.now();
      const a = new Uint8Array(e.data), j = new Uint8Array(buf.length + a.length);
      j.set(buf); j.set(a, buf.length); buf = j;
      for (;;) {
        let len = 0, mul = 1, i = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128 && i < 5);
        if (buf.length < i + len) return;
        const type = buf[0] >> 4, body = buf.slice(i, i + len);
        buf = buf.slice(i + len);
        if (type === 2) {
          if (body[1] !== 0) { ws.close(); return; }
          ws.send(packet(0x82, [0, 1], str(this.topic), [0]));
          this.ping = setInterval(() => {
            if (Date.now() - this.heard > 40000) ws.close(); // uykudan sonra ölü kalmış bağlantı
            else if (ws.readyState === 1) ws.send(packet(0xc0));
          }, 15000);
        } else if (type === 9) { this.ready = true; this.wait = 1000; this.onChange(); }
        else if (type === 3) { const t = (body[0] << 8) | body[1]; this.onData(body.slice(2 + t)); }
      }
    };
    ws.onclose = () => {
      if (ws !== this.ws) return;
      clearInterval(this.ping);
      this.ready = false;
      this.onChange();
      this.later();
    };
    ws.onerror = () => ws.close();
  }
  later() {
    if (this.closed) return;
    this.retry = setTimeout(() => this.open(), this.wait);
    this.wait = Math.min(this.wait * 2, 15000);
  }
  send(bytes) {
    if (this.ready && this.ws.bufferedAmount < 65536) this.ws.send(packet(0x30, str(this.topic), bytes));
  }
  close() { this.closed = true; clearTimeout(this.retry); clearInterval(this.ping); this.ws?.close(); }
}

export class Link {
  // role: 'telefon' ya da 'gozluk'. Kendi mesajları ve tekrarlar elenir.
  constructor({ code, role, brokers = BROKERS, onMessage, onChange = () => {} }) {
    this.role = role;
    this.me = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('');
    this.seq = 0;
    this.seen = new Map();
    this.brokers = [];
    this.onMessage = onMessage;
    this.ready = derive(code).then(({ topic, key }) => {
      if (this.closed) return;
      this.key = key;
      this.brokers = brokers.map((u) => new Broker(u, topic, (d) => this.receive(d), onChange));
    });
  }
  get up() { return this.brokers.some((b) => b.ready); }
  async send(msg) {
    if (!this.key || !this.up) return;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = enc.encode(JSON.stringify({ r: this.role, f: this.me, n: ++this.seq, at: Date.now(), m: msg }));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, plain));
    const out = new Uint8Array(12 + ct.length);
    out.set(iv); out.set(ct, 12);
    for (const b of this.brokers) b.send(out);
  }
  async receive(d) {
    let p;
    try {
      p = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, this.key, d.slice(12))));
    } catch { return; } // bizim anahtarımızla şifrelenmemiş
    if (p.r === this.role) return;
    const seen = this.seen.get(p.f) ?? { max: 0, set: new Set() };
    if (seen.set.has(p.n) || p.n < seen.max - 200) return;
    seen.set.add(p.n); seen.max = Math.max(seen.max, p.n);
    if (seen.set.size > 400) seen.set = new Set([...seen.set].filter((n) => n > seen.max - 200));
    this.seen.set(p.f, seen);
    this.onMessage(p.m, p.f);
  }
  wake() { for (const b of this.brokers) if (!b.ready && b.ws?.readyState !== 0) { b.wait = 1000; b.open(); } }
  close() { this.closed = true; for (const b of this.brokers) b.close(); }
}

// Tek mesajda giden, aday adresleri içinde olan SDP.
export async function gathered(pc) {
  if (pc.iceGatheringState !== 'complete')
    await new Promise((res) => {
      const t = setTimeout(res, 2500);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
    });
  return pc.localDescription.sdp;
}
