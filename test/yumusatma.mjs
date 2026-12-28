// Model, hızlı hareketi zaman içinde yumuşatıyor mu? Fotoğraf tek karede 12 px kaydırılır, izleyen karelerde gecikme ölçülür.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
const srv = spawn(process.execPath, ['sunucu.mjs'], { env: { ...process.env, PORT: 8091 } });
await new Promise((r) => srv.stdout.once('data', r));
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.goto('http://localhost:8091/bilgisayar.html');
const { readFileSync } = await import('node:fs');
const foto = 'data:image/jpeg;base64,' + readFileSync('test/portrait.jpg').toString('base64');
for (const yuz of [1, 2]) console.log('numFaces', yuz, await p.evaluate(async ([foto, yuz]) => {
  const { FaceLandmarker } = await import('/vendor/vision_bundle.mjs');
  const m = await FaceLandmarker.createFromOptions({ wasmLoaderPath: '/vendor/vision_wasm_internal.js', wasmBinaryPath: '/vendor/vision_wasm_internal.wasm' }, { baseOptions: { modelAssetPath: '/vendor/face_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: yuz });
  const i = new Image(); i.src = foto; await i.decode();
  const c = document.createElement('canvas'); c.width = 480; c.height = 640; const g = c.getContext('2d');
  const x = [], sure = []; let t = 1000;
  for (let k = 0; k < 30; k++) { g.drawImage(i, -120 + (k >= 20 ? 12 : 0), 0, 720, 899); const s = performance.now(); const r = m.detectForVideo(c, (t += 33)); sure.push(performance.now() - s); x.push(r.faceLandmarks[0][61].x * 480); }
  m.close();
  return { kayma: x.slice(19, 27).map((v) => +(v - x[19]).toFixed(1)), ms: Math.round(sure.sort((a, b) => a - b)[15]) };
}, [foto, yuz]));
await b.close(); srv.kill();
