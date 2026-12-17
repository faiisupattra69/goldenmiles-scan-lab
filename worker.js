import * as ort from './ort.mjs';
import * as E from './engine.js';
import * as P from './parse.js';
onmessage = async ({ data: m }) => {
  try {
    if (m.files) await E.init(ort, m.files);
    postMessage({ id: m.id, r: m.files ? true : await E.scanAny(m.im, m, P) });
  } catch (e) { postMessage({ id: m.id, err: String(e && e.message || e) }); }
};
