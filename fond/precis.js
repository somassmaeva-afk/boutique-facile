/* Cauriva Réunion : le second avis du décor, dans son propre fil. Reçoit une image 256 × 256, rend la personne (256 × 144, 0 à 255).
   Modèle : selfie_multiclass_256x256 (peau, cheveux, habits, objets portés), © Google, licence Apache 2.0, réduit à 16 bits. Moteur : vision.js et vision_wasm_internal (MediaPipe Tasks Vision 1.5.0, © Google, licence Apache 2.0).
   Rien ne sort de l'appareil. */
(() => {
self.exports = {}; self.module = { exports: self.exports };
importScripts('/fond/vision.js?v=1');
const MP = self.module.exports, BASE = '/fond/', W = 256, H = 144;
let seg = null, t = 0;
const toile = new OffscreenCanvas(W, W), g = toile.getContext('2d', { willReadFrequently: true });

/* la lumière est étalée par zone (8 × 4 carreaux, égalisation limitée) : une casquette sombre sous un plafond sombre se voit alors */
const X = 8, Y = 4, cw = W / X, L = new Uint8Array(W * W), C = new Float32Array(X * Y * 256), K = new Float32Array(256);
function etale(I, R) {
  const ch = R / Y, lim = 3 * cw * ch / 256;
  const T = I.data; let i, x, y;
  for (i = 0; i < W * R; i++) L[i] = T[i * 4] * .3 + T[i * 4 + 1] * .59 + T[i * 4 + 2] * .11;
  for (let c = 0; c < X * Y; c++) {
    const x0 = c % X * cw, y0 = (c / X | 0) * ch; K.fill(0);
    for (y = y0; y < y0 + ch; y++) for (x = x0; x < x0 + cw; x++) K[L[y * W + x]]++;
    let q = 0; for (i = 0; i < 256; i++) if (K[i] > lim) { q += K[i] - lim; K[i] = lim }
    q /= 256; let S = 0; for (i = 0; i < 256; i++) { S += K[i] + q; C[c * 256 + i] = S / (cw * ch) * 255 }
  }
  for (y = 0; y < R; y++) {
    const b = Math.max(0, Math.min(Y - 1, (y + .5) / ch - .5)), j = b | 0, j1 = j < Y - 1 ? j + 1 : j, v = b - j;
    for (x = 0; x < W; x++) {
      const a = Math.max(0, Math.min(X - 1, (x + .5) / cw - .5)), k = a | 0, k1 = k < X - 1 ? k + 1 : k, u = a - k, n = y * W + x, l = L[n],
        d = (C[(j * X + k) * 256 + l] * (1 - u) + C[(j * X + k1) * 256 + l] * u) * (1 - v) + (C[(j1 * X + k) * 256 + l] * (1 - u) + C[(j1 * X + k1) * 256 + l] * u) * v - l;
      T[n * 4] += d; T[n * 4 + 1] += d; T[n * 4 + 2] += d;
    }
  }
}

/* le modèle attend une image carrée. Une image 4:3 serrée dans le carré passe encore ; une image 16:9 serait trop étroite et il perd la tête :
   elle occupe alors 192 lignes, en bas, et la première ligne est répétée au-dessus */
function voit(image, large) {
  const R = large ? 192 : W, p = W - R;
  g.drawImage(image, 0, 0, W, R); const I = g.getImageData(0, 0, W, R); etale(I, R); g.putImageData(I, 0, p);
  if (p) g.drawImage(toile, 0, p, W, 1, 0, 0, W, p);
  const r = seg.segmentForVideo(toile, t = Math.max(t + 1, Math.round(performance.now()))), F = r.confidenceMasks[0].getAsFloat32Array(), A = new Uint8Array(W * H), z = R / H;
  for (let y = 0; y < H; y++) { const b = Math.min(W - 1.001, p + Math.max(0, (y + .5) * z - .5)), j = b | 0, v = b - j; for (let x = 0; x < W; x++) A[y * W + x] = 255 * (1 - F[j * W + x] * (1 - v) - F[j * W + W + x] * v) }
  r.close(); return A;
}

/* une vraie carte graphique, ou le processeur */
function carte() {
  try {
    const c = new OffscreenCanvas(8, 8).getContext('webgl2'); if (!c || !c.getExtension('EXT_color_buffer_float')) return false;
    const x = c.getExtension('WEBGL_debug_renderer_info'), n = x ? c.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; return !/swiftshader|basic render|llvmpipe|software/i.test(n);
  } catch (e) { return false }
}
async function ouvre(sur) {
  if (seg) try { seg.close() } catch (e) { }
  seg = await MP.ImageSegmenter.createFromOptions({ wasmLoaderPath: BASE + 'vision_wasm_internal.js?v=1', wasmBinaryPath: BASE + 'vision_wasm_internal.wasm?v=1' }, {
    baseOptions: { modelAssetPath: BASE + 'personne.tflite?v=1', delegate: sur }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false, ...(sur === 'GPU' ? { canvas: new OffscreenCanvas(W, W) } : {})
  });
}
const essai = () => { const d = []; for (let i = 0; i < 4; i++) { const a = performance.now(); voit(toile); d.push(performance.now() - a) } return Math.min(...d.slice(1)) };
(async () => {
  if (/[?&]peu/.test(self.location.search) && !carte()) throw Error('processeur');
  /* d'abord en mémoire, sans prendre la place de la voix */
  for (const f of ['vision_wasm_internal.wasm', 'personne.tflite']) { const r = await fetch(BASE + f + '?v=1', { priority: 'low' }); if (!r.ok) throw Error(f); await r.arrayBuffer() }
  let sur = carte() ? 'GPU' : 'CPU';
  /* petit processeur : seulement si la carte graphique fait le travail */
  const peu = /[?&]peu/.test(self.location.search);
  if (sur === 'GPU') try { await ouvre('GPU'); if (essai() > 250) throw Error('lent') } catch (e) { sur = 'CPU'; seg = null }
  if (sur === 'CPU') { if (peu) throw Error('processeur'); await ouvre('CPU'); if (essai() > 900) throw Error('lent') }
  postMessage({ pret: 1, sur });
})().catch(e => postMessage({ err: String(e && e.message || e) }));

self.onmessage = e => { const { id, b, l } = e.data; try { const a = voit(b, l); b.close(); postMessage({ id, a }, [a.buffer]) } catch (x) { postMessage({ err: String(x && x.message || x) }) } };
})();
