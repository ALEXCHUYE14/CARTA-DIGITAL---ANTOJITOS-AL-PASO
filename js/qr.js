/* =========================================================
   Generador de códigos QR (sin librerías externas)
   - Modo byte (UTF-8), corrección de errores nivel H (30 %):
     el QR se sigue leyendo aunque el logo tape el centro.
   - Versiones 1 a 15 (hasta 220 bytes: de sobra para un enlace).
   Uso: QR.matriz("https://...") → { n, m: [[true/false...]] }
   ========================================================= */
(() => {
  "use strict";

  /* ---------- Aritmética en GF(256) (polinomio 0x11D) ---------- */
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  function generador(n) {
    let g = [1];
    for (let i = 0; i < n; i++) {
      const r = new Array(g.length + 1).fill(0);
      for (let j = 0; j < g.length; j++) { r[j] ^= g[j]; r[j + 1] ^= mul(g[j], EXP[i]); }
      g = r;
    }
    return g;
  }
  function reedSolomon(datos, n) {
    const g = generador(n), r = new Array(n).fill(0);
    for (const d of datos) {
      const f = d ^ r.shift(); r.push(0);
      if (f) for (let i = 0; i < n; i++) r[i] ^= mul(g[i + 1], f);
    }
    return r;
  }

  /* ---------- Tablas del estándar (nivel H, versiones 1–15) ---------- */
  // [códigos EC por bloque, bloques grupo 1, datos por bloque g1, bloques grupo 2, datos por bloque g2]
  const BLOQUES = [null,
    [17, 1, 9, 0, 0], [28, 1, 16, 0, 0], [22, 2, 13, 0, 0], [16, 4, 9, 0, 0], [22, 2, 11, 2, 12],
    [28, 4, 15, 0, 0], [26, 4, 13, 1, 14], [26, 4, 14, 2, 15], [24, 4, 12, 4, 13], [28, 6, 15, 2, 16],
    [24, 3, 12, 8, 13], [28, 7, 14, 4, 15], [22, 12, 11, 4, 12], [24, 11, 12, 5, 13], [24, 11, 12, 7, 13]];
  const ALINEACION = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42],
    [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70]];
  const MAX_VERSION = 15;

  const capacidad = v => { const b = BLOQUES[v]; return b[1] * b[2] + b[3] * b[4]; };

  /* ---------- Codificación de datos ---------- */
  function codificar(bytes, v) {
    const bits = [];
    const poner = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    poner(0b0100, 4);                           // modo byte
    poner(bytes.length, v < 10 ? 8 : 16);
    bytes.forEach(b => poner(b, 8));
    const total = capacidad(v) * 8;
    poner(0, Math.min(4, total - bits.length)); // terminador
    while (bits.length % 8) bits.push(0);
    const datos = [];
    for (let i = 0; i < bits.length; i += 8) datos.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
    for (let p = 0; datos.length < capacidad(v); p++) datos.push(p % 2 ? 0x11 : 0xec);

    // Bloques + corrección de errores, luego intercalado
    const [ec, b1, d1, b2, d2] = BLOQUES[v];
    const bloques = [];
    let k = 0;
    for (let i = 0; i < b1 + b2; i++) {
      const len = i < b1 ? d1 : d2;
      const d = datos.slice(k, k + len); k += len;
      bloques.push({ d, e: reedSolomon(d, ec) });
    }
    const out = [];
    for (let i = 0; i < Math.max(d1, d2); i++) bloques.forEach(b => { if (i < b.d.length) out.push(b.d[i]); });
    for (let i = 0; i < ec; i++) bloques.forEach(b => out.push(b.e[i]));
    return out;
  }

  /* ---------- Matriz ---------- */
  function bch(valor, gen, bitsGen) {
    let r = valor << (bitsGen - 1);
    const grado = Math.floor(Math.log2(gen));
    while (Math.floor(Math.log2(r || 1)) >= grado && r) r ^= gen << (Math.floor(Math.log2(r)) - grado);
    return r;
  }

  const MASCARAS = [
    (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0];

  function construir(v, cw, mascara) {
    const n = v * 4 + 17;
    const m = Array.from({ length: n }, () => new Array(n).fill(false));
    const fijo = Array.from({ length: n }, () => new Array(n).fill(false));
    const set = (r, c, val) => { m[r][c] = val; fijo[r][c] = true; };

    // Patrones de posición + separadores
    for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
        const borde = r === 0 || r === 6 || c === 0 || c === 6, centro = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        set(rr, cc, r >= 0 && r <= 6 && c >= 0 && c <= 6 && (borde || centro));
      }
    }
    // Alineación
    const al = ALINEACION[v];
    for (const r of al) for (const c of al) {
      if (fijo[r][c]) continue;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) set(r + i, c + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
    }
    // Sincronización
    for (let i = 8; i < n - 8; i++) { if (!fijo[6][i]) set(6, i, i % 2 === 0); if (!fijo[i][6]) set(i, 6, i % 2 === 0); }
    // Zonas de formato y versión (se escriben al final)
    for (let i = 0; i < 9; i++) { if (!fijo[8][i]) set(8, i, false); if (!fijo[i][8]) set(i, 8, false); }
    for (let i = 0; i < 8; i++) { set(8, n - 1 - i, false); set(n - 1 - i, 8, false); }
    set(n - 8, 8, true);   // módulo oscuro
    if (v >= 7) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { set(i, n - 11 + j, false); set(n - 11 + j, i, false); }

    // Datos en zigzag
    const bits = [];
    cw.forEach(b => { for (let i = 7; i >= 0; i--) bits.push((b >>> i) & 1); });
    let k = 0;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < n; i++) {
        const sube = ((n - 1 - col) >> 1) % 2 === 0;
        const r = sube ? n - 1 - i : i;
        for (const c of [col, col - 1]) {
          if (fijo[r][c]) continue;
          const bit = k < bits.length ? bits[k++] === 1 : false;
          m[r][c] = MASCARAS[mascara](r, c) ? !bit : bit;
        }
      }
    }

    // Información de formato (nivel H = 0b10)
    const datosFmt = (0b10 << 3) | mascara;
    const fmt = ((datosFmt << 10) | bch(datosFmt, 0x537, 11)) ^ 0x5412;
    const fb = i => ((fmt >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) m[8][i] = fb(14 - i);
    m[8][7] = fb(8); m[8][8] = fb(7); m[7][8] = fb(6);
    for (let i = 9; i <= 14; i++) m[14 - i][8] = fb(14 - i);
    for (let i = 0; i <= 7; i++) m[n - 1 - i][8] = fb(14 - i);
    for (let i = 8; i <= 14; i++) m[8][n - 15 + i] = fb(14 - i);
    // Información de versión
    if (v >= 7) {
      const ver = (v << 12) | bch(v, 0x1f25, 13);
      for (let i = 0; i < 18; i++) {
        const b = ((ver >>> i) & 1) === 1, r = Math.floor(i / 3), c = n - 11 + (i % 3);
        m[r][c] = b; m[c][r] = b;
      }
    }
    return m;
  }

  /* ---------- Penalización (elige la máscara más legible) ---------- */
  function penalizacion(m) {
    const n = m.length;
    let p = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        let racha = 1;
        for (let j = 1; j < n; j++) {
          const a = pass ? m[j][i] : m[i][j], b = pass ? m[j - 1][i] : m[i][j - 1];
          if (a === b) { racha++; if (j === n - 1 && racha >= 5) p += racha - 2; }
          else { if (racha >= 5) p += racha - 2; racha = 1; }
        }
      }
    }
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) p += 3;
    }
    const pat = [true, false, true, true, true, false, true];
    for (let r = 0; r < n; r++) for (let c = 0; c + 6 < n; c++) {
      for (const vert of [false, true]) {
        if (!pat.every((x, k) => (vert ? m[c + k][r] : m[r][c + k]) === x)) continue;
        const blanco = (desde) => [0, 1, 2, 3].every(k => { const q = desde + k; return q < 0 || q >= n || !(vert ? m[q][r] : m[r][q]); });
        if (blanco(c - 4) || blanco(c + 7)) p += 40;
      }
    }
    let oscuros = 0;
    m.forEach(f => f.forEach(x => { if (x) oscuros++; }));
    p += Math.floor(Math.abs(oscuros * 20 - n * n * 10) / (n * n)) * 10;
    return p;
  }

  function matriz(texto) {
    const bytes = [...new TextEncoder().encode(String(texto))];
    let v = 1;
    while (v <= MAX_VERSION && capacidad(v) < bytes.length + (v < 10 ? 2 : 3)) v++;
    if (v > MAX_VERSION) throw new Error("QR_LARGO");
    const cw = codificar(bytes, v);
    let mejor = null, pMin = Infinity;
    for (let k = 0; k < 8; k++) {
      const m = construir(v, cw, k), p = penalizacion(m);
      if (p < pMin) { pMin = p; mejor = m; }
    }
    return { n: mejor.length, m: mejor, version: v };
  }

  /** Dibuja el QR en un canvas (con margen de 4 módulos). Devuelve el tamaño del módulo. */
  function dibujar(ctx, q, x, y, lado, { oscuro = "#000", claro = "#fff" } = {}) {
    const total = q.n + 8, mod = lado / total;
    ctx.fillStyle = claro; ctx.fillRect(x, y, lado, lado);
    ctx.fillStyle = oscuro;
    for (let r = 0; r < q.n; r++) for (let c = 0; c < q.n; c++) {
      if (q.m[r][c]) ctx.fillRect(Math.floor(x + (c + 4) * mod), Math.floor(y + (r + 4) * mod), Math.ceil(mod), Math.ceil(mod));
    }
    return mod;
  }

  window.QR = Object.freeze({ matriz, dibujar });
})();
