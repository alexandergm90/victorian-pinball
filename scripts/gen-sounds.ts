/// <reference types="node" />
// Procedurally synthesises the game's sound effects as 16-bit mono WAV files.
// Usage: npx tsx scripts/gen-sounds.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SR = 22050;
const OUT = join(__dirname, '..', 'assets', 'sounds');

let seed = 12345;
function rnd() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
const noise = () => rnd() * 2 - 1;

function buffer(dur: number) {
  return new Float32Array(Math.round(dur * SR));
}

function addPartial(buf: Float32Array, freq: number, amp: number, decay: number, start = 0, attack = 0.001, phase = 0) {
  const s0 = Math.round(start * SR);
  for (let i = s0; i < buf.length; i++) {
    const t = (i - s0) / SR;
    const env = Math.min(1, t / attack) * Math.exp(-t / decay);
    if (env < 1e-4 && t > attack) break;
    buf[i] += Math.sin(2 * Math.PI * freq * t + phase) * amp * env;
  }
}

function addSweep(buf: Float32Array, f0: number, f1: number, amp: number, decay: number, start = 0, sweepTime = 0.1) {
  const s0 = Math.round(start * SR);
  let ph = 0;
  for (let i = s0; i < buf.length; i++) {
    const t = (i - s0) / SR;
    const f = f1 + (f0 - f1) * Math.exp(-t / sweepTime);
    ph += (2 * Math.PI * f) / SR;
    buf[i] += Math.sin(ph) * amp * Math.exp(-t / decay);
  }
}

function addNoise(buf: Float32Array, amp: number, decay: number, start = 0, lp = 1, hp = 0, attack = 0.0005) {
  const s0 = Math.round(start * SR);
  let y = 0;
  let prevX = 0;
  let hpY = 0;
  for (let i = s0; i < buf.length; i++) {
    const t = (i - s0) / SR;
    const env = Math.min(1, t / attack) * Math.exp(-t / decay);
    if (env < 1e-4 && t > attack) break;
    const x = noise();
    y += lp * (x - y);
    let out = y;
    if (hp > 0) {
      hpY = hp * (hpY + out - prevX);
      prevX = out;
      out = hpY;
    }
    buf[i] += out * amp * env;
  }
}

function normalize(buf: Float32Array, peak = 0.9) {
  let m = 0;
  for (const v of buf) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < buf.length; i++) buf[i] = (buf[i] / m) * peak;
  // short fade out to avoid clicks
  const f = Math.min(buf.length, Math.round(0.005 * SR));
  for (let i = 0; i < f; i++) buf[buf.length - 1 - i] *= i / f;
  return buf;
}

function writeWav(name: string, buf: Float32Array) {
  const data = Buffer.alloc(buf.length * 2);
  for (let i = 0; i < buf.length; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, buf[i])) * 32767), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  writeFileSync(join(OUT, `${name}.wav`), Buffer.concat([h, data]));
}

function bellTone(buf: Float32Array, f: number, amp: number, start: number, len = 1.6) {
  const ratios = [0.5, 1, 1.183, 1.506, 2.0, 2.514, 2.662, 3.011, 4.166];
  const amps = [0.35, 1, 0.6, 0.45, 0.5, 0.3, 0.25, 0.2, 0.12];
  ratios.forEach((r, i) => addPartial(buf, f * r, amp * amps[i], len / (1 + i * 0.6), start, 0.002, i));
  addNoise(buf, amp * 0.3, 0.01, start, 0.9);
}

mkdirSync(OUT, { recursive: true });

