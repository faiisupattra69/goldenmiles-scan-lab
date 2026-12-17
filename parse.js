// เลือกตัวเลขที่ต้องใช้จากข้อความที่อ่านได้ — ข้อความอื่นทั้งหมดถูกทิ้ง
const mid = (b) => ({ x: b.x + (b.w * b.c - b.h * b.d) / 2, y: b.y + (b.w * b.d + b.h * b.c) / 2 });
// ระยะของ b เทียบบรรทัดของ a: along = ไปทางขวา, off = ห่างแนวตั้ง
const rel = (a, b) => { const p = mid(a), q = mid(b), dx = q.x - p.x, dy = q.y - p.y; return { along: dx * a.c + dy * a.d, off: -dx * a.d + dy * a.c }; };

export function pickOdo(boxes, last = 0) {
  const odoL = boxes.filter((b) => /^[o0]d[o0]\W?$/i.test(b.t.trim())), kmL = boxes.filter((b) => /^k?m$/i.test(b.t.trim())), C = new Map();
  for (const b of boxes) {
    const s = b.t.replace(/\s/g, ''); if (/[:/%°@#]/.test(s.slice(1))) continue;
    const m = s.match(/^([o0]d[o0]\W?)?[^\d]?(\d[\d,.\-]*\d|\d)(\D{0,3})$/i); if (!m) continue;
    let raw = m[2], dec = false; const unit = /k|m/i.test(m[3]);
    if (m[3] && !unit && m[3].length > 1) continue;
    if (/^\d+[.,\-]\d$/.test(raw)) { raw = raw.slice(0, -2); dec = true; }
    if (/\.\d\d$/.test(raw)) continue; // วิทยุ / อัตราสิ้นเปลือง
    raw = raw.replace(/\D/g, ''); if (raw.length > 7) continue;
    const near = odoL.some((o) => { const r = rel(o, b); return (Math.abs(r.off) < b.h && r.along > 0 && r.along < b.h * 14) || (r.off > 0 && r.off < b.h * 2.2 && Math.abs(r.along) < b.w); });
    const km = unit || kmL.some((k) => { const r = rel(b, k); return r.along > 0 && r.along < b.w / 2 + b.h * 2.5 && Math.abs(r.off) < b.h * 1.3; });
    const opts = [[Number(raw), 0]];
    if (!dec && raw.length >= 5) opts.push([Math.floor(Number(raw) / 10), 1]); // มอเตอร์ไซค์บางรุ่นมีหลักทศนิยม จุดอาจอ่านไม่ติด
    for (const [v, tenth] of opts) {
      const fit = last > 0 && v >= last && v - last <= 800, label = !!m[1] || near;
      if (tenth && !fit) continue;
      if (v < 1000 && !(label || fit)) continue;
      if (v < 100 || v > 999999) continue;
      const sc = (label ? 3 : 0) + (km ? 2 : 0) + (raw.length >= 5 ? 1 : 0) + (fit ? 4 : 0) - (tenth ? 1 : 0) + b.s;
      if (!C.has(v) || C.get(v).sc < sc) C.set(v, { v, sc, label, km, fit, s: b.s, box: b });
    }
  }
  const L = [...C.values()].sort((a, b) => b.sc - a.sc), a = L[0]; if (!a) return null;
  if (!a.fit && !a.label && !a.km && a.sc < 1.9) return null;
  let why = '';
  if (last > 0 && a.v < last) why = 'less'; else if (last > 0 && a.v - last > 800) why = 'far'; else if (!last) why = 'first'; else if (a.s < .8) why = 'blur';
  return { value: a.v, why, box: a.box, alt: L.slice(1, 3).map((x) => x.v) };
}

const MONEY = /^(?:THB|฿|B)?\s*((?:\d{1,3}(?:[.,]\d{3})+|\d+))[.,](\d{2})\D{0,2}$/i;
export function pickBill(boxes, today) {
  const M = [], N = [], lab = []; let date = null;
  for (const b of boxes) {
    const t = b.t.trim(), dm = t.match(/(?<![\d/])(\d{1,2})[/\-](\d{1,2})[/\-](\d{4}|\d{2})/);
    if (dm) {
      let y = +dm[3]; y = y > 2400 ? y - 543 : y > 100 ? y : y >= 60 ? 1957 + y : 2000 + y;
      const d = `${y}-${dm[2].padStart(2, 0)}-${dm[1].padStart(2, 0)}`; if (!date && +dm[2] >= 1 && +dm[2] <= 12 && +dm[1] >= 1 && +dm[1] <= 31 && y > 2000 && (!today || d <= today)) date = d; continue;
    }
    const g = t.match(MONEY) || t.match(/THB\s*()?((?:\d{1,3}(?:[.,]\d{3})+|\d+))[.,](\d{2})$/i);
    if (g && !/^@/.test(t)) { const [a, c] = g.length > 3 ? [g[2], g[3]] : [g[1], g[2]]; M.push({ v: +(a.replace(/\D/g, '') + '.' + c), b, y: mid(b).y }); }
    for (const x of t.matchAll(/(?<![\d.,])(\d{1,3}\.\d{2,3})(?!\d)/g)) N.push(+x[1]);
    if (/NET|สุทธิ|ยอดชำระ/i.test(t) && !/internet/i.test(t)) lab.push([b, 4]); else if (/TOTAL|รวมเงิน|รวมทั้งสิ้น/i.test(t)) lab.push([b, 2]);
  }
  const pay = M.filter((m) => m.v >= 20 && m.v <= 20000).sort((a, b) => a.y - b.y); if (!pay.length) return null;
  const has = (v) => M.some((m) => Math.abs(m.v - v) < .011), S = new Map(), add = (v, n) => S.set(v, (S.get(v) || 0) + n), vat = (g, d) => Math.abs(d / g - 7 / 107) < .0012;
  for (const m of pay) { add(m.v, m.v === pay.find((p) => p.v === m.v).v && pay.filter((p) => p.v === m.v)[0] !== m ? 1 : 0); }
  for (const [l, n] of lab) { const h = pay.filter((m) => { const r = rel(l, m.b); return r.along > 0 && Math.abs(r.off) < Math.max(l.h, m.b.h) * .65; }); if (h[0]) add(h[0].v, n); }
  let gross = 0; // ลิตร × ราคา/ลิตร
  for (const { v } of pay) for (let i = 0; i < N.length && !gross; i++) for (let j = i + 1; j < N.length; j++) {
    const a = N[i], b = N[j], p = [a, b].find((x) => x >= 8 && x <= 60); if (p && Math.min(a, b) >= .5 && Math.abs(a * b / v - 1) < .002 && a !== v && b !== v) { gross = v; break; }
  }
  const eq = (a, up) => { for (const c of pay) { const d = +(a - c.v).toFixed(2); if (c.v < a && c.v >= a * .5 && d > 0 && has(d) && !vat(a, d) && (!up || c.y > up)) return c.v; } return 0; };
  if (gross) { const y = pay.find((p) => p.v === gross).y, net = eq(gross, y); if (net) { add(net, 5); } else add(gross, 5); }
  else { const t = pay[0], net = eq(t.v, t.y); if (net) add(net, 3); }
  const L = [...S].sort((a, b) => b[1] - a[1] || b[0] - a[0]), [v, n] = L[0], box = pay.filter((p) => p.v === v).pop().b;
  return { value: v, why: n >= 3 && n > (L[1]?.[1] ?? 0) ? '' : 'unsure', date, box, gross: gross && gross !== v ? gross : 0, alt: L.slice(1, 3).map((x) => x[0]) };
}

// ---------- Trip A / Trip B ----------
export function pickTrip(boxes) {
  const L = []; const lab = boxes.filter((b) => /tr[i1l]p|from start|since/i.test(b.t));
  const name = (t) => (t.match(/tr[i1l]p\W*([ab])/i)?.[1] || '').toUpperCase(), kmL = boxes.filter((b) => /^k?m$/i.test(b.t.trim()));
  for (const b of boxes) {
    const s = b.t.replace(/\s/g, ''); if (/km\/|kwh|[:%°@#]/i.test(s)) continue;
    const m = s.match(/^(tr[i1l]p)?\W?([ab])?\W?(\d{1,4})(?:[.,](\d))?\W?(k?m)?\W?$/i); if (!m) continue;
    const own = !!m[1], near = own ? b : lab.find((l) => { const r = rel(l, b); return (r.along > 0 && Math.abs(r.off) < b.h * .8 && r.along < l.w / 2 + b.w / 2 + b.h * 6) || (r.off > 0 && r.off < b.h * 4 && Math.abs(r.along) < Math.max(l.w, b.w)); });
    const km = !!m[5] || kmL.some((k) => { const r = rel(b, k); return (r.along > 0 && r.along < b.w / 2 + b.h * 2.5 && Math.abs(r.off) < b.h) || (r.off > 0 && r.off < b.h * 1.8 && Math.abs(r.along) < b.w); });
    if (!near && !(m[2] && m[4] && km)) continue; if (!m[4] && !km) continue;
    const v = Number(m[3] + (m[4] ? '.' + m[4] : '')), trip = (m[2] || name(near?.t || '') || '').toUpperCase();
    if (!near || v > 3000) continue;
    L.push({ value: v, trip, label: true, why: !m[4] && v >= 100 ? 'dot' : v > 800 ? 'farkm' : /from|since/i.test(near.t) ? 'start' : b.s < .75 ? 'blur' : '', sc: (km ? 2 : 0) + (m[4] ? 2 : 0) + (trip ? 1 : 0) + b.s - Math.abs(rel(near, b).off) / b.h * .1, box: b, alt: !m[4] && v >= 100 ? [v / 10] : [] });
  }
  L.sort((a, b) => b.sc - a.sc); const a = L[0]; if (!a) return null;
  const rest = L.slice(1).filter((x) => x.value !== a.value && x.trip && a.trip && x.trip !== a.trip); if (rest.length && !a.why) { a.why = 'two'; a.alt = rest.map((x) => x.value).slice(0, 2); }
  return a;
}

// ---------- หน้ารายได้ของแอปคนขับ ----------
export const APPS = { grab: 'Grab', bolt: 'Bolt', lineman: 'LINE MAN', indrive: 'inDrive', maxim: 'Maxim', lalamove: 'Lalamove', tada: 'TADA', shopee: 'ShopeeFood', robinhood: 'Robinhood' };
const NAMES = { grab: /grab|แกร็บ/i, bolt: /\bbolt|โบลท์/i, lineman: /line\s?man|ไลน์แมน|lmwn/i, indrive: /in\s?drive/i, maxim: /maxim/i, lalamove: /lalamove|ลาล่ามูฟ/i, tada: /\btada\b/i, shopee: /shopee/i, robinhood: /robinhood|โรบินฮู้ด/i };
const PHRASE = { // ประโยคที่เห็นบนหน้ารายได้จริงของแต่ละแอป
  grab: ['Your net earnings', 'Transport Net Earning', 'Bookings completed', 'View Breakdown', "Today's Earnings", 'JOB COMPLETED', 'JOBS COMPLETED', 'Incentives', 'กระเป๋าเครดิต', 'กระเป๋าเงินสด', 'อินเซนทีฟ'],
  bolt: ['แสดงออนไลน์', 'คอมมิชชันพิเศษ', 'เพิ่มรายได้', 'เป้าหมายรายได้', 'การเดินทางล่าสุด', 'ไม่สามารถรับการเดินทางที่เป็นเงินสด', 'ตั้งเป้าหมายรายสัปดาห์'],
  lineman: ['ค่าจัดส่งและบริการ', 'เงินพิเศษ', 'คำสั่งซื้อที่ทำสำเร็จ', 'งานที่ทำสำเร็จ', 'นับจากคำสั่งซื้อที่สำเร็จ', 'เงินสมทบการันตี', 'จากวันก่อน', 'ค่าส่งและเงินโบนัสพิเศษ', 'สรุปรายได้', 'วอลเล็ต'] };
const bone = (t) => t.toLowerCase().replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '').replace(/[^\u0E00-\u0E7Fa-z]/g, '');
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
// ลายนิ้วมือหน้าจอ: คำหัวข้อ (แปลงเป็นเลข อ่านย้อนไม่ได้) + สีเด่น — ไว้จำแอปจากที่ผู้ใช้แก้
export function printOf(boxes, im) {
  const w = [...new Set(boxes.filter((b) => b.s > .85 && !/\d/.test(b.t)).map((b) => b.t.replace(/[^\u0E00-\u0E7Fa-z]/gi, '').toLowerCase()).filter((t) => t.length > 3 && t.length < 24))].slice(0, 40).map(hash), H = new Array(12).fill(0);
  for (let i = 0; i < im.data.length; i += 4 * 97) { const r = im.data[i], g = im.data[i + 1], b = im.data[i + 2], M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; if (M < 70 || d < M * .45) continue; const h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; H[Math.floor(h * 2) % 12]++; }
  const n = H.reduce((a, x) => a + x, 0); return { w, hue: n > im.data.length / 4 / 97 * .004 ? H.indexOf(Math.max(...H)) : -1 };
}
const like = (a, b) => { const s = new Set(b.w), k = a.w.filter((x) => s.has(x)).length, j = k / (a.w.length + b.w.length - k || 1); return k >= 2 ? j + (a.hue === b.hue && a.hue >= 0 ? .15 : 0) : 0; };
export function whichApp(boxes, im, known = []) {
  const all = boxes.map((b) => b.t).join('\n'), bn = boxes.map((b) => bone(b.t)).join('|'), print = printOf(boxes, im), S = Object.keys(NAMES).map((k) => [k, (NAMES[k].test(all) ? 3 : 0) + (PHRASE[k] || []).filter((p) => bn.includes(bone(p))).length]).sort((a, b) => b[1] - a[1]);
  const mem = known.map((k) => [k.app, like(print, k.print)]).sort((a, b) => b[1] - a[1])[0];
  if (mem && mem[1] >= .6) return { app: mem[0], sure: true, print, learned: true }; // สิ่งที่ผู้ใช้เคยแก้ มาก่อนกติกาของเรา
  if (S[0][1] >= 2 && S[0][1] - S[1][1] >= 2) return { app: S[0][0], sure: true, print };
  if (mem && mem[1] >= .45) return { app: mem[0], sure: true, print, learned: true };
  if (S[0][1] && S[0][1] > S[1][1]) return { app: S[0][0], sure: false, print };
  return { app: '', sure: false, print };
}
const MON = ['มค|มกรา|jan', 'กพ|กุมภา|feb', 'มีค|มีนา|mar', 'เมย|เมษา|apr', 'พค|พฤษภา|may', 'มิย|มิถุนา|jun', 'กค|กรกฎา|jul', 'สค|สิงหา|aug', 'กย|กันยา|sep', 'ตค|ตุลา|oct', 'พย|พฤศจิกา|nov', 'ธค|ธันวา|dec'].map((x) => new RegExp('^(?:' + x + ')', 'i'));
const iso = (y, m, d) => `${y}-${String(m).padStart(2, 0)}-${String(d).padStart(2, 0)}`;
export function dayOf(text, today) { // วันเดียว / ช่วงหลายวัน / ไม่รู้
  const t = text.replace(/(?<=[\u0E00-\u0E7F])\.(?=[\u0E00-\u0E7F])/g, ''), D = [], now = new Date(today + 'T00:00'), Y = now.getFullYear();
  if (/\d{1,2}\s*[-–—]\s*\d{1,2}\s*[\u0E01-\u0E2Ea-z]/i.test(t) && [...t.matchAll(/\d{1,2}\s*[-–—]\s*\d{1,2}\s*([\u0E00-\u0E7Fa-z]+)/gi)].some((m) => MON.some((r) => r.test(m[1])))) return { range: true };
  for (const m of t.matchAll(/(?<![\d:.,])(\d{1,2})\s*([\u0E00-\u0E7Fa-z]{2,12})\.?\s*(\d{4}|\d{2}(?![\d:.]))?/gi)) {
    const k = MON.findIndex((r) => r.test(m[2])); if (k < 0 || +m[1] < 1 || +m[1] > 31) continue; let y = m[3] ? +m[3] : Y; if (y > 2400) y -= 543; else if (y < 100) y = y >= 60 ? y + 1957 : y + 2000;
    let d = iso(y, k + 1, +m[1]); if (!m[3] && d > today) d = iso(y - 1, k + 1, +m[1]); D.push([d, m.index, m.index + m[0].length]);
  }
  for (let i = 1; i < D.length; i++) if (/^[^\n\d]{0,6}[-–—ถ]/.test(t.slice(D[i - 1][2], D[i][1])) && D[i][1] - D[i - 1][2] < 8) return { range: true };
  if (/สัปดาห์(ที่|นี้)|this week|week\s?\d|เดือนนี้/i.test(t)) return { range: true };
  const u = [...new Set(D.map((x) => x[0]))]; if (u.length === 1) return { date: u[0] };
  if (/เมื่อวาน|yesterday/i.test(t) && !/วันนี้|today/i.test(t)) { now.setDate(now.getDate() - 1); return { date: iso(now.getFullYear(), now.getMonth() + 1, now.getDate()) }; }
  if (/วันนี้|today/i.test(t)) return { date: today }; return u.length ? { date: u[0], maybe: true } : {};
}
// สัดส่วนพิกเซลสีสดในกรอบ — แท็บ/วันที่ที่ถูกเลือกมักเป็นสีของแอป ตัวอื่นเป็นเทา/ขาว
function tint(im, b, pad = 0) {
  const x0 = Math.max(0, b.x - pad | 0), x1 = Math.min(im.width - 1, b.x + b.w + pad | 0), y0 = Math.max(0, b.y - pad | 0), y1 = Math.min(im.height - 1, b.y + b.h + pad | 0); let n = 0, k = 0;
  for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) { const i = (y * im.width + x) * 4, r = im.data[i], g = im.data[i + 1], c = im.data[i + 2], M = Math.max(r, g, c), m = Math.min(r, g, c); n++; if (M > 70 && M - m > M * .4) k++; }
  return n ? k / n : 0;
}
const lit = (im, L, pad) => { if (L.length < 2) return null; const T = L.map((b) => [b, tint(im, b, pad)]).sort((a, b) => b[1] - a[1]); return T[0][1] > .05 && T[0][1] > T[1][1] * 2.2 ? T[0][0] : null; };
const DAYTAB = /^(daily|รายวัน|วัน|day)$/i, LONGTAB = /^(weekly|monthly|รายสัปดาห์|สัปดาห์|รายเดือน|เดือน|week|month)$/i;
export function whenOf(boxes, im, today) {
  const tabs = boxes.filter((b) => DAYTAB.test(b.t.trim()) || LONGTAB.test(b.t.trim())), row = tabs.filter((b) => tabs.some((c) => c !== b && Math.abs(c.y - b.y) < b.h)), on = lit(im, row, 2), rowText = new Set(row);
  if (on && LONGTAB.test(on.t.trim())) return { range: true };
  // แถบวันที่: เลข 1–31 เรียงแนวเดียวกันตั้งแต่ 4 ตัว
  const nums = boxes.filter((b) => /^\d{1,2}$/.test(b.t.trim()) && +b.t >= 1 && +b.t <= 31), line = nums.map((b) => nums.filter((c) => Math.abs(c.y + c.h / 2 - b.y - b.h / 2) < b.h * .7)).sort((a, b) => b.length - a.length)[0] || [];
  if (line.length >= 4) {
    const mon = (b) => b.t && boxes.filter((m) => !/\d/.test(m.t) && Math.abs(m.x + m.w / 2 - b.x - b.w / 2) < b.h * 1.2 && m.y > b.y && m.y - b.y < b.h * 2.4).map((m) => MON.findIndex((r) => r.test(m.t.replace(/[.\s]/g, '')))).find((k) => k >= 0);
    const head = boxes.map((m) => MON.findIndex((r) => r.test(m.t.replace(/[.\s]/g, '')))).filter((k) => k >= 0), hit = lit(im, line.map((b) => { const m = boxes.find((c) => !/\d/.test(c.t) && Math.abs(c.x + c.w / 2 - b.x - b.w / 2) < b.h * 1.2 && c.y > b.y && c.y - b.y < b.h * 2.4); return Object.assign(Object.create(b), { src: b, ...(m ? { h: m.y + m.h - b.y } : {}) }); }), 6);
    if (hit) { const b = hit.src, k = mon(b) ?? (new Set(head).size === 1 ? head[0] : undefined); if (k != null) { const Y = +today.slice(0, 4); let d = iso(Y, k + 1, +b.t); if (d > today) d = iso(Y - 1, k + 1, +b.t); return { date: d }; } }
    // เลขวันตัวเล็กบางทีอ่านไม่ติด → ดูจากชื่อเดือนที่เป็นสี แล้วนับจากช่องข้าง ๆ
    const mons = boxes.filter((m) => !/\d/.test(m.t) && MON.some((r) => r.test(m.t.replace(/[.\s]/g, ''))) && m.y > line[0].y && m.y - line[0].y < line[0].h * 2.4), lm = mons.length >= 4 ? lit(im, mons, 4) : null;
    if (lm) { const cx = (b) => b.x + b.w / 2, at = line.find((b) => Math.abs(cx(b) - cx(lm)) < b.h * 1.2), col = [...mons].sort((a, b) => a.x - b.x), i = col.indexOf(lm), q = line.find((b) => i && Math.abs(cx(b) - cx(col[i - 1])) < b.h * 1.2), k = mon(q || {}) ;
      const mk = MON.findIndex((r) => r.test(lm.t.replace(/[.\s]/g, ''))), Y = +today.slice(0, 4), fix = (y, m, n) => { const t = new Date(y, m, n); return iso(t.getFullYear(), t.getMonth() + 1, t.getDate()); };
      let d = at ? fix(Y, mk, +at.t) : q && k != null ? fix(Y, k, +q.t + 1) : ''; if (d && +d.slice(5, 7) === mk + 1) { if (d > today) d = (Y - 1) + d.slice(4); return { date: d }; } }
    return { date: '', strip: true };
  }
  return dayOf(boxes.filter((b) => !rowText.has(b)).map((b) => b.t).join('\n'), today);
}
// หน้ารายสัปดาห์ที่มีรายการแยกวัน → คืนยอดของแต่ละวัน
export function splitDays(boxes, today) {
  const O = [], am = boxes.map((b) => [b, b.t.trim().match(/^(?:฿|\$|B)?\s*(\d{1,3}(?:,\d{3})+|\d{1,5})(?:\.(\d{2}))?$/)]).filter((x) => x[1]);
  for (const b of boxes) { if (!/[a-z\u0E00-\u0E7F]/i.test(b.t) || (b.t.match(/\d{1,2}\s*[\u0E01-\u0E2Ea-z]{2,}/gi) || []).length > 1) continue; const d = dayOf(b.t, today); if (!d.date || d.range || !/\d/.test(b.t)) continue;
    const a = am.filter(([c]) => c.x > b.x + b.w * .5 && c.y > b.y - b.h * .5 && c.y - b.y < b.h * 3.2).sort((p, q) => p[0].y - q[0].y)[0]; if (a) O.push({ date: d.date, v: +(a[1][1].replace(/,/g, '') + (a[1][2] ? '.' + a[1][2] : '')), y: b.y }); }
  return O.filter((x, i) => O.findIndex((y) => y.date === x.date) === i);
}
export function pickIncome(boxes, im, today, known) {
  const top = im.height * .045, C = [];
  for (const b of boxes) {
    const t = b.t.trim(), cut = t.match(/^(.*?(?:สุทธิ|รายได้รวม|รายได้วันนี้|รายได้|รวม))\s*[:：]?\s*((?:฿|THB|B)?\s*\d.*)$/), s = (cut ? cut[2] : t).replace(/\s/g, '');
    const m = s.match(/^(฿|THB|\$|B)?(\d{1,3}(?:[.,]\d{3})+|\d{1,6})(?:[.,](\d{2}))?(฿|บาท|THB|B|บ\.?)?$/i); if (!m || (b.y < top && im.height > im.width * 1.6)) continue;
    const v = +(m[2].replace(/\D/g, '') + (m[3] ? '.' + m[3] : '')), cur = !!(m[1] || m[4]); if (v < 10 || v > 99999) continue;
    C.push({ v, b, cur, cents: !!m[3], own: cut ? cut[1] : '' });
  }
  const who = whichApp(boxes, im, known); if (!C.length) return { none: true, ...who };
  const HM = Math.max(...C.map((c) => c.b.h)), good = [[/สุทธิ|net\s?(earn|income)|^net$/i, 5], [/รายได้รวม|รวมรายได้|รายได้วันนี้|รายได้ทั้งหมด|total earn|today/i, 4], [/^วันน?ี้?$/, 4], [/รายได้|earning|income/i, 3], [/ยอดรวม|รวมทั้งหมด|total/i, 2]], bad = /ล่าสุด|จากวันก่อน|จากเดือน|คงเหลือ|กระเป๋า|เครดิต|ถอน|เป้า|โบนัส|ค่าคอม|เงินสด|ทิป|ค่าธรรมเนียม|ภาษี|balance|bonus|cash|tip/i;
  for (const c of C) {
    let g = 0, n = 0; const test = (t, f) => { if (bad.test(t)) n = Math.max(n, 4 * f); else for (const [r, p] of good) if (r.test(t)) { g = Math.max(g, p * f); break; } };
    if (c.own) test(c.own, 1.2);
    { // ป้ายต้องห้ามที่อยู่ไกลขึ้นไปในการ์ดเดียวกัน (เช่น ยอดคงเหลือ ที่มีไอคอนคั่น)
      const col = boxes.filter((l) => l !== c.b && l.y < c.b.y && l.x < c.b.x + c.b.w && l.x + l.w > c.b.x && c.b.y - l.y < c.b.h * 5).sort((p, q) => q.y - p.y)[0]; if (col && bad.test(col.t)) n = 4; }
    for (const l of boxes) { if (l === c.b || /^[\d฿.,\s]+$/.test(l.t)) continue; const r = rel(l, c.b), side = Math.abs(r.off) < Math.max(l.h, c.b.h) * .6 && r.along > 0, up = r.off > 0 && r.off < (l.h + c.b.h) * 1.25 && Math.abs(r.along) < (l.w + c.b.w) / 2 + c.b.h, dn = r.off < 0 && -r.off < (l.h + c.b.h) * 1 && Math.abs(r.along) < (l.w + c.b.w) / 2; if (side) test(l.t, 1); else if (up) test(l.t, 1); else if (dn) test(l.t, /^วัน|today/i.test(l.t.trim()) ? 1 : .7); }
    c.sc = g - n + 5 * (c.b.h / HM) ** 2 + (c.cur ? 1.5 : 0) + (c.cents ? .5 : 0) - (!c.cur && !c.cents && c.v < 100 ? 2 : 0) - c.b.y / im.height; c.g = g; c.n = n;
  }
  C.sort((a, b) => b.sc - a.sc); const a = C[0], b = C.find((x) => x.v !== a.v), day = whenOf(boxes, im, today), days = day.range ? splitDays(boxes, today) : [];
  let why = ''; if (day.range) why = 'range'; else if (!a.g || a.b.s < .8 || (b && a.sc - b.sc < 1)) why = 'unsure'; else if (day.strip || day.maybe) why = 'day';
  return { value: a.v, why, date: day.date || '', range: !!day.range, days, box: a.b, alt: [...new Set(C.filter((x) => x.sc > 2 && x.n < 3).map((x) => x.v))].filter((v) => v !== a.v).slice(0, 2), ...who };
}

// ---------- รูปนี้คืออะไร ----------
const CLUE = {
  income: [[/earnings?\b/i, 3], [/รายได้(สุทธิ|วันนี้|รวม|ทั้งหมด)/, 3], [/^สรุปรายได้|^รายได้$|เป้าหมายรายได้/, 2], [/bookings? completed|jobs? completed|\d+ (jobs?|trips?|rides?)$/i, 2], [/การเดินทางล่าสุด|คำสั่งซื้อที่|งานที่ทำ/, 2], [/รายสัปดาห์|รายวัน|รายเดือน|^weekly$|^daily$/i, 1], [/ยอดคงเหลือ|wallet|วอลเล็ต|ค่าคอม/i, 1], [/^(฿|\$|B)\d/, 1]],
  bill: [[/ใบเสร็จ|ใบก[ำา]กับ|receipt|tax inv/i, 4], [/ผู้?เสียภาษี|\bvat\b|tax id/i, 2], [/gasohol|โซฮอล|ดีเซล|diesel|เบนซิน|benzin|\bhsd\b|\be20\b|\be85\b|ngv|lpg/i, 4], [/\d\.\d{2,3}\s?L\b|ลิตร|\blit(er|re)s?\b|\bltrs?\b/i, 3], [/ปตท|\bptt\b|bangchak|บางจาก|\bshell\b|caltex|คาลเท็กซ์|\besso\b|susco|\bpt\s?max/i, 3], [/\b(tid|mid|trace|batch|pos|ref no|sale|appr)\b/i, 2], [/^g?\s?total|net baht|เงินสด$|เงินทอน|ส่วนลด|ราคา\/|thank you/i, 2], [/แต้ม|คะแนน/, 1]],
  dist: [[/\bkm\/h|\bkmh\b|\bmph\b/i, 4], [/^\W?[o0]d[o0]\b/i, 4], [/^\W?tr[i1l]p\W*[ab]?(\W*[\d.]+(km)?)?$/i, 4], [/from start|kwh|l\/100|km\/l/i, 3], [/r\/min|rpm|x\s?1000/i, 3], [/^(ready|eco|pwr|chg|sport|normal)$/i, 1], [/\d\s?k?m$|^km$/i, 1], [/\d\s?°?c$/i, 1]] };
export function scoreKind(boxes, im, known = []) {
  const S = {}; for (const k in CLUE) S[k] = CLUE[k].reduce((a, [r, n]) => a + (boxes.some((b) => r.test(b.t.trim())) ? n : 0), 0);
  const w = whichApp(boxes, im, known), bn = boxes.map((b) => bone(b.t)).join('|'); S.income += w.learned ? 6 : Math.min(6, 2 * Math.max(...Object.values(PHRASE).map((L) => L.filter((p) => bn.includes(bone(p))).length)));
  const dial = new Set(boxes.map((b) => b.t.trim()).filter((t) => /^\d{2,3}$/.test(t) && +t % 20 === 0 && +t <= 260)).size; if (dial >= 4) S.dist += 3; // เลขรอบเข็มความเร็ว
  return S;
}

