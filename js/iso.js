/* =====================================================================
 * iso.js — the isometric pixel-art pipeline.
 *
 * SOURCE: this is the art pipeline of the sister project "Die
 * Kalibrierungsanlage III" (Team-Aperture/kalibrierungsanlage-iii,
 * src/art and src/core), carried over from TypeScript to plain script so
 * this game needs no build step. Same team, same look: a locked palette,
 * ordered 8x8 Bayer dithering, a G-buffer that is lit afterwards, and
 * coloured light that takes pixels over onto its own ramp. Changes for
 * this game: four pinks at the end of the palette (indices 28-31, the
 * colours of the Sektor 7C badge), a pink light hue, and a few
 * materials. Everything else is as it is there.
 *
 *   projection   sx = x - y,  sy = (x + y) / 2 - z   (2:1, tile 16 wu)
 *   depth        x + y + z, larger is closer to the viewer
 *
 * Nothing in here touches the DOM. It runs in the browser and under
 * Node (tests and preview renders).
 * ===================================================================== */
"use strict";

(function (root) {
  /* ------------------------------------------------------------------
   * Deterministic noise (core/rng.ts)
   * ------------------------------------------------------------------ */

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Stable hash of integer coordinates to [0, 1). */
  function hash2(x, y, seed = 0) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function hash3(x, y, z, seed = 0) {
    return hash2(x, (y | 0) * 7919 + (z | 0), seed);
  }

  /** Smooth value noise in [0, 1). */
  function valueNoise(x, y, seed = 0) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0, seed);
    const b = hash2(x0 + 1, y0, seed);
    const c = hash2(x0, y0 + 1, seed);
    const d = hash2(x0 + 1, y0 + 1, seed);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }

  /** Fractal noise, a few octaves, in [0, 1). */
  function fbm(x, y, seed = 0, octaves = 3) {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let f = 1;
    for (let i = 0; i < octaves; i++) {
      sum += valueNoise(x * f, y * f, seed + i * 101) * amp;
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum / norm;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(e0, e1, v) {
    const t = clamp((v - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /* ------------------------------------------------------------------
   * Palette (art/palette.ts)
   *
   * Every pixel the game draws comes from this table; gradients are
   * produced by dithering across ramps, never by blending.
   * ------------------------------------------------------------------ */

  const PALETTE_HEX = [
    "#07080d", //  0 void
    "#0c0f17", //  1
    "#121723", //  2
    "#19202e", //  3
    "#212a3b", //  4
    "#2b3549", //  5
    "#374259", //  6
    "#47526a", //  7
    "#5c6780", //  8
    "#77819a", //  9
    "#979fb3", // 10 light steel
    "#261a17", // 11 dark brown
    "#3b281e", // 12
    "#563a24", // 13
    "#74502b", // 14
    "#946833", // 15
    "#b6893f", // 16 ochre
    "#a8343a", // 17 warning red (dark)
    "#f22f2f", // 18 warning red
    "#ff7a6b", // 19 salmon
    "#ffd5c2", // 20 peach
    "#0d1d18", // 21 green black
    "#1a3d30", // 22 dark green
    "#2a7d5c", // 23 green
    "#52d39c", // 24 mint
    "#3cf2e2", // 25 cyan
    "#e9b44c", // 26 amber
    "#f3f1ea", // 27 white
    "#7a0f47", // 28 pink (dark)   — Sektor 7C only, sampled from this game's badge
    "#c81f79", // 29 pink (deep)
    "#ff3fa8", // 30 pink
    "#ff8ed2", // 31 pink (light)
  ];

  const PALETTE_RGB = PALETTE_HEX.map((h) => {
    const v = parseInt(h.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  });

  /** 32-bit little-endian ABGR values for fast ImageData writes. */
  const PALETTE_U32 = new Uint32Array(PALETTE_RGB.map(([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0));

  const C = {
    VOID: 0,
    S1: 1,
    S2: 2,
    S3: 3,
    S4: 4,
    S5: 5,
    S6: 6,
    S7: 7,
    S8: 8,
    S9: 9,
    S10: 10,
    BR0: 11,
    BR1: 12,
    BR2: 13,
    BR3: 14,
    BR4: 15,
    OCHRE: 16,
    RED_D: 17,
    RED: 18,
    SALMON: 19,
    PEACH: 20,
    G0: 21,
    G1: 22,
    G2: 23,
    MINT: 24,
    CYAN: 25,
    AMBER: 26,
    WHITE: 27,
    PINK_D: 28,
    PINK_M: 29,
    PINK: 30,
    PINK_L: 31,
  };

  /** Ramps are ordered dark → light lists of palette indices. */
  const RAMP = {
    steel: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    steelDark: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    steelHi: [1, 3, 5, 7, 8, 9, 10, 27],
    rust: [0, 11, 12, 13, 14, 15, 16],
    wood: [0, 11, 12, 13, 14, 15, 16, 26],
    amber: [11, 13, 15, 16, 26, 20, 27],
    hazard: [0, 11, 13, 15, 16, 26],
    red: [0, 11, 17, 18, 19, 20],
    green: [0, 21, 22, 23, 24, 25],
    screen: [21, 22, 23, 24, 25, 27],
    skin: [11, 12, 13, 15, 19, 20],
    cold: [2, 4, 6, 8, 9, 10, 27],
    white: [7, 9, 10, 27],
    pink: [0, 11, 28, 29, 30, 31, 27],
    pinkPaint: [11, 28, 29, 30, 30, 31],
    paper: [5, 7, 9, 10, 27],
    plant: [0, 21, 22, 23, 24],
  };

  function hexOf(index) {
    return PALETTE_HEX[index] ?? "#ff00ff";
  }

  function rgbNumber(index) {
    const [r, g, b] = PALETTE_RGB[index];
    return (r << 16) | (g << 8) | b;
  }

  /* ------------------------------------------------------------------
   * Ordered dithering (art/dither.ts)
   * ------------------------------------------------------------------ */

  const BAYER8_RAW = [
    0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30,
    54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
    61, 29, 53, 21,
  ];

  const BAYER8 = new Float32Array(BAYER8_RAW.map((v) => (v + 0.5) / 64));

  /** Threshold in (0, 1) for an integer pixel coordinate. */
  function bayer(x, y) {
    return BAYER8[((y & 7) << 3) | (x & 7)];
  }

  /**
   * Quantises v ∈ [0, 1] onto a ramp using the Bayer threshold at (x, y).
   * Values outside the range clamp to the ramp ends.
   */
  function quantize(v, ramp, x, y) {
    const n = ramp.length - 1;
    if (v <= 0) return ramp[0];
    if (v >= 1) return ramp[n];
    const p = v * n;
    const i = Math.floor(p);
    const f = p - i;
    return ramp[f > bayer(x, y) ? i + 1 : i];
  }

  /** Quantise without dithering (rounding) – used for tiny sprites where noise hurts. */
  function quantizeFlat(v, ramp) {
    const n = ramp.length - 1;
    const i = Math.round(Math.max(0, Math.min(1, v)) * n);
    return ramp[i];
  }

  /* ------------------------------------------------------------------
   * Materials (art/materials.ts): which ramp a lit value lands on, and
   * how easily coloured light takes the pixel over.
   * ------------------------------------------------------------------ */

  const M = {
    STEEL: 1,
    STEEL_DARK: 2,
    RUST: 3,
    WOOD: 4,
    HAZARD: 5,
    RED_PAINT: 6,
    RUBBER: 7,
    GLASS: 8,
    COPPER: 9,
    CLOTH: 10,
    SKIN: 11,
    PAPER: 12,
    COLD: 13,
    STEEL_FLAT: 14,
    CLOTH_DARK: 15,
    AMBER_FLAT: 16,
    RED_FLAT: 17,
    GREEN_FLAT: 18,
    GREEN_PAINT: 19,
    PINK_FLAT: 20,
    PAPER_FLAT: 21,
    PLANT: 22,
    WHITE: 23,
  };

  const MATERIALS = {
    [M.STEEL]: { ramp: RAMP.steel, tint: 1 },
    [M.STEEL_DARK]: { ramp: RAMP.steelDark, tint: 0.9 },
    [M.RUST]: { ramp: RAMP.rust, tint: 0.6 },
    [M.WOOD]: { ramp: RAMP.wood, tint: 0.5 },
    [M.HAZARD]: { ramp: RAMP.hazard, tint: 0.35 },
    [M.RED_PAINT]: { ramp: RAMP.red, tint: 0.3 },
    [M.RUBBER]: { ramp: RAMP.steelDark, tint: 0.4 },
    [M.GLASS]: { ramp: RAMP.green, tint: 1 },
    [M.COPPER]: { ramp: RAMP.amber, tint: 0.4 },
    [M.CLOTH]: { ramp: RAMP.rust, tint: 0.5, flat: true },
    [M.SKIN]: { ramp: RAMP.skin, tint: 0.3, flat: true },
    [M.PAPER]: { ramp: RAMP.cold, tint: 0.7 },
    [M.COLD]: { ramp: RAMP.cold, tint: 0.8 },
    [M.STEEL_FLAT]: { ramp: RAMP.steel, tint: 0.6, flat: true },
    [M.CLOTH_DARK]: { ramp: RAMP.steelDark, tint: 0.4, flat: true },
    [M.AMBER_FLAT]: { ramp: RAMP.amber, tint: 0, flat: true },
    [M.RED_FLAT]: { ramp: RAMP.red, tint: 0, flat: true },
    [M.GREEN_FLAT]: { ramp: RAMP.green, tint: 0, flat: true },
    [M.GREEN_PAINT]: { ramp: RAMP.green, tint: 0.3 },
    [M.PINK_FLAT]: { ramp: RAMP.pinkPaint, tint: 0, flat: true },
    [M.PAPER_FLAT]: { ramp: RAMP.paper, tint: 0.5, flat: true },
    [M.PLANT]: { ramp: RAMP.plant, tint: 0.2 },
    [M.WHITE]: { ramp: RAMP.steelHi, tint: 0.7 },
  };

  /* ------------------------------------------------------------------
   * 3x5 bitmap font for signs and screens (art/font.ts)
   * ------------------------------------------------------------------ */

  const RAW = {
    A: ".#.|#.#|###|#.#|#.#",
    B: "##.|#.#|##.|#.#|##.",
    C: ".##|#..|#..|#..|.##",
    D: "##.|#.#|#.#|#.#|##.",
    E: "###|#..|##.|#..|###",
    F: "###|#..|##.|#..|#..",
    G: ".##|#..|#.#|#.#|.##",
    H: "#.#|#.#|###|#.#|#.#",
    I: "###|.#.|.#.|.#.|###",
    J: "..#|..#|..#|#.#|.#.",
    K: "#.#|#.#|##.|#.#|#.#",
    L: "#..|#..|#..|#..|###",
    M: "#.#|###|###|#.#|#.#",
    N: "##.|#.#|#.#|#.#|#.#",
    O: ".#.|#.#|#.#|#.#|.#.",
    P: "##.|#.#|##.|#..|#..",
    Q: ".#.|#.#|#.#|##.|.##",
    R: "##.|#.#|##.|#.#|#.#",
    S: ".##|#..|.#.|..#|##.",
    T: "###|.#.|.#.|.#.|.#.",
    U: "#.#|#.#|#.#|#.#|###",
    V: "#.#|#.#|#.#|#.#|.#.",
    W: "#.#|#.#|###|###|#.#",
    X: "#.#|#.#|.#.|#.#|#.#",
    Y: "#.#|#.#|.#.|.#.|.#.",
    Z: "###|..#|.#.|#..|###",
    Ä: "#.#|.#.|#.#|###|#.#",
    Ö: "#.#|.#.|#.#|#.#|.#.",
    Ü: "#.#|...|#.#|#.#|###",
    ß: "##.|#.#|##.|#.#|##.",
    0: "###|#.#|#.#|#.#|###",
    1: ".#.|##.|.#.|.#.|###",
    2: "##.|..#|.#.|#..|###",
    3: "##.|..#|.#.|..#|##.",
    4: "#.#|#.#|###|..#|..#",
    5: "###|#..|##.|..#|##.",
    6: ".##|#..|###|#.#|###",
    7: "###|..#|.#.|.#.|.#.",
    8: "###|#.#|###|#.#|###",
    9: "###|#.#|###|..#|##.",
    ".": "...|...|...|...|.#.",
    ",": "...|...|...|.#.|#..",
    ":": "...|.#.|...|.#.|...",
    ";": "...|.#.|...|.#.|#..",
    "-": "...|...|###|...|...",
    "+": "...|.#.|###|.#.|...",
    "/": "..#|..#|.#.|#..|#..",
    "%": "#.#|..#|.#.|#..|#.#",
    "!": ".#.|.#.|.#.|...|.#.",
    "?": "##.|..#|.#.|...|.#.",
    "(": ".#.|#..|#..|#..|.#.",
    ")": ".#.|..#|..#|..#|.#.",
    "[": "##.|#..|#..|#..|##.",
    "]": ".##|..#|..#|..#|.##",
    ">": "#..|.#.|..#|.#.|#..",
    "<": "..#|.#.|#..|.#.|..#",
    _: "...|...|...|...|###",
    "=": "...|###|...|###|...",
    "#": "###|###|###|###|###",
    "*": "...|#.#|.#.|#.#|...",
    '"': "#.#|#.#|...|...|...",
    "'": ".#.|.#.|...|...|...",
    "|": ".#.|.#.|.#.|.#.|.#.",
    "·": "...|...|.#.|...|...",
    "×": "...|#.#|.#.|#.#|...",
    "…": "...|...|...|...|#.#",
    "’": ".#.|.#.|...|...|...",
    "°": ".#.|#.#|.#.|...|...",
    "▮": "###|###|###|###|###",
    "▯": "###|#.#|#.#|#.#|###",
    " ": "...|...|...|...|...",
  };

  const GLYPHS = new Map();
  for (const [ch, rows] of Object.entries(RAW)) {
    const bits = new Uint8Array(15);
    rows.split("|").forEach((row, y) => {
      for (let x = 0; x < 3; x++) bits[y * 3 + x] = row[x] === "#" ? 1 : 0;
    });
    GLYPHS.set(ch, bits);
  }

  const GLYPH_W = 3;
  const GLYPH_H = 5;
  const ADVANCE = 4;

  function glyphBits(ch) {
    return GLYPHS.get(ch.toUpperCase()) ?? GLYPHS.get("?");
  }

  function textWidth(s) {
    return s.length ? s.length * ADVANCE - 1 : 0;
  }

  /** Is the integer pixel (lx, ly) relative to the text's top-left set? */
  function textPixel(s, lx, ly) {
    if (ly < 0 || ly >= GLYPH_H || lx < 0) return false;
    const gi = Math.floor(lx / ADVANCE);
    if (gi >= s.length) return false;
    const gx = lx - gi * ADVANCE;
    if (gx >= GLYPH_W) return false;
    return glyphBits(s[gi])[ly * GLYPH_W + gx] === 1;
  }

  /**
   * Text on an isometric wall face. `u`, `v` are the fragment's face coordinates,
   * (u0, vTop) is where the text starts, `slope` is +1 for faces whose u runs
   * down-right on screen (+y faces) and −1 for faces running up-right (+x faces).
   * Each glyph is placed upright, stepped along the slope.
   */
  function faceTextPixel(s, u, v, u0, vTop, slope) {
    const du = u - u0;
    if (du < 0) return false;
    const gi = Math.floor(du / ADVANCE);
    if (gi >= s.length) return false;
    const gx = Math.floor(du - gi * ADVANCE);
    if (gx >= GLYPH_W) return false;
    // Rows are measured in screen pixels relative to the glyph's own top-left corner.
    const ly = Math.floor(vTop - v + slope * 0.5 * (du - gi * ADVANCE) + 0.5);
    if (ly < 0 || ly >= GLYPH_H) return false;
    return glyphBits(s[gi])[ly * GLYPH_W + gx] === 1;
  }

  /** Draws text into an index buffer (screen-aligned), e.g. for terminal screens. */
  function drawText(buf, bw, bh, s, x, y, color) {
    for (let i = 0; i < s.length; i++) {
      const g = glyphBits(s[i]);
      for (let gy = 0; gy < GLYPH_H; gy++) {
        for (let gx = 0; gx < GLYPH_W; gx++) {
          if (!g[gy * GLYPH_W + gx]) continue;
          const px = x + i * ADVANCE + gx;
          const py = y + gy;
          if (px < 0 || py < 0 || px >= bw || py >= bh) continue;
          buf[py * bw + px] = color;
        }
      }
    }
  }

  /* ------------------------------------------------------------------
   * G-buffer rasteriser (art/surface.ts)
   *
   * Objects are modelled from quads, boxes, cylinders and pipes in world
   * units. Each primitive is rasterised by inverse projection; a shader
   * gets face-local coordinates and returns material and albedo.
   * ------------------------------------------------------------------ */

  /** A shader fills `f.mat`, `f.alb` and optionally `f.emi`. Return false to leave a hole. */

  const NO_EMI = -1;

  class Surface {
    /** Screen coordinates of pixel (0, 0). */
    /** Occluder id that owns each pixel (to avoid self-shadowing). */
    ownerId = -1;

    constructor(ox, oy, w, h) {
      this.ox = Math.floor(ox);
      this.oy = Math.floor(oy);
      this.w = Math.ceil(w);
      this.h = Math.ceil(h);
      const n = this.w * this.h;
      this.mat = new Uint8Array(n);
      this.alb = new Float32Array(n);
      this.emi = new Int16Array(n).fill(NO_EMI);
      this.depth = new Float32Array(n).fill(-Infinity);
      this.pos = new Float32Array(n * 3);
      this.nrm = new Float32Array(n * 3);
      this.owner = new Int16Array(n).fill(-1);
      this.f = {
        u: 0,
        v: 0,
        w: 0,
        h: 0,
        x: 0,
        y: 0,
        z: 0,
        nx: 0,
        ny: 0,
        nz: 0,
        px: 0,
        py: 0,
        tag: 0,
        mat: 0,
        alb: 0,
        emi: NO_EMI,
      };
    }

    /** Builds a surface large enough to contain the given world-space boxes. */
    static forBoxes(boxes, pad = 2) {
      let sx0 = Infinity;
      let sy0 = Infinity;
      let sx1 = -Infinity;
      let sy1 = -Infinity;
      for (const [x0, y0, z0, x1, y1, z1] of boxes) {
        sx0 = Math.min(sx0, x0 - y1);
        sx1 = Math.max(sx1, x1 - y0);
        sy0 = Math.min(sy0, (x0 + y0) / 2 - z1);
        sy1 = Math.max(sy1, (x1 + y1) / 2 - z0);
      }
      const ox = Math.floor(sx0) - pad;
      const oy = Math.floor(sy0) - pad;
      return new Surface(ox, oy, Math.ceil(sx1) - ox + pad, Math.ceil(sy1) - oy + pad);
    }

    write(i, f, depth) {
      this.mat[i] = f.mat;
      this.alb[i] = f.alb;
      this.emi[i] = f.emi;
      this.depth[i] = depth;
      this.pos[i * 3] = f.x;
      this.pos[i * 3 + 1] = f.y;
      this.pos[i * 3 + 2] = f.z;
      this.nrm[i * 3] = f.nx;
      this.nrm[i * 3 + 1] = f.ny;
      this.nrm[i * 3 + 2] = f.nz;
      this.owner[i] = this.ownerId;
    }

    prep(tag) {
      const f = this.f;
      f.tag = tag;
      f.mat = 0;
      f.alb = 1;
      f.emi = NO_EMI;
      return f;
    }

    /**
     * Rasterises the parallelogram O + a·U + b·V (a, b ∈ [0, 1]).
     * u = a·|U| and v = b·|V| are passed to the shader.
     */
    quad(O, U, V, shader, tag = 0, bias = 0) {
      const sOx = O.x - O.y;
      const sOy = (O.x + O.y) / 2 - O.z;
      const sUx = U.x - U.y;
      const sUy = (U.x + U.y) / 2 - U.z;
      const sVx = V.x - V.y;
      const sVy = (V.x + V.y) / 2 - V.z;
      const det = sUx * sVy - sUy * sVx;
      if (Math.abs(det) < 1e-6) return;
      let nx = U.y * V.z - U.z * V.y;
      let ny = U.z * V.x - U.x * V.z;
      let nz = U.x * V.y - U.y * V.x;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      if (nx + ny + nz < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      const lu = Math.hypot(U.x, U.y, U.z);
      const lv = Math.hypot(V.x, V.y, V.z);
      // Screen bounds of the parallelogram.
      const xs = [sOx, sOx + sUx, sOx + sVx, sOx + sUx + sVx];
      const ys = [sOy, sOy + sUy, sOy + sVy, sOy + sUy + sVy];
      const px0 = Math.max(0, Math.floor(Math.min(...xs) - this.ox) - 1);
      const px1 = Math.min(this.w - 1, Math.ceil(Math.max(...xs) - this.ox) + 1);
      const py0 = Math.max(0, Math.floor(Math.min(...ys) - this.oy) - 1);
      const py1 = Math.min(this.h - 1, Math.ceil(Math.max(...ys) - this.oy) + 1);
      const f = this.prep(tag);
      f.w = lu;
      f.h = lv;
      f.nx = nx;
      f.ny = ny;
      f.nz = nz;
      const E = 1e-4;
      for (let py = py0; py <= py1; py++) {
        const qy = this.oy + py + 0.5 - sOy;
        for (let px = px0; px <= px1; px++) {
          const qx = this.ox + px + 0.5 - sOx;
          const a = (qx * sVy - qy * sVx) / det;
          if (a < -E || a > 1 + E) continue;
          const b = (sUx * qy - sUy * qx) / det;
          if (b < -E || b > 1 + E) continue;
          const x = O.x + a * U.x + b * V.x;
          const y = O.y + a * U.y + b * V.y;
          const z = O.z + a * U.z + b * V.z;
          const d = x + y + z + bias;
          const i = py * this.w + px;
          if (d < this.depth[i]) continue;
          f.u = Math.min(lu, Math.max(0, a * lu));
          f.v = Math.min(lv, Math.max(0, b * lv));
          f.x = x;
          f.y = y;
          f.z = z;
          f.px = this.ox + px;
          f.py = this.oy + py;
          f.mat = 0;
          f.alb = 1;
          f.emi = NO_EMI;
          if (!shader(f) || f.mat === 0) continue;
          this.write(i, f, d);
        }
      }
    }

    /**
     * Axis-aligned box. Only the three faces visible from the camera are drawn.
     * Shader tags: FACE.TOP (u = x − x0, v = y − y0), FACE.LEFT (+y face, u = x − x0,
     * v = z − z0) and FACE.RIGHT (+x face, u = y1 − y, v = z − z0).
     */
    box(x0, y0, z0, x1, y1, z1, shader, faces = 7) {
      const w = x1 - x0;
      const d = y1 - y0;
      const h = z1 - z0;
      if (faces & 1 && w > 0 && d > 0) {
        this.quad({ x: x0, y: y0, z: z1 }, { x: w, y: 0, z: 0 }, { x: 0, y: d, z: 0 }, shader, FACE.TOP);
      }
      if (faces & 2 && w > 0 && h > 0) {
        this.quad({ x: x0, y: y1, z: z0 }, { x: w, y: 0, z: 0 }, { x: 0, y: 0, z: h }, shader, FACE.LEFT);
      }
      if (faces & 4 && d > 0 && h > 0) {
        this.quad({ x: x1, y: y1, z: z0 }, { x: 0, y: -d, z: 0 }, { x: 0, y: 0, z: h }, shader, FACE.RIGHT);
      }
    }

    /** Vertical cylinder (side + top cap). Side shader: u = arc length, v = z − z0. Tag CYL_SIDE / CYL_TOP. */
    cylV(cx, cy, r, z0, z1, shader, cap = true) {
      const scx = cx - cy;
      const f = this.prep(0);
      const rs = r * Math.SQRT2;
      const px0 = Math.max(0, Math.floor(scx - rs - this.ox) - 1);
      const px1 = Math.min(this.w - 1, Math.ceil(scx + rs - this.ox) + 1);
      for (let px = px0; px <= px1; px++) {
        const sx = this.ox + px + 0.5;
        const k = (sx - scx) / rs;
        if (k < -1 || k > 1) continue;
        const th = Math.acos(k) - Math.PI / 4;
        const c = Math.cos(th);
        const s = Math.sin(th);
        const x = cx + r * c;
        const y = cy + r * s;
        const pyA = Math.max(0, Math.floor((x + y) / 2 - z1 - this.oy) - 1);
        const pyB = Math.min(this.h - 1, Math.ceil((x + y) / 2 - z0 - this.oy) + 1);
        for (let py = pyA; py <= pyB; py++) {
          const sy = this.oy + py + 0.5;
          const z = (x + y) / 2 - sy;
          if (z < z0 || z > z1) continue;
          const dpt = x + y + z;
          const i = py * this.w + px;
          if (dpt < this.depth[i]) continue;
          f.tag = TAG.CYL_SIDE;
          f.u = (th + Math.PI) * r;
          f.v = z - z0;
          f.w = Math.PI * 2 * r;
          f.h = z1 - z0;
          f.x = x;
          f.y = y;
          f.z = z;
          f.nx = c;
          f.ny = s;
          f.nz = 0;
          f.px = this.ox + px;
          f.py = this.oy + py;
          f.mat = 0;
          f.alb = 1;
          f.emi = NO_EMI;
          if (!shader(f) || f.mat === 0) continue;
          this.write(i, f, dpt);
        }
      }
      if (cap) this.disc(cx, cy, z1, r, shader);
    }

    /** Horizontal disc at height z (top cap). Tag CYL_TOP; u/v = offset from centre. */
    disc(cx, cy, z, r, shader, tag = TAG.CYL_TOP) {
      const f = this.prep(tag);
      const scx = cx - cy;
      const scy = (cx + cy) / 2 - z;
      const rs = r * Math.SQRT2;
      const px0 = Math.max(0, Math.floor(scx - rs - this.ox) - 1);
      const px1 = Math.min(this.w - 1, Math.ceil(scx + rs - this.ox) + 1);
      const py0 = Math.max(0, Math.floor(scy - rs / 2 - this.oy) - 1);
      const py1 = Math.min(this.h - 1, Math.ceil(scy + rs / 2 - this.oy) + 1);
      for (let py = py0; py <= py1; py++) {
        for (let px = px0; px <= px1; px++) {
          const sx = this.ox + px + 0.5;
          const sy = this.oy + py + 0.5;
          const s = sy + z;
          const x = s + sx / 2;
          const y = s - sx / 2;
          const dx = x - cx;
          const dy = y - cy;
          if (dx * dx + dy * dy > r * r) continue;
          const dpt = x + y + z;
          const i = py * this.w + px;
          if (dpt < this.depth[i]) continue;
          f.tag = tag;
          f.u = dx;
          f.v = dy;
          f.w = r;
          f.h = r;
          f.x = x;
          f.y = y;
          f.z = z;
          f.nx = 0;
          f.ny = 0;
          f.nz = 1;
          f.px = this.ox + px;
          f.py = this.oy + py;
          f.mat = 0;
          f.alb = 1;
          f.emi = NO_EMI;
          if (!shader(f) || f.mat === 0) continue;
          this.write(i, f, dpt);
        }
      }
    }

    /**
     * Horizontal cylinder (pipe). axis 'x': runs from a0 to a1 along x at (y = c1, z = c2).
     * axis 'y': runs along y at (x = c1, z = c2). The visible end cap (+x / +y) is drawn
     * when `cap` is set. Shader: u = position along the axis, v = angle·r. Tag PIPE / PIPE_CAP.
     */
    pipe(axis, a0, a1, c1, c2, r, shader, cap = true) {
      const f = this.prep(TAG.PIPE);
      const rs = r * Math.SQRT2;
      const bx0 = axis === "x" ? a0 : c1 - r;
      const bx1 = axis === "x" ? a1 : c1 + r;
      const by0 = axis === "x" ? c1 - r : a0;
      const by1 = axis === "x" ? c1 + r : a1;
      const qx0 = Math.max(0, Math.floor(bx0 - by1 - this.ox) - 1);
      const qx1 = Math.min(this.w - 1, Math.ceil(bx1 - by0 - this.ox) + 1);
      const qy0 = Math.max(0, Math.floor((bx0 + by0) / 2 - (c2 + r) - this.oy) - 1);
      const qy1 = Math.min(this.h - 1, Math.ceil((bx1 + by1) / 2 - (c2 - r) - this.oy) + 1);
      for (let py = qy0; py <= qy1; py++) {
        const sy = this.oy + py + 0.5;
        for (let px = qx0; px <= qx1; px++) {
          const sx = this.ox + px + 0.5;
          // Solve r(cosθ − sinθ) = K for the two candidate angles.
          const K = axis === "x" ? sy - sx / 2 - c1 + c2 : sy + sx / 2 - c1 + c2;
          const k = K / rs;
          if (k < -1 || k > 1) continue;
          const ac = Math.acos(k);
          let bestD = -Infinity;
          let bx = 0;
          let by = 0;
          let bz = 0;
          let bth = 0;
          for (let sgn = -1; sgn <= 1; sgn += 2) {
            const th = sgn * ac - Math.PI / 4;
            const c = Math.cos(th);
            const s = Math.sin(th);
            let x;
            let y;
            const z = c2 + r * s;
            if (axis === "x") {
              y = c1 + r * c;
              x = sx + y;
              if (x < a0 || x > a1) continue;
            } else {
              x = c1 + r * c;
              y = x - sx;
              if (y < a0 || y > a1) continue;
            }
            const d = x + y + z;
            if (d > bestD) {
              bestD = d;
              bx = x;
              by = y;
              bz = z;
              bth = th;
            }
          }
          if (bestD === -Infinity) continue;
          const i = py * this.w + px;
          if (bestD < this.depth[i]) continue;
          f.tag = TAG.PIPE;
          f.u = (axis === "x" ? bx : by) - a0;
          f.v = ((bth + Math.PI * 2.25) % (Math.PI * 2)) * r;
          f.w = a1 - a0;
          f.h = Math.PI * 2 * r;
          f.x = bx;
          f.y = by;
          f.z = bz;
          const c = Math.cos(bth);
          const s = Math.sin(bth);
          f.nx = axis === "x" ? 0 : c;
          f.ny = axis === "x" ? c : 0;
          f.nz = s;
          f.px = this.ox + px;
          f.py = this.oy + py;
          f.mat = 0;
          f.alb = 1;
          f.emi = NO_EMI;
          if (!shader(f) || f.mat === 0) continue;
          this.write(i, f, bestD);
        }
      }
      if (cap) {
        // End cap at a1 facing +axis.
        const capShader = (g) => {
          const dy = axis === "x" ? g.y - c1 : g.x - c1;
          const dz = g.z - c2;
          if (dy * dy + dz * dz > r * r) return false;
          g.tag = TAG.PIPE_CAP;
          g.u = dy;
          g.v = dz;
          return shader(g);
        };
        if (axis === "x") {
          this.quad(
            { x: a1, y: c1 + r, z: c2 - r },
            { x: 0, y: -2 * r, z: 0 },
            { x: 0, y: 0, z: 2 * r },
            capShader,
            TAG.PIPE_CAP,
          );
        } else {
          this.quad(
            { x: c1 - r, y: a1, z: c2 - r },
            { x: 2 * r, y: 0, z: 0 },
            { x: 0, y: 0, z: 2 * r },
            capShader,
            TAG.PIPE_CAP,
          );
        }
      }
    }

    /** Writes a single world-space point (LEDs, rivets) if it is not hidden. */
    point(x, y, z, mat, alb, emi = NO_EMI, nx = 0, ny = 0, nz = 1, slack = 1.5) {
      const px = Math.floor(x - y - this.ox);
      const py = Math.floor((x + y) / 2 - z - this.oy);
      if (px < 0 || py < 0 || px >= this.w || py >= this.h) return;
      const i = py * this.w + px;
      const d = x + y + z;
      if (d + slack < this.depth[i]) return;
      const f = this.f;
      f.mat = mat;
      f.alb = alb;
      f.emi = emi;
      f.x = x;
      f.y = y;
      f.z = z;
      f.nx = nx;
      f.ny = ny;
      f.nz = nz;
      this.write(i, f, Math.max(d, this.depth[i]));
    }

    /** Iterates over written pixels (post-processing passes). */
    forEach(cb) {
      for (let py = 0; py < this.h; py++) {
        for (let px = 0; px < this.w; px++) {
          const i = py * this.w + px;
          if (this.mat[i]) cb(i, px, py);
        }
      }
    }
  }

  const FACE = { TOP: 1, LEFT: 2, RIGHT: 3 };
  const TAG = { CYL_SIDE: 10, CYL_TOP: 11, PIPE: 12, PIPE_CAP: 13 };

  /* ------------------------------------------------------------------
   * Baked lighting (art/light.ts)
   * ------------------------------------------------------------------ */

  const HUE_INDEX = { neutral: 0, green: 1, amber: 2, red: 3, cold: 4, pink: 5 };
  const HUE_RAMPS = [null, RAMP.green, RAMP.amber, RAMP.red, RAMP.cold, RAMP.pink];

  const HUES = 6;
  const hueAcc = new Float32Array(HUES);

  /** Total light arriving at a point, ignoring orientation. Used for sprites (player). */
  function lightLevelAt(state, x, y, z) {
    let total = state.ambient;
    hueAcc.fill(0);
    for (const L of state.lights) {
      const dx = L.x - x;
      const dy = L.y - y;
      const dz = L.z - z;
      const d = Math.hypot(dx, dy, dz);
      if (d >= L.radius) continue;
      let a = 1 - d / L.radius;
      a = a * a * (3 - 2 * a);
      if (L.spot) {
        const c = -(dx * L.spot.dx + dy * L.spot.dy + dz * L.spot.dz) / (d || 1);
        a *= coneFactor(c, L.spot.inner, L.spot.outer);
      }
      if (L.shadows && occluded(state.occluders, x, y, z, L.x, L.y, L.z, -1)) a *= 0.25;
      if (L.mask) a *= 0.25 + 0.75 * L.mask(x, y, z);
      const c = L.intensity * a * 0.8;
      total += c;
      hueAcc[HUE_INDEX[L.hue]] += c;
    }
    let best = 0;
    let bi = 0;
    for (let h = 1; h < HUES; h++) if (hueAcc[h] > best) (best = hueAcc[h]), (bi = h);
    const hue = Object.keys(HUE_INDEX)[bi];
    return { level: total, hue, hueShare: total > 0 ? best / total : 0 };
  }

  function coneFactor(c, inner, outer) {
    if (c <= outer) return 0;
    if (c >= inner) return 1;
    const t = (c - outer) / (inner - outer);
    return t * t * (3 - 2 * t);
  }

  /** Segment–box test (slab method) for shadows. */
  function occluded(occ, px, py, pz, lx, ly, lz, ownId) {
    const dx = lx - px;
    const dy = ly - py;
    const dz = lz - pz;
    for (let k = 0; k < occ.length; k++) {
      const b = occ[k];
      if (b.id === ownId) continue;
      let t0 = 0.002;
      let t1 = 0.998;
      // x slab
      if (Math.abs(dx) < 1e-9) {
        if (px < b.x0 || px > b.x1) continue;
      } else {
        let ta = (b.x0 - px) / dx;
        let tb = (b.x1 - px) / dx;
        if (ta > tb) [ta, tb] = [tb, ta];
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
        if (t0 > t1) continue;
      }
      if (Math.abs(dy) < 1e-9) {
        if (py < b.y0 || py > b.y1) continue;
      } else {
        let ta = (b.y0 - py) / dy;
        let tb = (b.y1 - py) / dy;
        if (ta > tb) [ta, tb] = [tb, ta];
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
        if (t0 > t1) continue;
      }
      if (Math.abs(dz) < 1e-9) {
        if (pz < b.z0 || pz > b.z1) continue;
      } else {
        let ta = (b.z0 - pz) / dz;
        let tb = (b.z1 - pz) / dz;
        if (ta > tb) [ta, tb] = [tb, ta];
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
        if (t0 > t1) continue;
      }
      return true;
    }
    return false;
  }

  /** Converts a G-buffer into palette indices (255 = transparent) for one lighting state. */
  /** 0…1, how bright a palette colour looks. */
  const brightness = (c) => {
    const [r, g, b] = PALETTE_RGB[c];
    return (r * 0.3 + g * 0.59 + b * 0.11) / 256;
  };

  function shade(surf, state) {
    const out = new Uint8Array(surf.w * surf.h).fill(255);
    const lights = state.lights;
    const tintGain = state.tintGain ?? 1.6;
    for (let py = 0; py < surf.h; py++) {
      for (let px = 0; px < surf.w; px++) {
        const i = py * surf.w + px;
        const m = surf.mat[i];
        if (!m) continue;
        const sx = surf.ox + px;
        const sy = surf.oy + py;
        const e = surf.emi[i];
        if (e >= 0) {
          out[i] = state.mono
            ? state.mono[Math.min(state.mono.length - 1, Math.floor(brightness(e) * state.mono.length))]
            : e;
        }
        const mat = MATERIALS[m];
        const X = surf.pos[i * 3];
        const Y = surf.pos[i * 3 + 1];
        const Z = surf.pos[i * 3 + 2];
        const nx = surf.nrm[i * 3];
        const ny = surf.nrm[i * 3 + 1];
        const nz = surf.nrm[i * 3 + 2];
        let total = state.ambient * (0.75 + 0.25 * nz) + (mat.glow ?? 0);
        hueAcc.fill(0);
        for (let k = 0; k < lights.length; k++) {
          const L = lights[k];
          const dx = L.x - X;
          const dy = L.y - Y;
          const dz = L.z - Z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= L.radius * L.radius) continue;
          const d = Math.sqrt(d2) || 1;
          let a = 1 - d / L.radius;
          a = a * a * (3 - 2 * a);
          const wrap = L.wrap ?? 0.25;
          let ndl = (dx * nx + dy * ny + dz * nz) / d;
          ndl = (ndl + wrap) / (1 + wrap);
          if (ndl <= 0) continue;
          a *= ndl;
          if (L.spot)
            a *= coneFactor(-(dx * L.spot.dx + dy * L.spot.dy + dz * L.spot.dz) / d, L.spot.inner, L.spot.outer);
          if (a <= 0.0005) continue;
          if (
            L.shadows &&
            occluded(state.occluders, X + nx * 0.75, Y + ny * 0.75, Z + nz * 0.75, L.x, L.y, L.z, surf.owner[i])
          ) {
            a *= 0.12;
          }
          if (L.mask) a *= L.mask(X, Y, Z);
          const c = L.intensity * a;
          total += c;
          hueAcc[HUE_INDEX[L.hue]] += c;
        }
        if (state.fog && Z < state.fog.z0) {
          const t = Math.min(1, (state.fog.z0 - Z) / (state.fog.z0 - state.fog.z1));
          total *= 1 - state.fog.amount * t * t * (3 - 2 * t);
        }
        const v = surf.alb[i] * total;
        if (state.mono) {
          out[i] = quantize(v, state.mono, sx, sy);
        }
        let ramp = mat.ramp;
        if (mat.tint > 0 && total > 0) {
          let best = 0;
          let bi = 0;
          for (let h = 1; h < HUES; h++) if (hueAcc[h] > best) (best = hueAcc[h]), (bi = h);
          if (bi > 0) {
            const share = best / total;
            const ramped = Math.min(1, Math.max(0, (share - 0.3) / 0.45));
            const strength = Math.min(1, ramped * mat.tint * tintGain * 0.7 * Math.min(1, best * 1.8));
            if (strength > bayer(sx + 3, sy + 5)) ramp = HUE_RAMPS[bi];
          }
        }
        out[i] = mat.flat ? quantizeFlat(v, ramp) : quantize(v, ramp, sx, sy);
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------
   * Shader building blocks (art/shaders.ts)
   * ------------------------------------------------------------------ */

  /** Is u within `width` of a multiple of `period` (starting at `offset`)? */
  function seam(u, period, width = 1, offset = 0) {
    const m = (((u - offset) % period) + period) % period;
    return m < width;
  }

  /** 1 px bevel highlights on the camera-facing edges of a box face. */
  function bevel(f, amount = 0.22) {
    if (f.tag === FACE.TOP) {
      if (f.u > f.w - 1 || f.v > f.h - 1) f.alb += amount;
      else if (f.u < 1 || f.v < 1) f.alb += amount * 0.5;
    } else if (f.tag === FACE.LEFT) {
      if (f.u > f.w - 1) f.alb += amount * 0.7;
      if (f.v > f.h - 1) f.alb += amount * 0.4;
      if (f.v < 1) f.alb -= 0.15;
    } else if (f.tag === FACE.RIGHT) {
      if (f.u < 1) f.alb += amount * 0.7;
      if (f.v > f.h - 1) f.alb += amount * 0.4;
      if (f.v < 1) f.alb -= 0.15;
    }
  }

  /** Brushed / weathered steel base. */
  function steel(f, base = 0.62, seed = 1) {
    f.mat = M.STEEL;
    const brushed = fbm(f.u * 0.12, f.v * 0.9 + seed * 13, seed, 2);
    f.alb = base + (brushed - 0.5) * 0.12;
  }

  /** Dark painted machinery. */
  function darkPaint(f, base = 0.5, seed = 2) {
    f.mat = M.STEEL_DARK;
    f.alb = base + (fbm(f.u * 0.2, f.v * 0.2, seed, 2) - 0.5) * 0.1;
  }

  /**
   * Rust streaks running downwards from sources at height `top` – structured, not random:
   * streak columns come from a stable hash of the column, intensity grows towards the
   * source and is shaped by noise.
   */
  function rustStreaks(f, top, density = 0.2, seed = 5) {
    const col = Math.floor(f.u);
    const h = hash2(col, 0, seed);
    if (h > density) return;
    const len = 5 + hash2(col, 1, seed) * 18;
    const dv = top - f.v;
    if (dv < 0 || dv > len) return;
    const t = 1 - dv / len;
    const n = valueNoise(f.u * 0.5, f.v * 0.18, seed);
    if (t * (0.55 + n * 0.6) > 0.42) {
      f.mat = M.RUST;
      f.alb = 0.4 + t * 0.3;
    }
  }

  /** Dirt / grime accumulation near the bottom of a wall face. */
  function grime(f, height = 14, seed = 7) {
    if (f.v > height) return;
    const t = 1 - f.v / height;
    const n = fbm(f.u * 0.18, f.v * 0.3, seed, 3);
    f.alb *= 1 - t * 0.45 * (0.5 + n);
  }

  /** Rivet rows along a seam: bright head, dark shadow below. */
  function rivets(f, uSeam, period, offset) {
    const du = f.u - uSeam;
    if (du < -1.5 || du > 1.5) return;
    const m = (((f.v - offset) % period) + period) % period;
    if (m < 1 && Math.abs(du) < 1) f.alb += 0.3;
    else if (m >= 1 && m < 2 && Math.abs(du) < 1) f.alb -= 0.2;
  }

  /** Hazard stripes (amber / black), diagonal in face space, with paint wear. */
  function hazard(f, period = 6, seed = 11) {
    const s = (((f.u + f.v) % period) + period) % period < period / 2;
    const wear = fbm(f.u * 0.3, f.v * 0.3, seed, 2);
    if (wear > 0.68) {
      f.mat = M.STEEL;
      f.alb = 0.45;
    }
    f.mat = M.HAZARD;
    f.alb = s ? 0.92 : 0.18;
  }

  /** Stencilled text on a wall face. Returns true if the pixel belongs to a glyph. */
  function stencil(f, text, u0, vTop) {
    const slope = f.tag === FACE.RIGHT ? -1 : 1;
    return faceTextPixel(text, f.u, f.v, u0, vTop, slope);
  }

  /** Horizontal slots / vents. */
  function vent(f, u0, v0, w, h, pitch = 2) {
    if (f.u < u0 || f.u > u0 + w || f.v < v0 || f.v > v0 + h) return false;
    const inner = f.u > u0 + 1 && f.u < u0 + w - 1 && f.v > v0 + 0.5 && f.v < v0 + h - 0.5;
    if (!inner) {
      f.alb -= 0.12;
      return true;
    }
    const slot = Math.floor(f.v - v0) % pitch === 0;
    f.alb = slot ? 0.1 : f.alb - 0.05;
    return true;
  }

  /** Rectangle test in face space. */
  function inRect(f, u0, v0, w, h) {
    return f.u >= u0 && f.u < u0 + w && f.v >= v0 && f.v < v0 + h;
  }

  /* ------------------------------------------------------------------
   * Room kit (art/kit.ts, the parts this game uses): light helpers,
   * wall and floor materials, a room shell with openings, a few props.
   * ------------------------------------------------------------------ */

  const surfaceFor = (boxes, pad = 2) => Surface.forBoxes(boxes, pad);

  // ---------------------------------------------------------------------------
  // Lighting helpers
  // ---------------------------------------------------------------------------

  function lamp(x, y, z, radius, intensity, hue = "neutral", extra = {}) {
    return { x, y, z, radius, intensity, hue, wrap: 0.35, ...extra };
  }

  /** Spotlight pointing along (dx, dy, dz) (normalised here). */
  function spot(x, y, z, dir, radius, intensity, hue, inner = 0.85, outer = 0.6) {
    const l = Math.hypot(...dir) || 1;
    return {
      x,
      y,
      z,
      radius,
      intensity,
      hue,
      wrap: 0.2,
      spot: { dx: dir[0] / l, dy: dir[1] / l, dz: dir[2] / l, inner, outer },
    };
  }

  function lighting(id, ambient, lights, extra = {}) {
    return { id, ambient, lights, occluders: [], tintGain: 0.7, ...extra };
  }

  // ---------------------------------------------------------------------------
  // Material shaders
  // ---------------------------------------------------------------------------

  /** Worn concrete with expansion joints, oil stains and scuffing paths. */
  function concrete(f, seed = 1, joint = 48) {
    f.mat = M.STEEL_DARK;
    const n = fbm(f.x * 0.05, f.y * 0.05, seed, 3);
    f.alb = 0.5 + (n - 0.5) * 0.18 + (hash2(Math.floor(f.x), Math.floor(f.y), seed) - 0.5) * 0.05;
    if (seam(f.x, joint, 0.8) || seam(f.y, joint, 0.8)) f.alb -= 0.16;
    const stain = valueNoise(f.x * 0.03 + 7, f.y * 0.03, seed + 3);
    if (stain > 0.74) f.alb -= (stain - 0.74) * 0.9;
  }

  /** Riveted steel floor plates with a checker tread. */
  function plates(f, size = 32, seed = 2, base = 0.5) {
    steel(f, base, seed);
    const px = ((f.x % size) + size) % size;
    const py = ((f.y % size) + size) % size;
    if (px < 1 || py < 1) {
      f.alb = 0.24;
      return;
    }
    if (px > size - 1 || py > size - 1) f.alb += 0.12;
    const d = ((Math.floor(f.x / 3) + Math.floor(f.y / 3)) % 2) * 0.04;
    f.alb += d + (hash2(Math.floor(f.x / size), Math.floor(f.y / size), seed) - 0.5) * 0.07;
    if (
      (px > 2.5 && px < 3.5 && py < 3.5 && py > 2.5) ||
      (px > size - 3.5 && px < size - 2.5 && py > size - 3.5 && py < size - 2.5)
    )
      f.alb += 0.25;
  }

  /** Old test-chamber cladding: big pale panels (cold ramp), dark seams, soft grime. */
  function cladding(f, panelW = 32, panelH = 32, seed = 3, base = 0.62) {
    f.mat = M.COLD;
    const pu = ((f.u % panelW) + panelW) % panelW;
    const pv = ((f.v % panelH) + panelH) % panelH;
    f.alb =
      base +
      (fbm(f.u * 0.04, f.v * 0.04, seed, 2) - 0.5) * 0.1 +
      (hash2(Math.floor(f.u / panelW), Math.floor(f.v / panelH), seed) - 0.5) * 0.06;
    if (pu < 1 || pv < 1) f.alb = 0.18;
    else if (pu < 2 || pv < 2) f.alb -= 0.1;
    else if (pu > panelW - 1 || pv > panelH - 1) f.alb += 0.08;
    grime(f, 18, seed + 9);
  }

  /** Dark steel wall panels with a dado rail and rust where water ran. */
  function panels(f, opts = {}) {
    const w = opts.w ?? 32;
    const seed = opts.seed ?? 4;
    steel(f, opts.base ?? 0.48, seed);
    const pu = ((f.u % w) + w) % w;
    if (pu < 1) f.alb = 0.2;
    else if (pu < 2) f.alb += 0.1;
    rivets(f, Math.round(f.u / w) * w + 2.5, 6, 2);
    const dado = opts.dado ?? 30;
    if (Math.abs(f.v - dado) < 1.5) f.alb = f.v > dado ? 0.66 : 0.26;
    if (f.v < dado) {
      darkPaint(f, 0.36, seed + 1);
      if (seam(f.u, w, 1)) f.alb -= 0.12;
    }
    rustStreaks(f, opts.top ?? 200, opts.rust ?? 0.12, seed + 2);
    grime(f, 12, seed + 3);
  }

  /** A painted floor line (hazard edge or white guidance stripe) – returns true if painted. */
  function floorLine(f, kind, inside) {
    if (!inside) return false;
    const worn = fbm(f.x * 0.25, f.y * 0.25, 77, 2) > 0.72;
    if (worn) return false;
    if (kind === "hazard") hazard(f, 6, 78);
    else if (kind === "white") {
      f.mat = M.PAPER;
      f.alb = 0.82;
    } else {
      f.mat = M.HAZARD;
      f.alb = 0.86;
    }
    return true;
  }

  /** Wooden plank face (crates, benches). */
  function planks(f, seed = 5, plank = 6, base = 0.55) {
    f.mat = M.WOOD;
    const along = f.tag === FACE.TOP ? f.v : f.v;
    const k = Math.floor(along / plank);
    f.alb = base + (hash2(k, 3, seed) - 0.5) * 0.14 + (fbm(f.u * 0.3, k * 7.3, seed, 2) - 0.5) * 0.12;
    if (((along % plank) + plank) % plank < 0.8) f.alb -= 0.2;
  }

  /** Glass (cold, with a diagonal sheen); `wired` adds a wire grid. */
  function glass(f, wired = false, base = 0.25) {
    f.mat = M.COLD;
    f.alb = base;
    const sheen = (((f.u + f.v * 1.2) % 22) + 22) % 22;
    if (sheen < 2) f.alb += 0.35;
    else if (sheen < 3.2) f.alb += 0.15;
    if (wired && (seam(f.u, 4, 0.6) || seam(f.v, 4, 0.6))) f.alb = 0.4;
  }

  /** Stencil helper with a fallback colour. Returns true when painted. */
  function sign(f, text, u0, vTop, alb = 0.92, mat = M.PAPER) {
    if (!stencil(f, text, u0, vTop)) return false;
    f.mat = mat;
    f.alb = alb;
    return true;
  }

  /** Edge trim around a face (dark rim, light inner bevel). */
  function rim(f, w = 1, dark = 0.18) {
    if (f.u < w || f.v < w || f.u > f.w - w || f.v > f.h - w) {
      f.alb = dark;
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // Shell: floor + back wall + left wall with openings
  // ---------------------------------------------------------------------------

  function inOpening(o, a, z) {
    if (o.round) {
      const c = (o.a0 + o.a1) / 2;
      const r = (o.a1 - o.a0) / 2;
      const cz = (o.z0 + o.z1) / 2;
      return Math.hypot(a - c, z - cz) < r;
    }
    if (!(a > o.a0 && a < o.a1 && z > o.z0 && z < o.z1)) return false;
    if (!o.arch) return true;
    const r = (o.a1 - o.a0) / 2;
    return z <= o.z1 - r || Math.hypot(a - o.a0 - r, z - (o.z1 - r)) < r;
  }

  const corridor = (f) => {
    darkPaint(f, 0.16, 901);
    f.alb *= 0.6 + Math.min(1, f.v / 40) * 0.4;
    return true;
  };

  const revealShader = (f) => {
    darkPaint(f, 0.34, 902);
    bevel(f, 0.2);
    return true;
  };

  function buildShell(spec) {
    const { L, W, H } = spec;
    const T = spec.thick ?? 8;
    const z0 = spec.z0 ?? 0;
    const ops = spec.openings ?? [];
    const s = surfaceFor([[-T - 2, -T - 2, z0 - 8, L + 2, W + 2, H + 2], ...(spec.extent ?? [])]);
    const back = ops.filter((o) => o.wall === "back");
    const left = ops.filter((o) => o.wall === "left");
    s.box(0, 0, z0 - 6, L, W, z0, spec.floor, 1);
    s.box(-T, 0, z0 - 6, L, W, z0, (f) => (darkPaint(f, 0.22, 903), true), 6);
    // Back wall (+y face at y = 0): u = x, v = z.
    s.box(
      0,
      -T,
      z0,
      L,
      0,
      H,
      (f) => {
        for (const o of back) if (inOpening(o, f.x, f.z)) return false;
        return spec.back(f);
      },
      2,
    );
    // Left wall (+x face at x = 0): u = W − y, v = z.
    s.box(
      -T,
      0,
      z0,
      0,
      W,
      H,
      (f) => {
        for (const o of left) if (inOpening(o, f.y, f.z)) return false;
        return spec.left(f);
      },
      4,
    );
    // Wall tops and the corner post.
    const top = (f) => (darkPaint(f, 0.3, 904), bevel(f, 0.3), true);
    s.box(-T, 0, z0, 0, W, H, top, 1);
    s.box(0, -T, z0, L, 0, H, top, 1);
    s.box(-T, -T, z0, 0, 0, H, (f) => (darkPaint(f, 0.3, 905), true), 1);
    // Openings: reveals and what lies beyond.
    for (const o of ops) {
      const d = o.depth ?? T;
      if (o.round) {
        if (!o.open) {
          const c = (o.a0 + o.a1) / 2;
          const r = (o.a1 - o.a0) / 2;
          const cz = (o.z0 + o.z1) / 2;
          if (o.wall === "back")
            s.quad(
              { x: c - r, y: -d, z: cz - r },
              { x: 2 * r, y: 0, z: 0 },
              { x: 0, y: 0, z: 2 * r },
              o.inner ?? corridor,
              FACE.LEFT,
            );
          else
            s.quad(
              { x: -d, y: c + r, z: cz - r },
              { x: 0, y: -2 * r, z: 0 },
              { x: 0, y: 0, z: 2 * r },
              o.inner ?? corridor,
              FACE.RIGHT,
            );
        }
        continue;
      }
      const w = o.a1 - o.a0;
      const rise = o.arch ? w / 2 : 0;
      const h = o.z1 - o.z0 - rise;
      // The curved part of an arch's reveal, as far as it faces us.
      for (let k = 0; k < (o.arch ? 6 : 0); k++) {
        const at = (i) => [
          o.a0 + rise * (1 - Math.cos((i * Math.PI) / 24)),
          o.z1 - rise + rise * Math.sin((i * Math.PI) / 24),
        ];
        const [p, q] = at(k);
        const [p2, q2] = at(k + 1);
        if (o.wall === "back")
          s.quad({ x: p, y: 0, z: q }, { x: 0, y: -d, z: 0 }, { x: p2 - p, y: 0, z: q2 - q }, revealShader, FACE.RIGHT);
        else
          s.quad({ x: 0, y: p, z: q }, { x: -d, y: 0, z: 0 }, { x: 0, y: p2 - p, z: q2 - q }, revealShader, FACE.LEFT);
      }
      const full = h + rise;
      if (o.wall === "back") {
        // Visible jamb faces +x at x = a0; floor of the reveal; backdrop.
        s.quad({ x: o.a0, y: 0, z: o.z0 }, { x: 0, y: -d, z: 0 }, { x: 0, y: 0, z: h }, revealShader, FACE.RIGHT);
        if (o.z0 <= z0 + 0.01)
          s.box(o.a0, -d, z0 - 1, o.a1, 0, z0, (f) => (steel(f, 0.4, 906), seam(f.u, 8, 1) && (f.alb -= 0.1), true), 1);
        else s.box(o.a0, -d, o.z0 - 1, o.a1, 0, o.z0, revealShader, 1);
        if (!o.open)
          s.quad(
            { x: o.a0, y: -d, z: o.z0 },
            { x: w, y: 0, z: 0 },
            { x: 0, y: 0, z: full },
            o.inner ?? corridor,
            FACE.LEFT,
          );
        if (o.sill) s.box(o.a0, 0, z0, o.a1, 3, z0 + 0.4, (f) => (hazard(f, 6, 907), true), 1);
      } else {
        s.quad({ x: 0, y: o.a0, z: o.z0 }, { x: -d, y: 0, z: 0 }, { x: 0, y: 0, z: h }, revealShader, FACE.LEFT);
        if (o.z0 <= z0 + 0.01)
          s.box(-d, o.a0, z0 - 1, 0, o.a1, z0, (f) => (steel(f, 0.4, 908), seam(f.v, 8, 1) && (f.alb -= 0.1), true), 1);
        else s.box(-d, o.a0, o.z0 - 1, 0, o.a1, o.z0, revealShader, 1);
        if (!o.open)
          s.quad(
            { x: -d, y: o.a1, z: o.z0 },
            { x: 0, y: -w, z: 0 },
            { x: 0, y: 0, z: full },
            o.inner ?? corridor,
            FACE.RIGHT,
          );
        if (o.sill) s.box(0, o.a0, z0, 3, o.a1, z0 + 0.4, (f) => (hazard(f, 6, 909), true), 1);
      }
    }
    return s;
  }

  /** Hazard / label frame painted around an opening on a wall face (call from wall shaders). */
  function doorFrame(f, a, z, o, label, labelU) {
    const pad = 3;
    if (a > o.a0 - pad && a < o.a1 + pad && z < o.h + pad) {
      hazard(f, 6, 911);
      if (Math.abs(a - (o.a0 - pad)) < 0.6 || Math.abs(a - (o.a1 + pad)) < 0.6 || Math.abs(z - o.h - pad) < 0.6)
        f.alb = 0.18;
      return true;
    }
    if (label && z > o.h + pad + 2 && z < o.h + pad + 10) {
      if (z > o.h + pad + 2.5 && z < o.h + pad + 9.5) {
        steel(f, 0.6, 912);
        if (sign(f, label, labelU ?? o.a0, o.h + pad + 8)) return true;
      }
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // Masking: geometry drawn only to hide what is behind it, then cut away
  // ---------------------------------------------------------------------------

  const MASK = 63;
  /** Shader for occluders that should hide pixels behind them and then vanish. */
  const maskShader = (f) => {
    f.mat = MASK;
    f.alb = 0;
    return true;
  };

  /** Removes mask pixels (call after building, before baking). */
  function clearMask(s) {
    for (let i = 0; i < s.mat.length; i++) if (s.mat[i] === MASK) s.mat[i] = 0;
  }

  // ---------------------------------------------------------------------------
  // Generic props
  // ---------------------------------------------------------------------------

  /** Wooden shipping crate with framed edges and an optional stencil. */
  function crate(s, b, seed = 21, label) {
    const [x0, y0, z0, x1, y1, z1] = b;
    s.box(x0, y0, z0, x1, y1, z1, (f) => {
      planks(f, seed, 6, 0.52);
      const edge = f.u < 2 || f.v < 2 || f.u > f.w - 2 || f.v > f.h - 2;
      if (edge) {
        f.mat = M.WOOD;
        f.alb = 0.4;
        if (f.u < 0.8 || f.v < 0.8) f.alb = 0.25;
      }
      if (f.tag !== FACE.TOP && !edge && Math.abs(f.u - f.v * (f.w / f.h)) < 1.2) f.alb = 0.4;
      if (label && f.tag === FACE.LEFT && stencil(f, label, 4, f.h - 4)) {
        f.mat = M.STEEL_DARK;
        f.alb = 0.2;
      }
      bevel(f, 0.15);
      return true;
    });
  }

  /** Cardboard box with tape. */
  function cardboard(s, b, seed = 22) {
    const [x0, y0, z0, x1, y1, z1] = b;
    s.box(x0, y0, z0, x1, y1, z1, (f) => {
      f.mat = M.WOOD;
      f.alb = 0.66 + (fbm(f.u * 0.2, f.v * 0.2, seed, 2) - 0.5) * 0.1;
      if (f.tag === FACE.TOP) {
        if (Math.abs(f.v - f.h / 2) < 1.2) f.alb = 0.8;
        if (Math.abs(f.v - f.h / 2) < 0.4) f.alb = 0.4;
      } else if (f.v > f.h - 3 && Math.abs(f.u - f.w / 2) < 2) f.alb = 0.8;
      bevel(f, 0.12);
      return true;
    });
  }

  /** Signed heart field in [-1, 1]² (negative inside). v points up. */
  function heartField(u, v) {
    const x = u;
    const y = v + 0.25;
    const a = x * x + y * y - 0.42;
    return a * a * a - x * x * y * y * y;
  }

  /** Simple table: top slab and four legs. */
  function table(s, b, top, legs) {
    const [x0, y0, z0, x1, y1, z1] = b;
    const leg = legs ?? ((f) => (darkPaint(f, 0.36, 41), bevel(f, 0.2), true));
    for (const [lx, ly] of [
      [x0 + 1, y0 + 1],
      [x1 - 3, y0 + 1],
      [x0 + 1, y1 - 3],
      [x1 - 3, y1 - 3],
    ])
      s.box(lx, ly, z0, lx + 2, ly + 2, z1 - 2, leg);
    s.box(x0, y0, z1 - 2, x1, y1, z1, top);
  }

  /** Wall-mounted lamp strip (emissive when lit by its own light). */
  function wallLampPixel(f, on) {
    f.mat = on ? M.AMBER_FLAT : M.STEEL;
    f.alb = on ? 1 : 0.4;
  }

  /** A run of pipe with brackets every `step`, along x or y. */
  function pipeShader(base, seed) {
    return (f) => {
      steel(f, base, seed);
      if (f.tag === TAG.PIPE && seam(f.u, 24, 1.2)) f.alb += 0.14;
      return true;
    };
  }

  /* ------------------------------------------------------------------
   * Face mapping (after art/overlay.ts): which pixels of a baked surface
   * belong to a flat face, and where on that face each one sits. Lets a
   * small raster (a screen, a poster, a sign) be redrawn at any time
   * exactly over the pixels the face owns, in perspective and behind
   * whatever stands in front of it.
   * ------------------------------------------------------------------ */
  function faceMap(surf, O, U, V, fw, fh, filter) {
    const uu = U.x * U.x + U.y * U.y + U.z * U.z;
    const vv = V.x * V.x + V.y * V.y + V.z * V.z;
    const src = [];
    const dst = [];
    for (let i = 0; i < surf.w * surf.h; i++) {
      const m = surf.mat[i];
      if (!m || (filter && !filter(m))) continue;
      const px = surf.pos[i * 3] - O.x;
      const py = surf.pos[i * 3 + 1] - O.y;
      const pz = surf.pos[i * 3 + 2] - O.z;
      const a = (px * U.x + py * U.y + pz * U.z) / uu;
      const b = (px * V.x + py * V.y + pz * V.z) / vv;
      if (a < -0.02 || a > 1.02 || b < -0.02 || b > 1.02) continue;
      const ex = px - a * U.x - b * V.x;
      const ey = py - a * U.y - b * V.y;
      const ez = pz - a * U.z - b * V.z;
      if (ex * ex + ey * ey + ez * ez > 0.5) continue;
      const fx = Math.min(fw - 1, Math.max(0, Math.floor(a * fw)));
      const fy = Math.min(fh - 1, Math.max(0, fh - 1 - Math.floor(b * fh)));
      src.push(i);
      dst.push(fy * fw + fx);
    }
    return { src: Int32Array.from(src), dst: Int32Array.from(dst), fw: fw, fh: fh };
  }

  root.KA = {
    TILE: 16,
    PALETTE_HEX,
    PALETTE_RGB,
    PALETTE_U32,
    C,
    RAMP,
    hexOf,
    BAYER8,
    bayer,
    quantize,
    quantizeFlat,
    M,
    MATERIALS,
    GLYPH_W,
    GLYPH_H,
    ADVANCE,
    glyphBits,
    textWidth,
    textPixel,
    faceTextPixel,
    drawText,
    Surface,
    FACE,
    TAG,
    NO_EMI,
    shade,
    lightLevelAt,
    seam,
    bevel,
    steel,
    darkPaint,
    rustStreaks,
    grime,
    rivets,
    hazard,
    stencil,
    vent,
    inRect,
    faceMap,
    surfaceFor,
    lamp,
    spot,
    lighting,
    concrete,
    plates,
    cladding,
    panels,
    floorLine,
    planks,
    glass,
    sign,
    rim,
    buildShell,
    doorFrame,
    maskShader,
    clearMask,
    crate,
    cardboard,
    heartField,
    table,
    wallLampPixel,
    pipeShader,
    mulberry32,
    hash2,
    hash3,
    valueNoise,
    fbm,
    clamp,
    smoothstep,
    lerp,
  };
})(typeof window !== "undefined" ? window : globalThis);