{
  const b = buffer(0.09);
  addNoise(b, 0.6, 0.003, 0, 1, 0.9);
  addPartial(b, 3300, 0.6, 0.02);
  addPartial(b, 5150, 0.4, 0.015);
  addPartial(b, 7600, 0.25, 0.01);
  writeWav('clack', normalize(b, 0.8));
}
{
  const b = buffer(0.18);
  addSweep(b, 260, 170, 0.8, 0.05);
  addPartial(b, 410, 0.35, 0.03);
  addNoise(b, 0.5, 0.012, 0, 0.25);
  writeWav('wood', normalize(b));
}
{
  const b = buffer(0.35);
  addPartial(b, 2350, 0.8, 0.09);
  addPartial(b, 3870, 0.45, 0.06);
  addPartial(b, 6020, 0.25, 0.04);
  addNoise(b, 0.3, 0.002, 0, 1, 0.9);
  writeWav('peg', normalize(b, 0.75));
}
{
  const b = buffer(0.25);
  addSweep(b, 220, 70, 1, 0.07, 0, 0.03);
  addNoise(b, 0.6, 0.02, 0, 0.5);
  addPartial(b, 1800, 0.25, 0.02);
  writeWav('bumper', normalize(b));
}
{
  const b = buffer(0.5);
  let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const f = 180 + 120 * Math.exp(-t / 0.05) + 40 * Math.sin(2 * Math.PI * 22 * t) * Math.exp(-t / 0.2);
    ph += (2 * Math.PI * f) / SR;
    b[i] += Math.sin(ph) * Math.exp(-t / 0.16) * 0.8;
  }
  addPartial(b, 1450, 0.3, 0.08);
  addNoise(b, 0.5, 0.006, 0, 0.8);
  writeWav('spring', normalize(b));
}
{
  const b = buffer(2.2);
  bellTone(b, 880, 1, 0, 1.8);
  writeWav('bell', normalize(b));
}
{
  const b = buffer(0.14);
  addSweep(b, 160, 80, 0.9, 0.035, 0, 0.02);
  addNoise(b, 0.7, 0.008, 0, 0.6);
  addPartial(b, 2600, 0.3, 0.01);
  writeWav('flipper', normalize(b));
}
{
  const b = buffer(0.6);
  addNoise(b, 1, 0.22, 0, 0.9, 0.85, 0.03);
  writeWav('steam', normalize(b, 0.6));
}
{
  const b = buffer(0.35);
  addNoise(b, 0.5, 0.004, 0, 1, 0.8);
  addPartial(b, 1900, 0.6, 0.06, 0.0);
  addPartial(b, 2850, 0.6, 0.06, 0.07);
  addPartial(b, 4100, 0.3, 0.04, 0.07);
  writeWav('split', normalize(b));
}
{
  const b = buffer(0.45);
  addSweep(b, 140, 50, 0.9, 0.12, 0, 0.1);
  addNoise(b, 0.4, 0.15, 0.02, 0.08);
  writeWav('drain', normalize(b, 0.7));
}
{
  const b = buffer(0.3);
  addNoise(b, 0.5, 0.003, 0, 1, 0.9);
  addPartial(b, 2900, 0.5, 0.03);
  for (let k = 1; k < 4; k++) {
    addNoise(b, 0.25 / k, 0.002, k * 0.05, 1, 0.9);
    addPartial(b, 3100 + k * 300, 0.3 / k, 0.015, k * 0.05);
  }
  writeWav('release', normalize(b, 0.7));
}
{
  const b = buffer(0.8);
  [1047, 1319, 1568, 2093].forEach((f, i) => {
    addPartial(b, f, 0.6, 0.25, i * 0.06);
    addPartial(b, f * 2.01, 0.2, 0.12, i * 0.06);
  });
  writeWav('combo', normalize(b, 0.7));
}
{
  const b = buffer(0.03);
  addNoise(b, 1, 0.0015, 0, 1, 0.9);
  addPartial(b, 4200, 0.4, 0.004);
  writeWav('tick', normalize(b, 0.5));
}
{
  const b = buffer(0.1);
  addNoise(b, 1, 0.002, 0, 1, 0.85);
  addPartial(b, 1700, 0.5, 0.008);
  addNoise(b, 0.7, 0.002, 0.035, 1, 0.85);
  addPartial(b, 2300, 0.4, 0.008, 0.035);
  writeWav('switch', normalize(b, 0.7));
}
{
  const b = buffer(2.4);
  [523, 659, 784, 1047].forEach((f, i) => bellTone(b, f, 0.6, i * 0.14, 1.2));
  bellTone(b, 1047, 0.5, 0.75, 1.5);
  writeWav('win', normalize(b));
}
{
  const b = buffer(2.0);
  [784, 622, 523, 392].forEach((f, i) => bellTone(b, f, 0.6, i * 0.22, 1.0));
  writeWav('lose', normalize(b, 0.8));
}
console.log('sounds written to', OUT);
