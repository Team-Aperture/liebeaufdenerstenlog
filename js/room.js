/* =====================================================================
 * room.js — LOGZENTRALE 7C, the one room this game happens in.
 *
 * Geometry, materials and light only; no story and no DOM. The room is
 * modelled in world units (one floor tile = 16) from the primitives in
 * iso.js, lit afterwards, and comes out as palette indices plus a depth
 * value per pixel, so the two units can walk behind the furniture.
 *
 *            back wall (y = 0)  ->  LOG 7C · neon heart · site plan · door
 *   corner *
 *            left wall (x = 0)  ->  patch panel · chart · lockers
 *
 * On the floor runs the measuring line: where each unit has to stand at
 * three, two, one and no metres from the other.
 *
 * Things that change during the story are not baked. They are small
 * rasters ("faces": the LOG's screen, the patch panel, the chart, the
 * site plan, the beacon) that the stage redraws over exactly the pixels
 * the face owns.
 * ===================================================================== */
"use strict";

(function (root) {
  const K = root.KA;
  const M = K.M, C = K.C, FACE = K.FACE, TAG = K.TAG;

  /* ------------------------------------------------------------------
   * Layout (world units)
   * ------------------------------------------------------------------ */
  const L = 144, W = 112, H = 58;
  const WU_PER_M = 17.3;                 // R-3MI is 38 px and 2.20 m tall

  /** Centre of the measuring line and half-distances along it. */
  const LINE = { cx: 78, cy: 72, half: { 3: 18, 2: 12, 1: 6, 0: 3.3 } };

  const BOX = {
    log:     [10, 0, 0, 52, 15, 44],
    desk:    [14, 15, 0, 48, 21, 15],          // the LOG's little console
    heart:   [55, 0, 26, 67, 1, 42],
    map:     [70, 0, 17, 108, 1.5, 47],
    door:    [114, -8, 0, 136, 0, 40],
    panel:   [0, 7, 14, 1.5, 43, 50],
    chart:   [0, 52, 12, 1.5, 86, 50],
    lockerR: [0, 90, 0, 11, 100, 44],
    lockerV: [0, 100, 0, 11, 110, 44],
    clock:   [0, 94, 47, 1, 106, 57],
    table:   [20, 56, 0, 36, 72, 13],
    plant:   [122, 92, 0, 136, 106, 26],
    tins:    [1, 91, 44, 10, 109, 50],
    sign:    [18, 0, 49, 132, 1, 57],
    crt:     [16, 15, 21, 40, 15, 39],
    lamp:    [46, 4, 44, 50, 8, 50],
    line:    [LINE.cx - 22, LINE.cy - 22, 0, LINE.cx + 22, LINE.cy + 22, 1]
  };

  /** Where a unit stands for a given distance in metres (3, 2, 1, 0). */
  function anchors(dist) {
    const t = LINE.half[dist] != null ? LINE.half[dist] : LINE.half[3];
    return {
      vtgm: { x: LINE.cx - t, y: LINE.cy + t, face: "se" },
      r3mi: { x: LINE.cx + t, y: LINE.cy - t, face: "sw" }
    };
  }

  const MOTTO_A = "TESTEN. MESSEN. ";
  const MOTTO_B = "VERLIEBEN";
  const HEART5 = [".#.#.", "#####", "#####", ".###.", "..#.."];

  /* ------------------------------------------------------------------
   * Shaders
   * ------------------------------------------------------------------ */
  const paper = (f, alb) => { f.mat = M.PAPER; f.alb = alb; };

  function floorShader(f) {
    K.plates(f, 16, 301, 0.46);
    // a worn walking path from the door to the line
    const worn = K.fbm(f.x * 0.05, f.y * 0.05, 302, 3);
    if (worn > 0.6) f.alb += (worn - 0.6) * 0.3;
    // the measuring line: along (1,-1), through the centre
    const dx = f.x - LINE.cx, dy = f.y - LINE.cy;
    const across = (dx + dy) * Math.SQRT1_2;
    const along = (dx - dy) * Math.SQRT1_2;
    const end = LINE.half[3] * Math.SQRT2 + 3;
    if (Math.abs(along) < end) {
      const wear = K.fbm(f.x * 0.3, f.y * 0.3, 303, 2) > 0.74;
      if (Math.abs(across) < 0.9 && !wear) { f.mat = M.HAZARD; f.alb = 0.92; }
      // ticks at 3, 2 and 1 metres on either side, and one in the middle
      for (const d of [3, 2, 1]) {
        const s = LINE.half[d] * Math.SQRT2;
        if (Math.abs(Math.abs(along) - s) < 0.7 && Math.abs(across) < 4 - (3 - d) * 0.7 && !wear) { f.mat = M.HAZARD; f.alb = 0.92; }
      }
    }
    // standing rings at the three-metre marks: red for V-TGM, green for R-3MI
    for (const [who, mat] of [["vtgm", M.RED_PAINT], ["r3mi", M.GREEN_PAINT]]) {
      const a = anchors(3)[who];
      const r = Math.hypot(f.x - a.x, f.y - a.y);
      if (r > 5.2 && r < 6.6 && K.fbm(f.x * 0.4, f.y * 0.4, 304, 2) < 0.7) { f.mat = mat; f.alb = 0.8; }
    }
    // somebody has painted a small heart where zero metres would be
    const hu = ((f.x - f.y) - (LINE.cx - LINE.cy)) / 4.6;
    const hv = -(((f.x + f.y) - (LINE.cx + LINE.cy))) / 4.6;
    if (K.heartField(hu, hv + 0.15) < 0) { f.mat = M.PINK_FLAT; f.alb = 0.62; }
    return true;
  }

  /** Pale cladding with a dark dado, like every corridor in the building. */
  function wall(f, seed) {
    K.cladding(f, 24, 29, seed, 0.6);
    if (f.v < 9) { K.darkPaint(f, 0.34, seed + 1); if (K.seam(f.u, 24, 1)) f.alb -= 0.1; }
    else if (f.v < 10.2) { f.mat = M.STEEL; f.alb = 0.7; }
  }

  /* Lettering on the walls. The house font is three pixels wide, in which M
   * and W read as H; on signs that name things those two get five. */
  const WIDE = {
    M: ["#...#", "##.##", "#.#.#", "#...#", "#...#"],
    W: ["#...#", "#...#", "#.#.#", "##.##", "#...#"]
  };
  const glyphW = (ch) => (WIDE[ch] ? 5 : 3);
  function letterWidth(text) {
    let w = 0;
    for (let i = 0; i < text.length; i++) w += glyphW(text[i]) + 1;
    return Math.max(0, w - 1);
  }
  /** Is this fragment ink of `text`, written upright along the wall from (u0, vTop)? */
  function lettering(f, text, u0, vTop) {
    const slope = f.tag === FACE.RIGHT ? -1 : 1;
    let du = f.u - u0;
    if (du < 0) return false;
    for (let i = 0; i < text.length; i++) {
      const gw = glyphW(text[i]);
      if (du < gw + 1) {
        const gx = Math.floor(du);
        if (gx >= gw) return false;
        const ly = Math.floor(vTop - f.v + slope * 0.5 * du + 0.5);
        if (ly < 0 || ly >= 5) return false;
        const wide = WIDE[text[i]];
        return wide ? wide[ly][gx] === "#" : K.glyphBits(text[i])[ly * 3 + gx] === 1;
      }
      du -= gw + 1;
    }
    return false;
  }

  /** A small engraved plate with a word on it. */
  function plate(f, text, u0, v0) {
    const w = letterWidth(text) + 3;
    if (!K.inRect(f, u0, v0, w, 8)) return false;
    K.steel(f, 0.34, 330);
    if (f.v < v0 + 0.8 || f.v > v0 + 7.2) f.alb = 0.22;
    if (lettering(f, text, u0 + 1.5, v0 + 6.5)) { f.mat = M.PAPER; f.alb = 0.95; }
    return true;
  }

  function backShader(f) {
    const b = BOX.sign;
    // the motto: a steel strip along the top. The last word has been repainted.
    if (f.v >= b[2] && f.v <= b[5] && f.u >= b[0] && f.u <= b[3]) {
      K.steel(f, 0.3, 310);
      if (f.v < b[2] + 0.8 || f.v > b[5] - 0.8 || f.u < b[0] + 1 || f.u > b[3] - 1) f.alb = 0.18;
      const u0 = b[0] + 3, vTop = b[5] - 1.6;
      if (lettering(f, MOTTO_A, u0, vTop)) { f.mat = M.PAPER; f.alb = 0.9; return true; }
      const ub = u0 + letterWidth(MOTTO_A) + 1;
      if (lettering(f, MOTTO_B, ub, vTop)) { f.mat = M.PINK_FLAT; f.alb = 0.86; return true; }
      // VERBESSERN had ten letters, VERLIEBEN has nine. The tenth became a heart.
      const du = f.u - (ub + letterWidth(MOTTO_B) + 2);
      if (du >= 0 && du < 5) {
        const gx = Math.floor(du), ly = Math.floor(vTop - f.v + 0.5 * du + 0.5);
        if (ly >= 0 && ly < 5 && HEART5[ly][gx] === "#") { f.mat = M.PINK_FLAT; f.alb = 0.86; }
      }
      return true;
    }
    if (plate(f, "LOG 7C", 21, 45.5)) return true;
    // door frame
    const d = BOX.door;
    if (f.u > d[0] - 3 && f.u < d[3] + 3 && f.v < d[5] + 3) {
      K.hazard(f, 6, 311);
      if (Math.abs(f.u - (d[0] - 3)) < 0.7 || Math.abs(f.u - (d[3] + 3)) < 0.7 || Math.abs(f.v - d[5] - 3) < 0.7) f.alb = 0.18;
      return true;
    }
    wall(f, 312);
    return true;
  }

  function leftShader(f) {
    if (plate(f, "STECKFELD", W - BOX.panel[4] + 2, 51)) return true;
    if (plate(f, "WER IST WER", W - BOX.chart[4] - 6, 51)) return true;
    wall(f, 320);
    return true;
  }

  /** What is seen through the door: a corridor that goes on. */
  function corridor(f) {
    K.darkPaint(f, 0.16, 340);
    f.alb *= 0.55 + Math.min(1, f.v / 40) * 0.5;
    if (f.v > 30 && f.v < 33 && f.u > 6 && f.u < 16) { f.mat = M.GREEN_FLAT; f.alb = 0.5; }   // an exit sign, far away
    return true;
  }

  /* ------------------------------------------------------------------
   * Props
   * ------------------------------------------------------------------ */
  function logCabinet(s) {
    const [x0, y0, z0, x1, y1, z1] = BOX.log;
    s.box(x0, y0, z0, x1, y1, z1, (f) => {
      K.darkPaint(f, 0.52, 350);
      K.bevel(f, 0.24);
      if (f.tag === FACE.LEFT) {
        // screen bezel
        const c = BOX.crt;
        const u0 = c[0] - x0, u1 = c[3] - x0, v0 = c[2], v1 = c[5];
        if (f.u > u0 - 2 && f.u < u1 + 2 && f.v > v0 - 2 && f.v < v1 + 2) {
          f.mat = M.STEEL_DARK; f.alb = 0.22;
          if (f.u >= u0 && f.u <= u1 && f.v >= v0 && f.v <= v1) { f.mat = M.GLASS; f.alb = 0.34; }
          return true;
        }
        // paper slot with a strip hanging out of it
        if (f.v > 16.2 && f.v < 18 && f.u > 9 && f.u < 27) { f.alb = 0.1; return true; }
        if (f.u > 11 && f.u < 25 && f.v > 6.5 && f.v <= 16.2) {
          paper(f, 0.94);
          if (Math.floor(f.v) % 3 === 0 && f.u > 12.5 && f.u < 23.5 - ((Math.floor(f.v) * 5) % 4)) f.alb = 0.5;
          return true;
        }
        // tape reels, because a log has to be kept on something
        for (const cu of [31.5, 37.5]) {
          const r = Math.hypot(f.u - cu, f.v - 10.5);
          if (r < 2.6) { f.mat = M.STEEL; f.alb = r < 0.9 ? 0.2 : 0.62 + (Math.floor(Math.atan2(f.v - 10.5, f.u - cu) * 2) % 2 ? 0.1 : 0); return true; }
        }
        if (K.vent(f, 30, 16, 9, 3.6, 1.2)) return true;
        if (f.v < 3.2) f.alb -= 0.14;
      } else if (f.tag === FACE.RIGHT) {
        if (K.vent(f, 3, 26, 9, 12, 2)) return true;
        if (K.inRect(f, 3, 8, 9, 12)) { f.alb += 0.06; if (f.u < 3.8 || f.u > 11.2 || f.v < 8.8 || f.v > 19.2) f.alb -= 0.2; }
      }
      return true;
    });
    // console ledge with a keyboard and two buttons
    const d = BOX.desk;
    s.box(d[0], d[1], d[5] - 2, d[3], d[4], d[5], (f) => {
      K.steel(f, 0.5, 351); K.bevel(f, 0.25);
      if (f.tag === FACE.TOP) {
        if (f.u > 2 && f.u < 20 && f.v > 1.2 && f.v < 4.8) { f.mat = M.STEEL_DARK; f.alb = (Math.floor(f.u) + Math.floor(f.v)) % 2 ? 0.34 : 0.2; }
      }
      return true;
    });
    s.box(d[0] + 1, d[1], 0, d[0] + 3, d[4] - 1, d[5] - 2, (f) => (K.darkPaint(f, 0.3, 352), true));
    s.box(d[3] - 3, d[1], 0, d[3] - 1, d[4] - 1, d[5] - 2, (f) => (K.darkPaint(f, 0.3, 353), true));
    // the two buttons: green is the one that is asked for
    s.cylV(d[3] - 10, d[1] + 3, 1.5, d[5], d[5] + 1.4, (f) => { f.mat = M.GREEN_FLAT; f.alb = 0.75; f.emi = f.tag === TAG.CYL_TOP ? C.MINT : C.G2; return true; });
    s.cylV(d[3] - 5, d[1] + 3, 1.5, d[5], d[5] + 1.4, (f) => { f.mat = M.RED_FLAT; f.alb = 0.75; f.emi = f.tag === TAG.CYL_TOP ? C.RED : C.RED_D; return true; });
    // beacon on top
    const b = BOX.lamp;
    s.cylV((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, 2, z1, z1 + 1.2, (f) => (K.steel(f, 0.4, 354), true));
    s.cylV((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, 1.6, z1 + 1.2, z1 + 5, (f) => { f.mat = M.RED_FLAT; f.alb = 0.8; f.emi = C.RED; return true; });
  }

  /** A framed board standing a finger off the wall; its face is redrawn by the stage. */
  function board(s, b, wallSide, seed) {
    const [x0, y0, z0, x1, y1, z1] = b;
    s.box(x0, y0, z0, x1, y1, z1, (f) => {
      const face = wallSide === "back" ? f.tag === FACE.LEFT : f.tag === FACE.RIGHT;
      if (!face) { f.mat = M.WOOD; f.alb = 0.4; return true; }
      if (f.u < 1.3 || f.v < 1.3 || f.u > f.w - 1.3 || f.v > f.h - 1.3) { K.planks(f, seed, 6, 0.5); return true; }
      f.mat = M.PAPER_FLAT; f.alb = 0.78;
      return true;
    });
  }

  function neonHeart(s) {
    const b = BOX.heart;
    const cu = (b[0] + b[3]) / 2, cv = (b[2] + b[5]) / 2;
    s.quad({ x: b[0], y: 0.6, z: b[2] }, { x: b[3] - b[0], y: 0, z: 0 }, { x: 0, y: 0, z: b[5] - b[2] }, (f) => {
      const u = (f.x - cu) / 5.6, v = (f.z - cv) / 5.6;
      const d = K.heartField(u, v + 0.1);
      if (d < 0 && d > -0.09) { f.mat = M.PINK_FLAT; f.alb = 0.9; return true; }     // the tube
      if (Math.abs(f.x - cu) < 0.7 && f.z < cv - 4.2 && f.z > b[2] - 0) { f.mat = M.STEEL_DARK; f.alb = 0.3; return true; } // its cable
      return false;
    }, FACE.LEFT, 0.5);
  }

  function lockers(s) {
    for (const [b, seed] of [[BOX.lockerR, 360], [BOX.lockerV, 361]]) {
      const [x0, y0, z0, x1, y1, z1] = b;
      s.box(x0, y0, z0, x1, y1, z1, (f) => {
        f.mat = M.GREEN_PAINT;
        f.alb = 0.42 + (K.fbm(f.u * 0.2, f.v * 0.2, seed, 2) - 0.5) * 0.1;
        K.bevel(f, 0.2);
        if (f.tag === FACE.RIGHT) {
          if (f.u < 0.8 || f.u > f.w - 0.8) f.alb -= 0.16;
          if (K.vent(f, 2.2, 34, 5.6, 5, 1.6)) return true;
          // name plate: one green dot, one red
          if (K.inRect(f, 2.4, 27, 5.2, 3.4)) { f.mat = M.PAPER; f.alb = 0.86; if (K.inRect(f, 4.2, 28, 1.6, 1.6)) { f.mat = seed === 360 ? M.GREEN_FLAT : M.RED_FLAT; f.alb = 0.7; } return true; }
          if (K.inRect(f, 7.6, 20, 1.2, 4)) { f.mat = M.STEEL; f.alb = 0.8; }      // handle
        }
        return true;
      });
    }
    // three small containers on top, kept as evidence: a tube, a tiny one and a box with a label
    s.cylV(4, 94, 1.5, 44, 50, (f) => { f.mat = M.COLD; f.alb = f.tag === TAG.CYL_TOP ? 0.5 : 0.72; if (f.v > 4.6) { f.mat = M.RED_PAINT; f.alb = 0.7; } return true; });
    s.cylV(6, 100, 1.0, 44, 45.6, (f) => { f.mat = M.STEEL; f.alb = 0.8; return true; });
    s.box(2.5, 103.5, 44, 7.5, 108, 47.5, (f) => { f.mat = M.COPPER; f.alb = 0.5; K.bevel(f, 0.2); if (f.tag === FACE.RIGHT && Math.abs(f.u - 2.2) < 0.7 && Math.abs(f.v - 1.8) < 0.7) { f.mat = M.HAZARD; f.alb = 0.95; } return true; });
  }

  function clock(s) {
    const b = BOX.clock;
    const cy = (b[1] + b[4]) / 2, cz = (b[2] + b[5]) / 2;
    s.quad({ x: 0.6, y: b[4], z: b[2] }, { x: 0, y: -(b[4] - b[1]), z: 0 }, { x: 0, y: 0, z: b[5] - b[2] }, (f) => {
      const r = Math.hypot((f.y - cy), (f.z - cz));
      if (r > 5) return false;
      if (r > 4.1) { f.mat = M.STEEL_DARK; f.alb = 0.3; return true; }
      paper(f, 0.92);
      // hands: eight minutes past the hour, as always in this sector
      const dy = f.y - cy, dz = f.z - cz;
      if (Math.abs(dy) < 0.5 && dz > 0 && dz < 2.6) f.alb = 0.1;
      if (Math.abs(dz - 2.1 * -dy * -0.72) < 0.55 && dy < 0 && dy > -3.4 && dz > 0) f.alb = 0.1;
      return true;
    }, FACE.RIGHT, 0.5);
  }

  function tableAndMugs(s) {
    K.table(s, BOX.table, (f) => { K.planks(f, 370, 5, 0.6); K.bevel(f, 0.18); return true; });
    const [x0, y0, , x1, y1, z1] = BOX.table;
    const mug = (cx, cy, rim) => s.cylV(cx, cy, 1.7, z1, z1 + 3.2, (f) => {
      f.mat = M.WHITE; f.alb = 0.8;
      if (f.tag === TAG.CYL_TOP) { const r = Math.hypot(f.u, f.v); f.mat = rim; f.alb = r > 1.1 ? 0.8 : 0.22; }
      else if (f.v > 2.4) { f.mat = rim; f.alb = 0.75; }
      return true;
    });
    // tea with the green rim, coffee with the red one, three centimetres apart
    mug((x0 + x1) / 2 - 2.4, (y0 + y1) / 2 + 1.2, M.GREEN_FLAT);
    mug((x0 + x1) / 2 + 2.4, (y0 + y1) / 2 - 1.2, M.RED_FLAT);
  }

  function plant(s) {
    const cx = 129, cy = 99;
    s.cylV(cx, cy, 4.2, 0, 7, (f) => { f.mat = M.RUST; f.alb = f.tag === TAG.CYL_TOP ? 0.2 : 0.62 - (f.v < 1 ? 0.2 : 0) + (f.v > 5.8 ? 0.16 : 0); return true; });
    s.cylV(cx, cy, 0.7, 7, 17, (f) => { f.mat = M.PLANT; f.alb = 0.4; return true; });
    const leaf = (dx, dy, z, r, tone) => s.disc(cx + dx, cy + dy, z, r, (f) => {
      const d = Math.hypot(f.u, f.v) / r;
      f.mat = M.PLANT; f.alb = tone + (1 - d) * 0.18 - (Math.abs(f.u - f.v) < 0.5 ? 0.14 : 0);
      return true;
    });
    leaf(-3.2, 1.6, 11, 3.6, 0.5); leaf(3.0, -2.2, 12.5, 3.8, 0.56); leaf(-1.5, -3.4, 14.5, 3.4, 0.62);
    leaf(2.6, 2.8, 16, 3.6, 0.6); leaf(-3.4, -0.6, 18, 3.0, 0.7); leaf(1.2, -1.0, 20, 3.2, 0.74);
    leaf(-0.6, 1.4, 22.5, 2.6, 0.82);
    // one leaf has been leaning toward the line for a long time
    leaf(-6.2, -3.6, 19.5, 2.4, 0.86);
  }

  /* ------------------------------------------------------------------
   * Build
   * ------------------------------------------------------------------ */
  function build() {
    const d = BOX.door;
    const s = K.buildShell({
      L: L, W: W, H: H, thick: 7,
      floor: floorShader, back: backShader, left: leftShader,
      openings: [{ wall: "back", a0: d[0], a1: d[3], z0: 0, z1: d[5], depth: 7, inner: corridor, sill: true }]
    });
    let owner = 1;
    const occ = [];
    const own = (b) => { s.ownerId = owner; occ.push({ id: owner, x0: b[0], y0: b[1], z0: b[2], x1: b[3], y1: b[4], z1: b[5] }); owner++; };
    own(BOX.log); logCabinet(s);
    own(BOX.lockerR); own(BOX.lockerV); s.ownerId = owner - 2; lockers(s);
    own(BOX.table); tableAndMugs(s);
    own([125, 95, 0, 133, 103, 20]); plant(s);
    s.ownerId = -1;
    board(s, BOX.map, "back", 380);
    board(s, BOX.panel, "left", 381);
    board(s, BOX.chart, "left", 382);
    neonHeart(s);
    clock(s);

    /* faces the stage redraws */
    const c = BOX.crt, m = BOX.map, p = BOX.panel, ch = BOX.chart;
    const faces = {
      crt: K.faceMap(s, { x: c[0], y: c[1], z: c[2] }, { x: c[3] - c[0], y: 0, z: 0 }, { x: 0, y: 0, z: c[5] - c[2] }, 24, 18, (mm) => mm === M.GLASS),
      map: K.faceMap(s, { x: m[0] + 1.3, y: m[4], z: m[2] + 1.3 }, { x: m[3] - m[0] - 2.6, y: 0, z: 0 }, { x: 0, y: 0, z: m[5] - m[2] - 2.6 }, 36, 28, (mm) => mm === M.PAPER_FLAT),
      panel: K.faceMap(s, { x: p[3], y: p[4] - 1.3, z: p[2] + 1.3 }, { x: 0, y: -(p[4] - p[1] - 2.6), z: 0 }, { x: 0, y: 0, z: p[5] - p[2] - 2.6 }, 34, 34, (mm) => mm === M.PAPER_FLAT),
      chart: K.faceMap(s, { x: ch[3], y: ch[4] - 1.3, z: ch[2] + 1.3 }, { x: 0, y: -(ch[4] - ch[1] - 2.6), z: 0 }, { x: 0, y: 0, z: ch[5] - ch[2] - 2.6 }, 34, 36, (mm) => mm === M.PAPER_FLAT)
    };
    /* pixels of the beacon and of the neon tube, for switching them */
    const pick = (test) => { const out = []; for (let i = 0; i < s.w * s.h; i++) if (s.mat[i] && test(i)) out.push(i); return Int32Array.from(out); };
    const lampPx = pick((i) => s.emi[i] === C.RED && s.pos[i * 3 + 2] > 45 && s.pos[i * 3] > 44 && s.pos[i * 3] < 52);
    const heartPx = pick((i) => s.mat[i] === M.PINK_FLAT && s.pos[i * 3 + 1] < 1 && s.pos[i * 3 + 2] > 25 && s.pos[i * 3 + 2] < 43 && s.pos[i * 3] > 54 && s.pos[i * 3] < 68);
    return { surf: s, faces: faces, occluders: occ, lampPx: lampPx, heartPx: heartPx };
  }

  /* ------------------------------------------------------------------
   * Light, by stage: 0 is three metres apart (cold, red beacon), 1 and 2
   * the metres in between, 3 no distance at all (warm, the beacon mint;
   * this is also how the room looks before anything happens), 4 the same
   * with the neon heart switched on.
   * ------------------------------------------------------------------ */
  function lights(stage, occluders) {
    const warm = [0.0, 0.3, 0.55, 0.85, 1][stage];        // 0: three metres ... 3: no distance, 4: the heart is on
    const base = [
      K.lamp(80, 64, 78, 160, 0.95 + warm * 0.25, "neutral", { shadows: true, wrap: 0.4 }),
      K.lamp(30, 26, 34, 62, 0.72, "green"),                            // the LOG's screen
      K.lamp(22, 96, 62, 100, 0.62, "cold", { wrap: 0.6 }),
      K.lamp(122, 26, 54, 96, 0.66, "cold", { wrap: 0.5 }),
      K.lamp(60, 30, 66, 110, 0.4, "neutral", { wrap: 0.6 }),
      K.lamp(110, 120, 90, 260, 0.38, "neutral", { wrap: 0.9 })         // fill from the open side
    ];
    if (warm > 0) base.push(K.lamp(LINE.cx, LINE.cy, 30, 46 + warm * 14, 0.5 * warm, "amber", { wrap: 0.6 }));   // a warm pool where the two stand
    if (stage < 3) base.push(K.lamp(48, 10, 54, 44, 0.9 - stage * 0.2, "red"));       // the beacon: witness separation
    else base.push(K.lamp(48, 10, 54, 40, 0.6, "green"));
    if (stage >= 4) base.push(K.lamp(61, 9, 34, 70, 1.15, "pink", { wrap: 0.5 }));
    return K.lighting("m" + stage, 0.26 + warm * 0.05, base, { occluders: occluders, tintGain: 1.0 });
  }

  /** Lights one stage: palette indices (255 = nothing there) and the depth of every pixel. */
  function bake(built, stage) {
    const s = built.surf;
    const idx = K.shade(s, lights(stage, built.occluders));
    // the neon tube is dark glass until the end
    if (stage < 4) for (let k = 0; k < built.heartPx.length; k++) idx[built.heartPx[k]] = C.S5;
    else for (let k = 0; k < built.heartPx.length; k++) idx[built.heartPx[k]] = (k % 3 === 0) ? C.WHITE : C.PINK_L;
    // the beacon: red while the two are kept apart, mint once they are not
    const on = stage < 3 ? C.RED : C.MINT;
    for (let k = 0; k < built.lampPx.length; k++) idx[built.lampPx[k]] = on;
    return { w: s.w, h: s.h, ox: s.ox, oy: s.oy, idx: idx, depth: s.depth };
  }

  /* ------------------------------------------------------------------
   * Hotspots: what can be tapped, as world boxes. The stage turns them
   * into screen rectangles.
   * ------------------------------------------------------------------ */
  const HOT = [
    { id: "log", box: [10, 0, 6, 52, 21, 50] },
    { id: "buttons", box: [34, 15, 13, 48, 21, 18] },
    { id: "panel", box: BOX.panel },
    { id: "chart", box: BOX.chart },
    { id: "map", box: BOX.map },
    { id: "sign", box: [84, 0, 49, 132, 1, 57] },
    { id: "heart", box: BOX.heart },
    { id: "door", box: [114, 0, 0, 136, 0, 40] },
    { id: "lockers", box: [0, 90, 4, 11, 110, 42] },
    { id: "tins", box: BOX.tins },
    { id: "clock", box: BOX.clock },
    { id: "mugs", box: [22, 58, 12, 34, 70, 18] },
    { id: "plant", box: [123, 93, 4, 135, 105, 26] },
    { id: "line", box: [LINE.cx - 7, LINE.cy - 7, 0, LINE.cx + 7, LINE.cy + 7, 0] }
  ];

  /** Screen rectangle {x, y, w, h} of a world box. */
  function screenRect(b) {
    const x0 = b[0] - b[4], x1 = b[3] - b[1];
    const y0 = (b[0] + b[1]) / 2 - b[5], y1 = (b[3] + b[4]) / 2 - b[2];
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  root.ROOM = {
    L: L, W: W, H: H, WU_PER_M: WU_PER_M, LINE: LINE, BOX: BOX, HOT: HOT,
    anchors: anchors, build: build, bake: bake, lights: lights, screenRect: screenRect,
    toScreen: (x, y, z) => ({ sx: x - y, sy: (x + y) / 2 - (z || 0) })
  };
})(typeof window !== "undefined" ? window : globalThis);
