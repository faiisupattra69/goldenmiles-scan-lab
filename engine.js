// อ่านตัวหนังสือจากรูปในเครื่อง (PaddleOCR + onnxruntime-web) — ไม่มีการส่งรูปออก
let ort, det; const R = {};
export async function init(o, files) {
  ort = o; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = files.wasm; ort.env.logLevel = 'error';
  const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  det = await ort.InferenceSession.create(files.det, opt);
  for (const k of ['num', 'th']) { // num = หน้าปัด · th = บิล/หน้ารายได้
    const L = files[k + 'Keys'].replace(/\r/g, '').replace(/\n$/, '').split('\n');
    R[k] = { s: await ort.InferenceSession.create(files[k], opt), keys: [...(L[0] === '' ? [] : ['']), ...L, ' '] };
  }
}
// ดึงพื้นที่สี่เหลี่ยมเอียงออกมาเป็นเทนเซอร์ BGR
function sample(im, ox, oy, ux, uy, vx, vy, W, H, mean, std) {
  const { data: D, width: w, height: h } = im, n = W * H, out = new Float32Array(n * 3);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const a = (x + .5) / W, b = (y + .5) / H;
    let sx = ox + a * ux + b * vx - .5, sy = oy + a * uy + b * vy - .5;
    sx = sx < 0 ? 0 : sx > w - 1.001 ? w - 1.001 : sx; sy = sy < 0 ? 0 : sy > h - 1.001 ? h - 1.001 : sy;
    const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, p = (y0 * w + x0) * 4, q = p + w * 4;
    for (let c = 0; c < 3; c++) {
      const k = 2 - c, t = (D[p + k] * (1 - fx) + D[p + 4 + k] * fx) * (1 - fy) + (D[q + k] * (1 - fx) + D[q + 4 + k] * fx) * fy;
      out[c * n + i] = (t / 255 - mean[c]) / std[c];
    }
  }
  return out;
}
const run = async (s, t) => { const r = await s.run({ [s.inputNames[0]]: t }); return r[s.outputNames[0]]; };
function hull(P) {
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (Q) => {
    const r = []; for (const p of Q) { while (r.length > 1 && cr(r[r.length - 2], r[r.length - 1], p) <= 0) r.pop(); r.push(p); } r.pop(); return r; };
  return [...half(P), ...half([...P].reverse())];
}
function boxesOf(pm, W, H) {
  const seen = new Uint8Array(W * H), st = new Int32Array(W * H), res = [];
  for (let s = 0; s < W * H; s++) {
    if (seen[s] || pm[s] <= .3) continue;
    let n = 0, top = 0, sum = 0; st[top++] = s; seen[s] = 1; const rows = new Map();
    while (top) {
      const i = st[--top], x = i % W, y = (i / W) | 0; n++; sum += pm[i];
      const r = rows.get(y); if (!r) rows.set(y, [x, x]); else { if (x < r[0]) r[0] = x; if (x > r[1]) r[1] = x; }
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const j = Y * W + X; if (!seen[j] && pm[j] > .3) { seen[j] = 1; st[top++] = j; }
      }
    }
    if (n < 12 || sum / n < .5) continue;
    const P = []; for (const [y, [a, b]] of rows) P.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]);
    const h = hull(P); let best = null;
    for (let i = 0; i < h.length; i++) {
      const a = h[i], b = h[(i + 1) % h.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue;
      let c = (b[0] - a[0]) / L, d = (b[1] - a[1]) / L;
      if (Math.abs(c) < Math.abs(d)) [c, d] = [d, -c]; if (c < 0) { c = -c; d = -d; } // แกนอ่าน = แกนใกล้แนวนอน ไม่พลิกกลับหัว
      let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const [x, y] of h) { const u = x * c + y * d, v = -x * d + y * c; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
      const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) best = { A, c, d, u0, u1, v0, v1 };
    }
    let { A, c, d, u0, u1, v0, v1 } = best; const bw = u1 - u0, bh = v1 - v0, g = A * 1.6 / (2 * (bw + bh));
    u0 -= g; u1 += g; v0 -= g; v1 += g;
    if (u1 - u0 < 6 || v1 - v0 < 5 || (v1 - v0) > 1.6 * (u1 - u0)) continue;
    res.push({ x: u0 * c - v0 * d, y: u0 * d + v0 * c, c, d, w: u1 - u0, h: v1 - v0 });
  }
  return res;
}
async function recog(im, b, pad = 0, M = 'num') {
  const { s: rec, keys } = R[M];
  const p = b.h * pad, H = 48, w = b.w + 2 * p, h = b.h + 2 * p, ox = b.x - p * b.c + p * b.d, oy = b.y - p * b.d - p * b.c;
  const W = Math.max(48, Math.min(1200, Math.round(w / h * H))), m = [.5, .5, .5];
  const T = new ort.Tensor('float32', sample(im, ox, oy, w * b.c, w * b.d, -h * b.d, h * b.c, W, H, m, m), [1, 3, H, W]);
  const o = await run(rec, T), [, S, C] = o.dims, D = o.data; let t = '', last = 0, sc = 0, n = 0;
  for (let i = 0; i < S; i++) {
    let k = 0, v = -1; for (let j = 0, q = i * C; j < C; j++) if (D[q + j] > v) { v = D[q + j]; k = j; }
    if (k && k !== last) { t += keys[k] ?? ''; sc += v; n++; } last = k;
  }
  return { t, s: n ? sc / n : 0 };
}
// จำผลไว้ต่อรูป: รู้ประเภทรูปแล้วไม่ต้องอ่านซ้ำ
const memo = new WeakMap(), slot = (im) => memo.get(im) || (memo.set(im, { f: {}, t: new Map() }), memo.get(im));
export const find = async (im, side = 960) => slot(im).f[side] ??= await detect(im, side);
async function detect(im, side) {
  const k = side / Math.max(im.width, im.height), W = Math.max(32, Math.round(im.width * k / 32) * 32), H = Math.max(32, Math.round(im.height * k / 32) * 32);
  const T = new ort.Tensor('float32', sample(im, 0, 0, im.width, 0, 0, im.height, W, H, [.485, .456, .406], [.229, .224, .225]), [1, 3, H, W]);
  const pm = (await run(det, T)).data, fx = im.width / W, fy = im.height / H;
  return boxesOf(pm, W, H).map((b) => ({ x: b.x * fx, y: b.y * fy, c: b.c, d: b.d, w: b.w * fx, h: b.h * fy }));
}
const text = async (im, L, M) => { const o = [], T = slot(im).t; for (const b of L) { const r = M === 'th' ? (T.get(b) || (T.set(b, await recog(im, b, 0, M)), T.get(b))) : await recog(im, b, 0, M); if (r.t && r.s > .5) o.push({ ...b, ...r }); } return o; };

