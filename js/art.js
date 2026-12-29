/* =====================================================================
 * art.js — the small drawing kit of the title badge.
 *
 * logo.js draws the facility's badge onto a 320x180 backbuffer with
 * these: filled rectangles, a 5x5 heart and a chunky 3x5 bitmap font
 * that can be stretched into the tall display face of the badge. The
 * backbuffer is scaled up with smoothing off, so the pixels stay honest.
 *
 * (The room, the two units and the boards are drawn by iso.js,
 * actors.js, room.js and boards.js, in the look of Die
 * Kalibrierungsanlage III.)
 * ===================================================================== */
"use strict";

window.ART = (function () {
  const VIEW_W = 320;
  const VIEW_H = 180;

  /* ------------------------------------------------------------------
   * Drawing primitives
   * ------------------------------------------------------------------ */

  function rect(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x | 0, y | 0, Math.ceil(w), Math.ceil(h));
  }

  /** A 5x5 pixel heart, the game's punctuation mark. */
  function heart(ctx, x, y, s, color) {
    const rows = [".o.o.", "ooooo", "ooooo", ".ooo.", "..o.."];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        if (rows[r][c] === "o") rect(ctx, x + c * s, y + r * s, s, s, color);
      }
    }
  }

  /** Chunky 3x5 bitmap font, for text that has to live inside the art. */
  const GLYPHS = {
    "0": ["ooo", "o.o", "o.o", "o.o", "ooo"],
    "1": [".o.", "oo.", ".o.", ".o.", "ooo"],
    "2": ["ooo", "..o", "ooo", "o..", "ooo"],
    "3": ["ooo", "..o", "ooo", "..o", "ooo"],
    "4": ["o.o", "o.o", "ooo", "..o", "..o"],
    "5": ["ooo", "o..", "ooo", "..o", "ooo"],
    "6": ["ooo", "o..", "ooo", "o.o", "ooo"],
    "7": ["ooo", "..o", "..o", "..o", "..o"],
    "8": ["ooo", "o.o", "ooo", "o.o", "ooo"],
    "9": ["ooo", "o.o", "ooo", "..o", "ooo"],
    A: ["ooo", "o.o", "ooo", "o.o", "o.o"],
    B: ["oo.", "o.o", "oo.", "o.o", "oo."],
    C: ["ooo", "o..", "o..", "o..", "ooo"],
    D: ["oo.", "o.o", "o.o", "o.o", "oo."],
    E: ["ooo", "o..", "oo.", "o..", "ooo"],
    F: ["ooo", "o..", "oo.", "o..", "o.."],
    G: ["ooo", "o..", "o.o", "o.o", "ooo"],
    H: ["o.o", "o.o", "ooo", "o.o", "o.o"],
    I: ["ooo", ".o.", ".o.", ".o.", "ooo"],
    J: ["..o", "..o", "..o", "o.o", "ooo"],
    K: ["o.o", "o.o", "oo.", "o.o", "o.o"],
    L: ["o..", "o..", "o..", "o..", "ooo"],
    M: ["o.o", "ooo", "ooo", "o.o", "o.o"],
    N: ["oo.", "o.o", "o.o", "o.o", "o.o"],
    O: ["ooo", "o.o", "o.o", "o.o", "ooo"],
    P: ["ooo", "o.o", "ooo", "o..", "o.."],
    Q: ["ooo", "o.o", "o.o", "ooo", "..o"],
    R: ["ooo", "o.o", "oo.", "o.o", "o.o"],
    S: ["ooo", "o..", "ooo", "..o", "ooo"],
    T: ["ooo", ".o.", ".o.", ".o.", ".o."],
    U: ["o.o", "o.o", "o.o", "o.o", "ooo"],
    V: ["o.o", "o.o", "o.o", "o.o", ".o."],
    W: ["o.o", "o.o", "ooo", "ooo", "o.o"],
    X: ["o.o", "o.o", ".o.", "o.o", "o.o"],
    Y: ["o.o", "o.o", ".o.", ".o.", ".o."],
    Z: ["ooo", "..o", ".o.", "o..", "ooo"],
    "°": ["oo.", "o.o", "oo.", "...", "..."],
    ".": ["...", "...", "...", "...", ".o."],
    ",": ["...", "...", "...", ".o.", "o.."],
    "-": ["...", "...", "ooo", "...", "..."],
    "!": [".o.", ".o.", ".o.", "...", ".o."],
    "?": ["ooo", "..o", ".oo", "...", ".o."],
    "'": [".o.", ".o.", "...", "...", "..."],
    "&": ["oo.", "oo.", "ooo", "o.o", "ooo"],
    "*": ["o.o", ".o.", "ooo", ".o.", "o.o"],
    ":": ["...", ".o.", "...", ".o.", "..."],
    "/": ["..o", "..o", ".o.", "o..", "o.."],
    "%": ["o.o", "..o", ".o.", "o..", "o.o"],
    "(": [".o.", "o..", "o..", "o..", ".o."],
    ")": [".o.", "..o", "..o", "..o", ".o."],
    "#": ["o.o", "ooo", "o.o", "ooo", "o.o"],
    "+": ["...", ".o.", "ooo", ".o.", "..."],
    "=": ["...", "ooo", "...", "ooo", "..."],
    "_": ["...", "...", "...", "...", "ooo"],
    "\"": ["o.o", "o.o", "...", "...", "..."],
    ">": ["o..", ".o.", "..o", ".o.", "o.."],
    "<": ["..o", ".o.", "o..", ".o.", "..o"],
    "\u2592": ["o.o", ".o.", "o.o", ".o.", "o.o"],
    " ": ["...", "...", "...", "...", "..."]
  };

  /* German needs three more letters than the face has room for: the
   * umlauts reuse their vowel and put two dots in the row above, and
   * sharp s is set as SS, the way signage does it in capitals. */
  const UMLAUT = { "\u00c4": "A", "\u00d6": "O", "\u00dc": "U" };
  const ALIAS = { "\u00bb": "\"", "\u00ab": "\"", "\u201e": "\"", "\u201c": "\"",
                  "\u2014": "-", "\u2013": "-", "\u2026": "." };
  const norm = (str) => String(str).toUpperCase().replace(/\u00df|\u1e9e/g, "SS")
    .replace(/[\u00bb\u00ab\u201e\u201c\u2014\u2013\u2026]/g, (c) => ALIAS[c]);

  function glyph(ch) {
    return GLYPHS[UMLAUT[ch] || ch] || GLYPHS["?"];
  }

  function text(ctx, str, x, y, s, color) {
    let cx = x;
    const up = norm(str);
    for (let i = 0; i < up.length; i++) {
      const g = glyph(up[i]);
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 3; c++) {
          if (g[r][c] === "o") rect(ctx, cx + c * s, y + r * s, s, s, color);
        }
      }
      if (UMLAUT[up[i]]) {
        rect(ctx, cx, y - s - 1, s, s, color);
        rect(ctx, cx + 2 * s, y - s - 1, s, s, color);
      }
      cx += 4 * s;
    }
    return cx - x;
  }

  function textWidth(str, s) {
    return norm(str).length * 4 * s - s;
  }

  /**
   * The same font with independent horizontal and vertical scale and a
   * custom advance, which is what turns the 3x5 face into the tall
   * condensed display lettering the Kalibrierungsanlage badge is set in.
   * `adv` is the per-character step; make it smaller than 3*sx+sx to
   * tighten the tracking.
   */
  function stamp(ctx, str, x, y, sx, sy, adv, color) {
    const up = norm(str);
    for (let i = 0; i < up.length; i++) {
      const g = glyph(up[i]);
      const gx = x + i * adv;
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 3; c++) {
          if (g[r][c] === "o") rect(ctx, gx + c * sx, y + r * sy, sx, sy, color);
        }
      }
    }
  }

  function stampWidth(str, sx, adv) {
    return Math.max(0, norm(str).length * adv - (adv - 3 * sx));
  }

  return {
    VIEW_W: VIEW_W,
    VIEW_H: VIEW_H,
    rect: rect,
    heart: heart,
    text: text,
    textWidth: textWidth,
    stamp: stamp,
    stampWidth: stampWidth
  };
})();