// หน้าปัด: want = 'odo' หรือ 'km' (Trip) · ถ้ารูปไม่มีแบบที่เลือก ใช้อีกแบบให้เอง
export async function scanDash(im, want, last, P) {
  const seen = { odo: [], km: [] }, pick = { odo: (T) => P.pickOdo(T, last), km: (T) => P.pickTrip(T) };
  const sure = async (r) => { if (r.why) return false; const z = await recog(im, r.box, .12); return z.t.replace(/\D/g, '').includes(String(r.value).replace('.', '')); };
  const end = (kind, r, o) => {
    const x = { kind, ...r }; if (kind === 'km' && last && o && o.value > last && Math.abs(o.value - last - r.value) > Math.max(5, r.value * .1)) { x.why ||= 'trip'; x.byOdo = o.value - last; x.alt = [o.value - last]; } return x; };
  for (const side of [960, 1600, 1280]) {
    const T = await text(im, (await find(im, side)).filter((b) => b.w / b.h < 12)), got = { odo: pick.odo(T), km: pick.km(T) };
    for (const k of ['odo', 'km']) if (got[k]) seen[k].push(got[k]);
    const r = got[want]; if (!r) { if (side === 1600 && seen[want === 'odo' ? 'km' : 'odo'].some((x) => !x.why || x.label)) break; continue; }
    if (await sure(r) || seen[want].filter((x) => x.value === r.value).length > 1) return end(want, r, got.odo);
  }
  const other = want === 'odo' ? 'km' : 'odo', k = seen[want].length ? want : other, best = seen[k][0]; if (!best) return null;
  const twice = seen[k].filter((x) => x.value === best.value).length > 1 || await sure(best);
  return end(k, { ...best, why: best.why || (twice ? '' : 'blur'), alt: [...new Set([...seen[k].map((x) => x.value), ...best.alt])].filter((v) => v !== best.value).slice(0, 2) }, seen.odo[0]);
}
// โหมดบิล: อ่านช่องสั้น (ยอดเงิน/คำว่า Total) ก่อน แล้วค่อยหาวันที่ ไม่อ่านบรรทัดยาวอย่างชื่อ/ที่อยู่ถ้าไม่จำเป็น
export async function scanBill(im, today, pickBill) {
  const B = await find(im, 960), rt = (b) => b.w / b.h, short = B.filter((b) => rt(b) < 7.5), rest = B.filter((b) => rt(b) >= 7.5).sort((a, b) => rt(a) - rt(b));
  const T = await text(im, short, 'th'); let r = pickBill(T, today);
  for (const b of rest) { if (r && !r.why && r.date) break; if (r && !r.why && rt(b) > 22) break; T.push(...await text(im, [b], 'th')); r = pickBill(T, today); }
  return r;
}
// หน้ารายได้จากแอปคนขับ (ภาพแคป)
export async function scanIncome(im, today, known, P) {
  const side = im.height > im.width * 1.6 ? 1408 : 1120, T = await text(im, await find(im, side), 'th');
  return P.pickIncome(T, im, today, known);
}
export const all = async (im, M, side = 960) => text(im, await find(im, side), M);
// รูปอะไรก็ได้: ดูเองว่าเป็นหน้ารายได้ / หน้าปัด / บิล แล้วค่อยอ่านด้วยตัวอ่านของประเภทนั้น (hint = ช่องที่ผู้ใช้กดมา ใช้ตัดสินเฉพาะตอนก้ำกึ่ง)
export async function kindOf(im, hint, known, P) {
  const phone = im.height > im.width * 1.6, B = [...await find(im, phone ? 1408 : 960)].sort((a, b) => (a.w / a.h >= 7.5) - (b.w / b.h >= 7.5)); let T = [], S;
  for (let i = 0; i < B.length || !i; i += 8) { T.push(...await text(im, B.slice(i, i + 8), 'th')); S = P.scoreKind(T, im, known); const v = Object.values(S).sort((a, b) => b - a); if (v[0] >= 6 && v[0] - v[1] >= 4) break; }
  const L = Object.entries(S).sort((a, b) => b[1] - a[1]); if (L[0][1] >= 2) return { kind: L[0][1] - L[1][1] < 2 && S[hint] === Math.max(S[hint], L[1][1]) ? hint : L[0][0], S };
  return { kind: '', S, like: phone && B.length > 10 ? 'income' : 'dist' }; // รูปถ่ายแนวตั้งก็ทรงเดียวกับภาพแคป จึงดูจำนวนข้อความด้วย
}
export async function scanAny(im, o, P) {
  const run = { income: () => scanIncome(im, o.today, o.known, P), dist: () => scanDash(im, o.want, o.last, P), bill: () => scanBill(im, o.today, P.pickBill) };
  const { kind, S, like } = await kindOf(im, o.hint, o.known, P), ok = (r) => r && !r.none; let k = kind, r;
  if (k) r = await run[k](); else for (k of [...new Set([like, 'dist', o.hint])]) { r = await run[k](); if (ok(r)) break; }
  return ok(r) ? { ...r, as: k, S } : { none: true, as: kind, S };
}
