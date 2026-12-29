/* =====================================================================
 * actors.js — R-3MI and V-TGM as tiny 3D models.
 *
 * SOURCE: the two host units as they are drawn in the sister project
 * "Die Kalibrierungsanlage III" (Team-Aperture/kalibrierungsanlage-iii,
 * src/art/actors/r3mi.ts and vtgm.ts), carried over to plain script.
 * Each unit is a small model: ray-cast ellipsoids and cylinders for the
 * volumes, z-buffered strokes for limbs, antenna and hoses, hand-set
 * stamps for the optics. Every facing is rendered from the same model
 * at its own yaw, so nothing is ever mirrored: R-3MI's canister stays
 * on his back and V-TGM's test tube on the left-rear.
 *
 * What this game adds is marked "7C": a few poses for its own scenes
 * (the three-metre line, the handshake that misses, the one that does
 * not) and a few more portrait moods, because here the two of them
 * carry the whole story.
 *
 *   ACTORS.r3mi()  ->  { w: 20, h: 38, ax, ay, frames, anims, portraits }
 *   ACTORS.vtgm()  ->  { w: 20, h: 24, ax, ay, frames, anims, portraits }
 *
 * frames are palette indices (255 = clear) from the palette in iso.js;
 * anims are named "<clip>_<facing>" with facing se, sw, ne or nw;
 * portraits are 32 x 32 head close-ups by mood.
 * ===================================================================== */
"use strict";

(function (root) {
  /* ------------------------------------------------------------------
   * Tiny 3D toolkit
   * ------------------------------------------------------------------ */

  const T = 255;

  /** Column-major 3×3: [x axis, y axis, z axis] of a frame expressed in its parent. */

  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const unit = (a) => mul(a, 1 / (len(a) || 1));
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  function mm(a, b) {
    const r = new Array(9).fill(0);
    for (let c = 0; c < 3; c++)
      for (let row = 0; row < 3; row++) {
        let s = 0;
        for (let k = 0; k < 3; k++) s += a[k * 3 + row] * b[c * 3 + k];
        r[c * 3 + row] = s;
      }
    return r;
  }
  const mv = (m, v) => [
    m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
    m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
    m[2] * v[0] + m[5] * v[1] + m[8] * v[2],
  ];
  const rotX = (t) => [1, 0, 0, 0, Math.cos(t), Math.sin(t), 0, -Math.sin(t), Math.cos(t)];
  const rotY = (t) => [Math.cos(t), 0, -Math.sin(t), 0, 1, 0, Math.sin(t), 0, Math.cos(t)];
  const rotZ = (t) => [Math.cos(t), Math.sin(t), 0, -Math.sin(t), Math.cos(t), 0, 0, 0, 1];

  const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  /**
   * Character space: x = the character's right, y = up, z = forward. Screen space: x = right, y = up,
   * z = toward the camera. `yaw` 0 faces the camera; +45° = se, -45° = sw, 135° = ne, -135° = nw.
   */
  function camera(yaw, elev) {
    const ca = Math.cos(yaw),
      sa = Math.sin(yaw);
    const facing = [-ca, 0, sa, 0, 1, 0, sa, 0, ca];
    const ce = Math.cos(elev),
      se = Math.sin(elev);
    const tilt = [1, 0, 0, 0, ce, se, 0, -se, ce];
    return mm(tilt, facing);
  }

  /** Light direction in screen space: upper left, a little toward the camera. */
  const LIGHT = unit([-0.55, 0.7, 0.45]);

  function canvas(w, h, ox, oy) {
    return { w, h, ox, oy, px: new Uint8Array(w * h).fill(T), z: new Float32Array(w * h).fill(-1e9), id: new Uint8Array(w * h) };
  }

  const pixX = (c, sx) => Math.floor(sx + c.ox);
  const pixY = (c, sy) => Math.floor(c.oy - sy);

  function put(c, i, j, z, col, id) {
    if (i < 0 || j < 0 || i >= c.w || j >= c.h || col === T) return;
    const k = j * c.w + i;
    if (z < c.z[k]) return;
    c.z[k] = z;
    c.px[k] = col;
    c.id[k] = id;
  }

  /** Shader: unit-space hit point, screen normal, lambert term → palette index (T = no hit). */

  function hitEll(o, d, clip) {
    const a = dot(d, d),
      b = 2 * dot(o, d),
      cc = dot(o, o) - 1;
    const disc = b * b - 4 * a * cc;
    if (disc < 0) return Infinity;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    if (clip !== 0) {
      const y = o[1] + t * d[1];
      if (y * clip < 0) return Infinity;
    }
    return t;
  }

  function hitCyl(o, d) {
    let best = Infinity,
      cap = 0;
    const a = d[0] * d[0] + d[2] * d[2];
    if (a > 1e-9) {
      const b = 2 * (o[0] * d[0] + o[2] * d[2]);
      const cc = o[0] * o[0] + o[2] * o[2] - 1;
      const disc = b * b - 4 * a * cc;
      if (disc >= 0) {
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        const y = o[1] + t * d[1];
        if (Math.abs(y) <= 1) best = t;
      }
    }
    if (Math.abs(d[1]) > 1e-9)
      for (const s of [1, -1]) {
        const t = (s - o[1]) / d[1];
        const x = o[0] + t * d[0],
          z = o[2] + t * d[2];
        if (x * x + z * z <= 1 && t < best) {
          best = t;
          cap = s;
        }
      }
    return [best, cap];
  }

  function drawPrims(c, prims) {
    for (const p of prims) {
      const R = Math.max(p.r[0], p.r[1], p.r[2]) + 1;
      const i0 = Math.max(0, pixX(c, p.c[0] - R)),
        i1 = Math.min(c.w - 1, pixX(c, p.c[0] + R));
      const j0 = Math.max(0, pixY(c, p.c[1] + R)),
        j1 = Math.min(c.h - 1, pixY(c, p.c[1] - R));
      const m = p.m,
        rx = p.r[0],
        ry = p.r[1],
        rz = p.r[2];
      // Ray direction (0,0,-1) and origin in unit primitive space; the origin is linear in (sx, sy).
      const dx = -m[2] / rx,
        dy = -m[5] / ry,
        dz = -m[8] / rz;
      const d = [dx, dy, dz];
      const ex = [m[0] / rx, m[3] / ry, m[6] / rz],
        ey = [m[1] / rx, m[4] / ry, m[7] / rz],
        ez = [m[2] / rx, m[5] / ry, m[8] / rz];
      const o = [0, 0, 0];
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const sx = i + 0.5 - c.ox - p.c[0],
            sy = c.oy - j - 0.5 - p.c[1],
            sz = 1000 - p.c[2];
          o[0] = ex[0] * sx + ey[0] * sy + ez[0] * sz;
          o[1] = ex[1] * sx + ey[1] * sy + ez[1] * sz;
          o[2] = ex[2] * sx + ey[2] * sy + ez[2] * sz;
          let t,
            cap = 0;
          if (p.cyl) [t, cap] = hitCyl(o, d);
          else t = hitEll(o, d, p.clip);
          if (t === Infinity) continue;
          const z = 1000 - t;
          const k = j * c.w + i;
          if (z < c.z[k]) continue;
          const pl = [o[0] + t * dx, o[1] + t * dy, o[2] + t * dz];
          const nl = p.cyl ? (cap ? [0, cap / ry, 0] : [pl[0] / rx, 0, pl[2] / rz]) : [pl[0] / rx, pl[1] / ry, pl[2] / rz];
          const n = unit(mv(m, nl));
          const col = p.shade(pl, n, Math.max(0, dot(n, LIGHT)), i, j);
          if (col === T) continue;
          c.z[k] = z;
          c.px[k] = col;
          c.id[k] = p.id;
        }
    }
  }

  /** 1-px line (Bresenham) between screen points with interpolated depth. */
  function line(c, a, b, col, id) {
    let x0 = pixX(c, a[0]),
      y0 = pixY(c, a[1]);
    const x1 = pixX(c, b[0]),
      y1 = pixY(c, b[1]);
    const dx = Math.abs(x1 - x0),
      dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1,
      sy = y0 < y1 ? 1 : -1;
    const n = Math.max(dx, -dy) || 1;
    let err = dx + dy,
      k = 0;
    for (;;) {
      const t = k / n;
      put(c, x0, y0, a[2] + (b[2] - a[2]) * t, col(t), id);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
      k++;
    }
  }

  /** Thick round-capped segment; `col(t, off)` gets the signed offset (negative = upper-left, lit). */
  function capsule(c, a, b, rad, col, id) {
    const ax = a[0] + c.ox,
      ay = c.oy - a[1],
      bx = b[0] + c.ox,
      by = c.oy - b[1];
    const dx = bx - ax,
      dy = by - ay,
      l2 = dx * dx + dy * dy || 1e-6;
    let nx = dy,
      ny = -dx;
    if (nx + ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl;
    ny /= nl;
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx) - rad - 1)),
      i1 = Math.min(c.w - 1, Math.ceil(Math.max(ax, bx) + rad + 1));
    const j0 = Math.max(0, Math.floor(Math.min(ay, by) - rad - 1)),
      j1 = Math.min(c.h - 1, Math.ceil(Math.max(ay, by) + rad + 1));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const px = i + 0.5,
          py = j + 0.5;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
        const qx = ax + dx * t - px,
          qy = ay + dy * t - py;
        const d = Math.hypot(qx, qy);
        if (d > rad) continue;
        const off = (px - ax) * nx + (py - ay) * ny;
        const z = a[2] + (b[2] - a[2]) * t + Math.sqrt(Math.max(0, rad * rad - d * d));
        put(c, i, j, z, col(t, off), id);
      }
  }

  /** Stamps a small pattern centred on pixel (ci, cj); '.' and ' ' leave the pixel alone. */
  function stamp(c, ci, cj, z, rows, key, id, hx, hy) {
    const ox = hx ?? Math.floor(rows[0].length / 2),
      oy = hy ?? Math.floor(rows.length / 2);
    for (let r = 0; r < rows.length; r++)
      for (let q = 0; q < rows[r].length; q++) {
        const ch = rows[r][q];
        if (ch === "." || ch === " ") continue;
        put(c, ci + q - ox, cj + r - oy, z, key[ch], id);
      }
  }

  const NB4 = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  /** Darkens the farther side of a depth step between different parts of similar tone (internal contour). */
  function contours(c, minStep, ink, tone, always) {
    const src = c.px.slice();
    for (let j = 0; j < c.h; j++)
      for (let i = 0; i < c.w; i++) {
        const k = j * c.w + i;
        if (src[k] === T) continue;
        for (const [di, dj] of NB4) {
          const x = i + di,
            y = j + dj;
          if (x < 0 || y < 0 || x >= c.w || y >= c.h) continue;
          const q = y * c.w + x;
          if (src[q] === T || c.id[q] === c.id[k] || (tone(src[q]) !== tone(src[k]) && !always?.has(c.id[q]))) continue;
          if (c.z[q] - c.z[k] > minStep) {
            c.px[k] = ink(src[k]);
            break;
          }
        }
      }
  }

  /** Dark silhouette outline on the transparent pixels around the figure. */
  function outline(c, col) {
    const src = c.px.slice();
    const w = c.w,
      h = c.h;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        if (src[k] !== T) continue;
        if (
          (i > 0 && src[k - 1] !== T) ||
          (i < w - 1 && src[k + 1] !== T) ||
          (j > 0 && src[k - w] !== T) ||
          (j < h - 1 && src[k + w] !== T)
        )
          c.px[k] = col;
      }
  }

  /** Two-bone IK: returns the middle joint for a limb from `a` toward `target`. */
  function ik(a, target, l1, l2, pole) {
    const d = sub(target, a);
    const dist = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.01, len(d)));
    const dir = unit(d);
    const x = (l1 * l1 + dist * dist - l2 * l2) / (2 * dist);
    const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const p = unit(sub(pole, mul(dir, dot(pole, dir))));
    return [add(add(a, mul(dir, x)), mul(p, h)), add(a, mul(dir, dist))];
  }

  const ramp = (r, v) => r[Math.max(0, Math.min(r.length - 1, Math.floor(v * r.length)))];

  /* ==================================================================
   * R-3MI
   * ================================================================== */
  const buildR3mi = (function () {
    // ---------------------------------------------------------------------------------------------
    // R-3MI model
    // ---------------------------------------------------------------------------------------------

    const W = 20,
      H = 38,
      AX = 10,
      AY = 37;
    const ELEV = 0.42;

    // Materials (all on palette ramps so the engine can relight them).
    const CREAM = [8, 9, 10, 27, 27];
    const GREY = [3, 4, 5, 6, 7];
    const GREEN = [22, 23, 24, 25];
    const INK = 1;

    /** Tone class for internal contours: 0 dark steel, 1 light enamel, 2 green, 3 other. */
    const toneOf = (v) => (v <= 8 ? 0 : v <= 10 || v === 27 ? 1 : v >= 21 && v <= 25 ? 2 : 3);

    const ID_BODY = 1,
      ID_HEAD = 2,
      ID_ARM_R = 3,
      ID_ARM_L = 4,
      ID_LEG_R = 5,
      ID_LEG_L = 6,
      ID_PACK = 7,
      ID_PROP = 8,
      ID_ANT = 10;

    function basePose() {
      return {
        bob: 0,
        lean: 0,
        sway: 0,
        footR: [1.4, 0, 0.2],
        footL: [-1.4, 0, 0.2],
        handR: [4.3, 10.8, 0.4],
        handL: [-4.3, 10.8, 0.4],
        headYaw: 0,
        headPitch: 0,
        headRoll: 0,
        eyeX: 0,
        eyeY: 0,
        eye: "open",
        antX: 0,
        antY: 0,
        prop: null,
      };
    }

    const HIP_Y = 11.0,
      THIGH = 5.0,
      SHIN = 4.6;
    /** Arm lengths; in the two poses people take photos of, he stretches as far as he can. */
    let UPPER = 4.2,
      FORE = 4.0;
    const WAIST_Y = 13.2,
      SHOULDER_Y = 19.6,
      SHOULDER_X = 3.8,
      NECK_Y = 21.4;

    const FOOT_KEY = { a: 8, b: 6, c: 4 };
    const FOOT = {
      se: ["ab.", "bbc"],
      sw: [".ab", "cbb"],
      ne: [".ab", "bc."],
      nw: ["ab.", ".bc"],
    };
    function facingKey(yaw) {
      return Math.cos(yaw) > 0 ? (Math.sin(yaw) > 0 ? "se" : "sw") : Math.sin(yaw) > 0 ? "ne" : "nw";
    }

    // Eye stamps (3/4 view). s = socket, g/G/C = optic dark→bright, h = glint.
    const EYE_KEY = { s: 2, k: 1, g: 23, G: 24, C: 25, h: 27, d: 22 };
    function eyeRows(p) {
      const x = p.eyeX;
      if (p.eye === "shut") return [".sss.", "sssss", "sgGgs", ".sss."];
      if (p.eye === "half") return [".sss.", "sssss", x < 0 ? "sGCgs" : x > 0 ? "sgCGs" : "sgCGs", ".sss."];
      if (p.eye === "happy") return [".sss.", "sgGgs", "sGssG".replace(/G$/, "s"), ".sss."].map((r, i) => (i === 2 ? "sGsGs" : r));
      const rows =
        x < 0 ? [".sss.", "sCGss", "sGgss", ".sss."] : x > 0 ? [".sss.", "ssCGs", "ssGgs", ".sss."] : [".sss.", "sCGgs", "sGGgs", ".sss."];
      if (p.eye === "wide") return [".sss.", "sCGgs", "sGGgs", "sgggs", ".sss."];
      return rows;
    }

    function renderR3mi(p, yaw) {
      const c = canvas(W, H, AX + 0.5, AY - 1 + 0.5);
      const cam = camera(yaw, ELEV);
      const S = (q) => mv(cam, q);
      const prims = [];
      const frontVisible = Math.cos(yaw) > 0;

      // Lower body.
      const hipC = [0, HIP_Y + p.bob, 0];
      // Upper body pivots around the waist.
      const waist = [0, WAIST_Y + p.bob, 0];
      const RU = mm(rotX(p.lean), rotZ(p.sway));
      const U = (q) => add(waist, mv(RU, sub(q, [0, WAIST_Y, 0])));
      const neck = U([0, NECK_Y, 0]);
      const RH = mm(RU, mm(rotY(p.headYaw), mm(rotX(p.headPitch), rotZ(p.headRoll))));
      const Hd = (q) => add(neck, mv(RH, q));

      const ell = (cen, r, m, id, shade, clip = 0) => prims.push({ cyl: false, c: S(cen), m: mm(cam, m), r, clip, id, shade });
      const cyl = (cen, r, m, id, shade) => prims.push({ cyl: true, c: S(cen), m: mm(cam, m), r, clip: 0, id, shade });
      const greyShade = (_p, _n, lam) => ramp(GREY, 0.18 + lam * 0.9);
      const creamShade = (_p, _n, lam) => ramp(CREAM, 0.36 + lam * 0.85);

      // Pelvis + waist.
      ell([0, HIP_Y + 0.9 + p.bob, 0], [2.3, 1.3, 1.6], ID, ID_BODY, greyShade);
      ell(U([0, WAIST_Y + 0.6, 0]), [1.5, 1.3, 1.3], RU, ID_BODY, greyShade);

      // Torso: inverted egg (broad chest, tapering waist). Cream chest plate on the front.
      const torsoC = U([0, 17.6, 0]);
      const torsoShade = (q, _n, lam) => {
        if (q[2] > -0.05 && q[1] < 0.82 && q[1] > -0.8) return ramp(CREAM, 0.42 + lam * 0.85);
        return ramp(GREY, 0.22 + lam * 0.9);
      };
      ell(torsoC, [3.4, 2.4, 2.4], RU, ID_BODY, torsoShade, 1);
      ell(torsoC, [3.4, 3.4, 2.4], RU, ID_BODY, torsoShade, -1);

      // Backpack canister (green fluid) with grey caps.
      const packC = U([0, 17.4, -3.0]);
      cyl(packC, [1.45, 2.7, 1.25], RU, ID_PACK, (q, _n, lam) => {
        if (Math.abs(q[1]) > 0.72) return ramp(GREY, 0.25 + lam * 0.9);
        return ramp(GREEN, 0.15 + lam * 1.0);
      });

      // Neck.
      ell(U([0, NECK_Y, 0]), [0.85, 1.0, 0.85], RU, ID_BODY, greyShade);

      // Head: egg (taller top half), cream enamel.
      const headC = Hd([0, 4.4, 0.15]);
      ell(headC, [4.2, 4.6, 3.9], RH, ID_HEAD, creamShade, 1);
      ell(headC, [4.2, 3.5, 3.9], RH, ID_HEAD, creamShade, -1);

      // Shoulders.
      for (const s of [1, -1]) ell(U([s * SHOULDER_X, SHOULDER_Y, 0]), [0.95, 0.95, 0.95], RU, ID_BODY, greyShade);

      // Hands.
      const hands = [
        [p.handR, U([SHOULDER_X, SHOULDER_Y, 0]), 1, ID_ARM_R],
        [p.handL, U([-SHOULDER_X, SHOULDER_Y, 0]), -1, ID_ARM_L],
      ];
      for (const [hand, , , id] of hands) ell(hand, [0.85, 0.85, 0.85], ID, id, (_q, _n, lam) => ramp([5, 6, 7, 8, 9], 0.2 + lam * 0.9));

      // Antenna ball.
      const antBase = Hd([0, 4.4 + 4.5, 0.15]);
      const antTip = Hd([p.antX, 4.4 + 7.9 + p.antY, 0.15]);
      ell(antTip, [1.05, 1.05, 1.05], ID, ID_ANT, (_q, _n, lam) => ramp(GREEN, 0.3 + lam * 0.9));

      drawPrims(c, prims);

      // Antenna stem.
      line(c, S(antBase), S(antTip), () => 7, ID_ANT);

      // Legs.
      for (const [foot, side, id] of [
        [p.footR, 1, ID_LEG_R],
        [p.footL, -1, ID_LEG_L],
      ]) {
        const hip = add(hipC, [side * 1.35, 0, 0]);
        const ankle = add(foot, [0, 1.2, 0]);
        const [knee] = ik(hip, ankle, THIGH, SHIN, [0, 0, 1]);
        const sf = S(foot);
        const other = foot === p.footR ? p.footL : p.footR;
        // Grounded feet sit on the baseline (a lone support foot always touches it); a lift is added on top so it always shows.
        let fj = Math.max(AY - 2, Math.min(pixY(c, S([foot[0], 0, foot[2]])[1]), AY - 1));
        if (foot[1] < 0.3 && other[1] >= 0.3) fj = AY - 1;
        fj -= Math.round(foot[1] * Math.cos(ELEV));
        const sh = S(hip),
          sk = S(knee);
        const sa = [sf[0], c.oy - (fj - 1) - 0.5, S(ankle)[2]];
        capsule(c, sa, sk, 0.95, (_t, off) => (off < 0 ? 6 : 5), id);
        if (frontVisible) capsule(c, sk, sh, 1.15, (t, off) => (t < 0.25 ? (off < 0 ? 7 : 6) : off < -0.3 ? 27 : 10), id);
        else capsule(c, sk, sh, 1.1, (_t, off) => (off < 0 ? 6 : 5), id);
        put(c, pixX(c, sk[0]), pixY(c, sk[1]), sk[2] + 1.2, 8, id);
        stamp(c, pixX(c, sf[0]), fj, sf[2] + 1.5, FOOT[facingKey(yaw)], FOOT_KEY, id, 1, 1);
      }

      // Arms.
      for (const [hand, sh, side, id] of hands) {
        const [elbow, h2] = ik(sh, hand, UPPER, FORE, [side * 0.7, -0.2, -1]);
        const ss = S(sh),
          se = S(elbow),
          sh2 = S(h2);
        line(c, ss, se, () => 7, id);
        line(c, se, sh2, () => 7, id);
        put(c, pixX(c, se[0]), pixY(c, se[1]), se[2] + 0.5, 8, id);
      }

      // Hose: canister top → over the right shoulder → into the right collar.
      const hosePts = [U([0.6, 19.6, -2.6]), U([1.9, 20.9, -1.7]), U([3.1, 21.0, -0.2]), U([3.0, 20.2, 1.3]), U([1.9, 19.2, 2.2])];
      for (let k = 0; k < hosePts.length - 1; k++) line(c, S(hosePts[k]), S(hosePts[k + 1]), () => (k < 2 ? 24 : 23), ID_PACK);

      // Chest light (his left chest).
      const cl = S(U([-1.1, 18.4, 2.25]));
      if (frontVisible) put(c, pixX(c, cl[0]), pixY(c, cl[1]), cl[2] + 0.4, 25, ID_BODY);

      // Optic.
      // The optic sits a little toward the camera from dead-ahead (reads better in 3/4 view).
      const bias = Math.cos(yaw) > 0 ? 0.32 * Math.sign(Math.sin(yaw)) : 0;
      const eyeDir = [Math.sin(bias), -0.14, Math.cos(bias)];
      const eyeAt = Hd(add([0, 4.4, 0.15], [eyeDir[0] * 4.0, eyeDir[1] * 3.6, eyeDir[2] * 3.8]));
      const es = S(eyeAt);
      const eyeN = mv(cam, mv(RH, eyeDir));
      if (eyeN[2] > 0.25) stamp(c, pixX(c, es[0]), pixY(c, es[1]) + p.eyeY, es[2] + 2, eyeRows(p), EYE_KEY, ID_HEAD);

      // Props held in front of the chest.
      if (p.prop) {
        const sr = S(p.handR),
          sl = S(p.handL);
        const zf = Math.max(sr[2], sl[2]) + 0.4;
        if (p.prop.kind === "note") {
          const st = p.prop.stage;
          const at = st >= 4 ? sr : mix(sr, sl, 0.5);
          stamp(c, pixX(c, at[0]), pixY(c, at[1]) - (st >= 4 ? 1 : 1), zf, NOTE[st], PROP_KEY, ID_PROP);
        }
      }

      contours(c, 1.6, () => INK, toneOf);
      outline(c, INK);
      return c.px;
    }

    const PROP_KEY = { k: 1, W: 27, A: 10, t: 8, b: 5, B: 7, a: 26 };
    // Paper note: open, reading, folded in half, folded again, tiny in one hand, tucked away.
    const NOTE = [
      [".kkkk.", "kWWWWk", "kWttWk", "kWWtAk", ".kkkk."],
      [".kkkk.", "kWWWWk", "kWttWk", "kWWtAk", ".kkkk."],
      [".kkk.", "kWWAk", "kWtAk", "kWWAk", ".kkk."],
      [".kk.", "kWAk", "kAAk", ".kk."],
      [".kk.", "kWAk", ".kk."],
      [".k.", "kWk", ".k."],
    ];
    // ---------------------------------------------------------------------------------------------
    // Portraits (32×32 head close-ups, turned a little toward the dialogue text on the right)
    // ---------------------------------------------------------------------------------------------

    const FACES = {
      neutral: {
        roll: 0,
        pitch: 0,
        yaw: 0,
        optic: 0.28,
        core: 25,
        lookU: 0,
        lookV: 0,
        lidTop: 1,
        lidTilt: 0,
        lidArch: 0,
        lidLow: -1,
        smile: 0,
        antBend: 0,
        sweat: false,
      },
      nervous: {
        roll: 0.06,
        pitch: -0.04,
        yaw: -0.1,
        optic: 0.18,
        core: 25,
        lookU: -0.12,
        lookV: 0.02,
        lidTop: 0.2,
        lidTilt: 0.32,
        lidArch: 0,
        lidLow: -1,
        smile: 0,
        antBend: -1.6,
        sweat: true,
      },
      happy: {
        roll: -0.12,
        pitch: -0.06,
        yaw: 0.04,
        optic: 0.24,
        core: 25,
        lookU: 0,
        lookV: 0,
        lidTop: 1,
        lidTilt: 0,
        lidArch: 0,
        lidLow: -1,
        smile: 1,
        antBend: 1.2,
        sweat: false,
      },
      soft: {
        roll: 0.1,
        pitch: 0.1,
        yaw: 0,
        optic: 0.27,
        core: 24,
        lookU: 0.02,
        lookV: -0.03,
        lidTop: 0.13,
        lidTilt: -0.1,
        lidArch: 1.1,
        lidLow: -0.2,
        smile: 0,
        antBend: 0.5,
        sweat: false,
      },
      // 7C. Something has just been said out loud that he had filed under "never out loud".
      wide: { roll: 0, pitch: -0.08, yaw: 0, optic: 0.34, core: 27, lookU: 0, lookV: 0.02, lidTop: 1, lidTilt: 0, lidArch: 0, lidLow: -1, smile: 0, antBend: 0, sweat: false },
      // 7C. Proud of a small thing. Chin up, lid a little lowered, antenna at attention.
      proud: { roll: -0.05, pitch: -0.14, yaw: 0.06, optic: 0.26, core: 25, lookU: 0.03, lookV: 0.05, lidTop: 0.24, lidTilt: 0, lidArch: 0.6, lidLow: -1, smile: 0, antBend: 0.2, sweat: false },
      // 7C. Looks down. The antenna does what the rest of him would like to do.
      sad: { roll: 0.12, pitch: 0.16, yaw: -0.04, optic: 0.22, core: 24, lookU: -0.03, lookV: -0.1, lidTop: 0.16, lidTilt: -0.3, lidArch: 0, lidLow: -1, smile: 0, antBend: -2.6, sweat: false },
      // 7C. Has an idea, or a list. Looks up to where lists come from.
      think: { roll: -0.08, pitch: -0.06, yaw: 0.08, optic: 0.24, core: 25, lookU: 0.12, lookV: 0.13, lidTop: 1, lidTilt: 0, lidArch: 0, lidLow: -1, smile: 0, antBend: 1.8, sweat: false },
    };

    function renderPortraitR3mi(f) {
      const c = canvas(32, 32, 16, 33);
      const cam = camera(0.42, 0.12);
      const S = (q) => mv(cam, q);
      const prims = [];
      const ell = (cen, r, m, id, shade, clip = 0) => prims.push({ cyl: false, c: S(cen), m: mm(cam, m), r, clip, id, shade });
      const greyShade = (_p, _n, lam) => ramp(GREY, 0.18 + lam * 0.9);

      // Shoulders and the top of the chest plate.
      ell([0, 0.6, -0.4], [10.4, 5.0, 6.0], ID, ID_BODY, (q, _n, lam) =>
        q[2] > 0.1 && q[1] < 0.75 ? ramp(CREAM, 0.42 + lam * 0.85) : ramp(GREY, 0.2 + lam * 0.9),
      );
      for (const s of [1, -1]) ell([s * 10.0, 3.4, 0], [2.4, 2.4, 2.4], ID, ID_BODY, greyShade);
      ell([0, 6.0, 0], [2.3, 2.2, 2.1], ID, ID_BODY, greyShade);

      // Head: an egg, turned a little toward the text.
      const RH = mm(rotY(f.yaw), mm(rotX(f.pitch), rotZ(f.roll)));
      const NECK = [0, 6.5, 0];
      const hc = add(NECK, mv(RH, [0, 8.0, 0.3]));
      const eyeAxis = unit(mv(RH, [Math.sin(0.22), -0.14, 1]));
      const eu = unit(mv(RH, [1, 0, 0]));
      const ev = unit(mv(RH, [0, 1, 0]));
      const headShade = (q, _n, lam) => {
        const d = unit(mv(RH, q));
        const fwd = dot(d, eyeAxis);
        if (fwd > 0.6) {
          const u = dot(d, eu) - dot(eyeAxis, eu) * fwd,
            v = dot(d, ev) - dot(eyeAxis, ev) * fwd;
          const r = Math.hypot(u, v);
          if (f.smile > 0) {
            // Happy: the optic squeezes into an upward arch.
            const arc = 0.17 - 1.9 * u * u;
            if (Math.abs(u) < 0.45 && v < arc + 0.07 && v > arc - 0.3) {
              const inner = Math.abs(u) < 0.39 && v < arc - 0.01 && v > arc - 0.21;
              if (!inner) return 1;
              return v > arc - 0.08 && u < 0.05 ? f.core : v > arc - 0.13 ? 24 : 23;
            }
          } else if (r < 0.43) {
            const lid = v > f.lidTop + f.lidTilt * u - f.lidArch * u * u || v < f.lidLow + 1.2 * f.lidArch * u * u;
            if (lid) return r > 0.38 ? 1 : 2;
            const ou = u - f.lookU,
              ovv = v - f.lookV;
            const orr = Math.hypot(ou, ovv);
            if (orr < f.optic) {
              if (Math.hypot(ou + f.optic * 0.42, ovv - f.optic * 0.42) < f.optic * 0.28) return 27;
              return orr < f.optic * 0.45 ? f.core : orr < f.optic * 0.8 ? 24 : 23;
            }
            return r > 0.38 ? 1 : 2;
          }
        }
        return ramp(CREAM, 0.36 + lam * 0.85);
      };
      ell(hc, [8.3, 9.9, 7.9], RH, ID_HEAD, headShade, 1);
      ell(hc, [8.3, 6.8, 7.9], RH, ID_HEAD, headShade, -1);

      // Hose over his right shoulder (screen left), into the collar.
      const hose = [
        [4.8, 4.8, -5.2],
        [7.9, 6.2, -2.2],
        [9.4, 5.0, 1.2],
        [7.6, 2.4, 4.0],
        [4.4, 1.0, 5.6],
      ];
      drawPrims(c, prims);
      for (let k = 0; k < hose.length - 1; k++) capsule(c, S(hose[k]), S(hose[k + 1]), 0.9, (_t, off) => (off < -0.2 ? 24 : 23), ID_PACK);

      // Antenna with its ball.
      const top = add(NECK, mv(RH, [0, 8.0 + 9.4, 0.3]));
      const tip = add(NECK, mv(RH, [f.antBend, 8.0 + 13.6, 0.3]));
      capsule(c, S(top), S(tip), 0.55, () => 7, ID_ANT);
      drawPrims(c, [
        { cyl: false, c: S(tip), m: cam, r: [1.8, 1.8, 1.8], clip: 0, id: ID_ANT, shade: (_q, _n, lam) => ramp(GREEN, 0.35 + lam * 0.9) },
      ]);

      // Coolant drop for the nervous face (on the lit side of the head).
      if (f.sweat) {
        const at = S(add(hc, mv(RH, [5.6, 4.6, 5.4])));
        stamp(c, pixX(c, at[0]), pixY(c, at[1]), 99, [".k.", "kCk", "CGk", "kGk", ".k."], { k: 1, C: 27, G: 25 }, ID_PROP);
      }
      outline(c, INK);
      return c.px;
    }

    // ---------------------------------------------------------------------------------------------
    // Animations
    // ---------------------------------------------------------------------------------------------

    const FACING = { se: Math.PI / 4, sw: -Math.PI / 4, ne: (3 * Math.PI) / 4, nw: (-3 * Math.PI) / 4 };

    function idle(f) {
      const p = basePose();
      const seq = [
        [0, "open"],
        [0, "open"],
        [-1, "open"],
        [-1, "open"],
        [1, "open"],
        [1, "open"],
        [0, "shut"],
        [0, "open"],
      ];
      p.eyeX = seq[f][0];
      p.eye = seq[f][1];
      p.antX = [0, 0.4, 0, -0.4, 0, 0.4, 0, 0][f];
      p.bob = f === 3 || f === 4 ? -0.4 : 0;
      // Fidgeting fingers.
      p.handR = add(p.handR, [0, f % 4 === 1 ? 0.6 : 0, f % 4 === 1 ? 0.5 : 0]);
      p.handL = add(p.handL, [0, f % 4 === 3 ? 0.6 : 0, f % 4 === 3 ? 0.5 : 0]);
      return p;
    }

    function walk(f) {
      const p = basePose();
      const ph = Math.PI / 2 + (f / 6) * Math.PI * 2;
      const A = 2.0;
      p.footR = [1.35, Math.max(0, Math.cos(ph)) * 1.6, A * Math.sin(ph)];
      p.footL = [-1.35, Math.max(0, -Math.cos(ph)) * 1.6, -A * Math.sin(ph)];
      p.bob = 0.6 - 1.4 * Math.abs(Math.sin(ph));
      p.handR = [3.7, 10.9, -1.6 * Math.sin(ph) + 0.3];
      p.handL = [-3.7, 10.9, 1.6 * Math.sin(ph) + 0.3];
      p.antY = -0.9 * Math.cos(2 * ph);
      p.antX = 0.4 * Math.sin(ph);
      p.lean = 0.06;
      return p;
    }

    function talk(f) {
      const p = basePose();
      const g = [
        [
          [2.6, 15.6, 3.2],
          [-3.8, 10.8, 0.6],
        ],
        [
          [4.6, 16.0, 2.0],
          [-4.6, 16.0, 2.0],
        ],
        [
          [3.8, 10.8, 0.6],
          [-2.6, 15.6, 3.2],
        ],
        [
          [1.6, 15.0, 3.0],
          [-1.6, 14.4, 3.0],
        ],
      ];
      p.handR = g[f][0];
      p.handL = g[f][1];
      p.headPitch = [0.08, -0.05, 0.08, 0][f];
      p.headRoll = [0.06, 0, -0.06, 0][f];
      p.bob = f === 1 ? 0.4 : 0;
      p.antX = [0.5, 0, -0.5, 0][f];
      p.eye = f === 1 ? "wide" : "open";
      return p;
    }

    function wave(f, fc) {
      const p = basePose();
      // Waves with the camera-side hand (his right in se, his left in sw) so the gesture never hides behind the head.
      const h = [
        [5.4, 23.6, 1.4],
        [4.4, 25.0, 1.8],
        [3.2, 24.4, 2.2],
        [4.4, 25.0, 1.8],
      ][f];
      if (fc === "se") p.handR = h;
      else p.handL = [-h[0], h[1], h[2]];
      p.headRoll = fc === "se" ? -0.1 : 0.1;
      p.eye = f === 0 || f === 2 ? "happy" : "open";
      p.antX = [0.6, 0, -0.6, 0][f];
      p.bob = f % 2 ? 0.4 : 0;
      return p;
    }

    function note(f) {
      const p = basePose();
      const hold = [
        [
          [2.4, 16.6, 3.4],
          [-2.4, 16.6, 3.4],
        ],
        [
          [2.4, 16.6, 3.4],
          [-2.4, 16.6, 3.4],
        ],
        [
          [1.9, 16.8, 3.5],
          [-1.9, 16.8, 3.5],
        ],
        [
          [1.4, 16.8, 3.6],
          [-1.4, 16.6, 3.4],
        ],
        [
          [1.0, 15.6, 3.2],
          [-2.8, 12.4, 1.6],
        ],
        [
          [2.6, 11.6, 1.8],
          [-3.9, 10.6, 0.4],
        ],
      ];
      p.handR = hold[f][0];
      p.handL = hold[f][1];
      p.headPitch = f < 4 ? 0.22 : 0.05;
      p.eyeY = f < 4 ? 1 : 0;
      p.eyeX = f === 1 ? 1 : 0;
      p.prop = { kind: "note", stage: f };
      return p;
    }

    function press(f) {
      const p = basePose();
      const hr = [
        [3.4, 15.4, 3.4],
        [1.8, 17.6, 6.6],
        [1.6, 17.4, 7.2],
        [3.0, 14.4, 2.6],
        [4.3, 10.8, 0.4],
      ];
      p.handR = hr[f];
      p.lean = [0.02, 0.06, 0.12, 0, 0][f];
      p.bob = [0, 0, -0.5, 1.2, 0][f];
      p.antY = [0, 0, 0.4, -1.0, 0.8][f];
      p.antX = [0, 0, 0.3, 0, -0.4][f];
      p.eye = f === 3 || f === 4 ? "happy" : "open";
      if (f === 3) {
        p.footR = add(p.footR, [0, 0.9, 0]);
        p.footL = add(p.footL, [0, 0.9, 0]);
      }
      return p;
    }

    /* ---------------- 7C: poses for this game ---------------- */

    /** 7C: taps his fingertips together. He does this when he is nervous, which is whenever he is switched on. */
    function fidget(f) {
      const p = basePose();
      const gap = [1.0, 0.3, 1.0, 0.3][f];
      p.handR = [gap, 15.2, 3.4];
      p.handL = [-gap, 15.2, 3.4];
      p.headPitch = 0.1;
      p.eyeX = [0, 0, 1, 0][f];
      p.eye = f === 3 ? "half" : "open";
      p.antX = [0.4, -0.3, 0.4, -0.3][f];
      return p;
    }

    /** 7C: leans as far toward the other side of the line as a unit can without leaving its mark. */
    function lehn(f, fc) {
      const p = basePose();
      const side = fc === "sw" ? 1 : -1; // toward screen-left when he faces sw, screen-right when se
      p.sway = side * [0.2, 0.26][f];
      p.lean = 0.08;
      p.headRoll = side * 0.12;
      p.eyeX = fc === "sw" ? -1 : 1;
      p.antX = side * [1.0, 1.4][f];
      const out = [5.6, 13.6 + (f ? 0.4 : 0), 4.2];
      if (fc === "sw") p.handR = out;
      else p.handL = [-out[0], out[1], out[2]];
      return p;
    }

    /** 7C: the handshake, first try. He holds his hand where a hand goes: at his own height. */
    function hoch(f, fc) {
      const p = basePose();
      const h = [
        [4.4, 25.0, 3.2],
        [4.4, 25.6, 3.2],
      ][f];
      if (fc === "sw") p.handR = h;
      else p.handL = [-h[0], h[1], h[2]];
      p.eye = "happy";
      p.headRoll = fc === "sw" ? -0.08 : 0.08;
      p.antX = f ? 0.5 : -0.5;
      p.bob = f ? 0.4 : 0;
      return p;
    }

    /** 7C: looks down along his own arm and finds nobody at the end of it. */
    function runter(f, fc) {
      const p = hoch(0, fc);
      p.eye = f ? "wide" : "open";
      p.eyeY = 1;
      p.headPitch = 0.26;
      p.headRoll = 0;
      p.antX = 0;
      p.antY = f ? -0.6 : 0;
      p.bob = 0;
      return p;
    }

    /** 7C: the handshake that lands. Knees bent, hand down where V-TGM can reach it. */
    function tief(f, fc) {
      const p = basePose();
      p.bob = [-1.4, -2.6, -2.2, -2.2][f];
      p.lean = [0.16, 0.3, 0.26, 0.26][f];
      const h = [
        [4.6, 16.2, 5.6],
        [4.9, 13.2, 7.4],
        [4.7, 13.8, 7.0],
        [4.7, 13.8, 7.0],
      ][f];
      if (fc === "sw") p.handR = h;
      else p.handL = [-h[0], h[1], h[2]];
      p.eye = f < 1 ? "open" : f === 1 ? "wide" : "happy";
      p.eyeY = f === 0 ? 1 : 0;
      p.headPitch = [0.2, 0.1, 0.02, 0.02][f];
      p.antY = [0, 0.8, -0.4, 0][f];
      p.antX = [0, 0.3, -0.5, 0.5][f];
      return p;
    }

    // ---------------------------------------------------------------------------------------------
    // Assembly
    // ---------------------------------------------------------------------------------------------

    let cache = null;

    function buildR3mi() {
      if (cache) return cache;
      const frames = [];
      const seen = new Map();
      const anims = {};
      const addFrame = (px) => {
        const key = String.fromCharCode(...px);
        const hit = seen.get(key);
        if (hit !== undefined) return hit;
        frames.push(px);
        seen.set(key, frames.length - 1);
        return frames.length - 1;
      };
      const def = (name, n, fps, loop, facings, pose) => {
        for (const fc of facings) {
          const list = [];
          for (let f = 0; f < n; f++) list.push(addFrame(renderR3mi(pose(f, fc), FACING[fc])));
          anims[`${name}_${fc}`] = { frames: list, fps, loop };
        }
      };
      const ALL = ["se", "sw", "ne", "nw"],
        FRONT = ["se", "sw"];
      def("idle", 8, 6, true, ALL, idle);
      def("walk", 6, 10, true, ALL, walk);
      def("talk", 4, 6, true, ALL, talk);
      def("wave", 4, 8, true, FRONT, wave);
      def("note", 6, 6, false, FRONT, note);
      def("press", 5, 8, false, ALL, press);
      // 7C
      def("fidget", 4, 5, true, FRONT, fidget);
      def("lehn", 2, 2, true, FRONT, lehn);
      [UPPER, FORE] = [5.0, 4.8];
      def("hoch", 2, 3, true, FRONT, hoch);
      def("runter", 2, 2, false, FRONT, runter);
      def("tief", 4, 6, false, FRONT, tief);
      [UPPER, FORE] = [4.2, 4.0];
      const portraits = {};
      for (const m of Object.keys(FACES)) portraits[m] = renderPortraitR3mi(FACES[m]);
      cache = { w: W, h: H, ax: AX, ay: AY, frames, anims, portraits };
      return cache;
    }

    return buildR3mi;
  })();

  /* ==================================================================
   * V-TGM
   * ================================================================== */
  const buildVtgm = (function () {
    // ---------------------------------------------------------------------------------------------
    // V-TGM model
    // ---------------------------------------------------------------------------------------------

    const W = 20,
      H = 24,
      AX = 10,
      AY = 23;
    const ELEV = 0.42;

    const SPHERE = [7, 8, 9, 10, 27, 27];
    const HATCH = [6, 7, 8, 9, 10];
    const BLACK = [1, 2, 3, 4, 5];
    const RED = [17, 18, 19, 20];
    const GREY = [3, 4, 5, 6, 7];
    const INK = 1;
    const VISOR = 2;

    const ID_BODY = 1,
      ID_TUBE = 2,
      ID_ARM_R = 3,
      ID_ARM_L = 4,
      ID_LEG_R = 5,
      ID_LEG_L = 6,
      ID_HOSE = 7;
    const toneOf = (v) => (v <= 5 ? 0 : v <= 10 || v === 27 ? 1 : v >= 17 && v <= 20 ? 2 : 3);

    const R = 6.5; // sphere radius
    const CY = 9.5; // sphere centre height at rest
    /** Her left-rear, a bit more left than rear (120° from forward toward her left). */
    const TUBE_DIR = [-Math.sin((120 * Math.PI) / 180), 0, Math.cos((120 * Math.PI) / 180)];

    function openFace() {
      return { yaw: 0, lookU: 0, lookV: 0, lidTop: 1, lidLow: -1, lidTilt: 0, arch: 0, shut: false, pulse: 0, optic: 0.37, ring: 0.6 };
    }

    function basePose() {
      return {
        bob: 0,
        squash: 1,
        pitch: 0,
        roll: 0,
        face: openFace(),
        footR: [2.3, 0, 0.3],
        footL: [-2.3, 0, 0.3],
        handR: [R + 1.5, -3.6, 0.8],
        handL: [-R - 1.5, -3.6, 0.8],
        hoseFlex: 0,
      };
    }

    /** Optic + visor ring shading in eye-plane coordinates (u right, v up, radians on the sphere). */
    function eyeColor(f, u, v, detail = false) {
      const r = Math.hypot(u, v);
      if (detail && r >= f.ring && r < f.ring + 0.06) return 9;
      if (r >= f.ring) return -1;
      const ringEdge = f.ring - 0.09;
      if (r > ringEdge) return INK;
      const ou = u - f.lookU,
        ov = v - f.lookV;
      const orr = Math.hypot(ou, ov);
      if (orr >= f.optic) return VISOR;
      if (f.shut) return Math.abs(ov + 0.02) < 0.07 && Math.abs(ou) < f.optic * 0.85 ? 17 : VISOR;
      if (v > f.lidTop + f.lidTilt * u - f.arch * u * u || v < f.lidLow + f.arch * u * u) return VISOR;
      if (Math.hypot(ou + f.optic * 0.42, ov - f.optic * 0.42) < f.optic * 0.24) return f.pulse < 0 ? 19 : 20;
      const k = orr / f.optic;
      if (detail) return k < 0.3 ? 19 : k < 0.42 ? 18 : k < 0.52 ? 17 : k < 0.84 ? 18 : 17;
      if (f.pulse > 0) return k < 0.55 ? 20 : k < 0.8 ? 19 : 18;
      if (f.pulse < 0) return k < 0.4 ? 18 : 17;
      return k < 0.35 ? 19 : k < 0.75 ? 18 : 17;
    }

    /** Builds the sphere shader for a face orientation (RB = body rotation in character space). */
    function sphereShade(f, RB, seam, bias, detail = false) {
      const axis = unit(mv(RB, mv(rotY(f.yaw + bias), [0, 0.08, 1])));
      const eu = unit(mv(RB, mv(rotY(f.yaw + bias), [1, 0, 0])));
      const ev = unit(mv(RB, [0, 1, 0]));
      const axisFlat = unit(mv(RB, [0, 0.12, 1]));
      return (q, _n, lam) => {
        const d = unit(mv(RB, q));
        const fwd = dot(d, axis);
        if (fwd > 0.45) {
          const u = dot(d, eu),
            v = dot(d, ev) - dot(axis, ev) * fwd;
          const e = eyeColor(f, u, v, detail);
          if (e >= 0) return e;
        }
        const base = 0.3 + lam * 0.85;
        // Service hatch on the back (so the back views read as backs).
        const back = -dot(d, axisFlat);
        if (back > 0.88) {
          const k = Math.max(0, Math.min(4, Math.floor(base * 5)));
          return HATCH[back > 0.955 ? Math.max(0, k - 1) : Math.max(0, k - 3)];
        }
        if (seam && Math.abs(q[1] + 0.04) < 0.065) return ramp(SPHERE, base - 0.2);
        return ramp(SPHERE, base);
      };
    }

    const FOOT_KEY = { a: 6, b: 4, c: 3, d: 2 };
    const FOOT = {
      se: ["abb.", "bbbc"],
      sw: [".abb", "cbbb"],
      ne: [".abb", "bbc."],
      nw: ["abb.", ".bbc"],
    };
    function facingKey(yaw) {
      return Math.cos(yaw) > 0 ? (Math.sin(yaw) > 0 ? "se" : "sw") : Math.sin(yaw) > 0 ? "ne" : "nw";
    }

    /** A pixel-perfect polyline through dense samples; `col(k)` colours the k-th pixel (for bands). */
    function curve(c, pts, col, id) {
      const px = [];
      for (let s = 0; s < pts.length - 1; s++)
        for (let k = 0; k < 8; k++) {
          const p = mix(pts[s], pts[s + 1], k / 8);
          const i = pixX(c, p[0]),
            j = pixY(c, p[1]);
          const last = px[px.length - 1];
          if (!last || last[0] !== i || last[1] !== j) px.push([i, j, p[2]]);
        }
      const e = pts[pts.length - 1];
      px.push([pixX(c, e[0]), pixY(c, e[1]), e[2]]);
      // Drop L-corners so the line stays 1 px thin.
      const out = [];
      for (let k = 0; k < px.length; k++) {
        const a = out[out.length - 1],
          b = px[k + 1];
        if (a && b && Math.abs(a[0] - b[0]) === 1 && Math.abs(a[1] - b[1]) === 1) continue;
        if (a && a[0] === px[k][0] && a[1] === px[k][1]) continue;
        out.push(px[k]);
      }
      out.forEach(([i, j, z], k) => put(c, i, j, z, col(k), id));
    }

    /** Catmull-Rom through control points (dense). */
    function spline(cp, n) {
      const out = [];
      for (let s = 0; s < cp.length - 1; s++) {
        const p0 = cp[Math.max(0, s - 1)],
          p1 = cp[s],
          p2 = cp[s + 1],
          p3 = cp[Math.min(cp.length - 1, s + 2)];
        for (let k = 0; k < n; k++) {
          const t = k / n,
            t2 = t * t,
            t3 = t2 * t;
          const f = (a, b, cc, d) => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
          out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), f(p0[2], p1[2], p2[2], p3[2])]);
        }
      }
      out.push(cp[cp.length - 1]);
      return out;
    }

    function renderVtgm(p, yaw) {
      const c = canvas(W, H, AX + 0.5, AY - 1 + 0.5);
      const cam = camera(yaw, ELEV);
      const S = (q) => mv(cam, q);
      const prims = [];
      const ell = (cen, r, m, id, shade, clip = 0) => prims.push({ cyl: false, c: S(cen), m: mm(cam, m), r, clip, id, shade });
      const cyl = (cen, r, m, id, shade) => prims.push({ cyl: true, c: S(cen), m: mm(cam, m), r, clip: 0, id, shade });

      const sy = R * p.squash,
        sxz = R * (1 + (1 - p.squash) * 0.6);
      const C = [0, CY + p.bob - (R - sy), 0];
      const RB = mm(rotX(p.pitch), rotZ(p.roll));
      const B = (q) => add(C, mv(RB, q));

      // The sphere. The visor sits a little toward the camera from dead-ahead so the ring stays whole in 3/4 view.
      const bias = Math.cos(yaw) > 0 ? 0.36 * Math.sign(Math.sin(yaw)) : 0;
      ell(C, [sxz, sy, sxz], RB, ID_BODY, sphereShade(p.face, RB, true, bias));

      // Test tube on her left-rear, leaning outward a little.
      const tilt = 0.38;
      const tubeAxis = unit(add([0, Math.cos(tilt), 0], mul(TUBE_DIR, Math.sin(tilt))));
      const tubeC = B(add(mul(TUBE_DIR, R * 0.62), [0, R * 0.8, 0]));
      const tz = unit([TUBE_DIR[2], 0, -TUBE_DIR[0]]);
      const tx = unit([
        tubeAxis[1] * tz[2] - tubeAxis[2] * tz[1],
        tubeAxis[2] * tz[0] - tubeAxis[0] * tz[2],
        tubeAxis[0] * tz[1] - tubeAxis[1] * tz[0],
      ]);
      const TM = mm(RB, [...tx, ...tubeAxis, ...tz]);
      cyl(tubeC, [1.3, 3.4, 1.3], TM, ID_TUBE, (q, _n, lam) => {
        if (q[1] > 0.78) return ramp(GREY, 0.25 + lam * 0.9);
        return ramp(RED, 0.2 + lam * 0.95);
      });

      // Hands (claws).
      for (const [h, id] of [
        [p.handR, ID_ARM_R],
        [p.handL, ID_ARM_L],
      ])
        ell(B(h), [0.85, 0.85, 0.85], RB, id, (_q, _n, lam) => ramp([3, 4, 5, 6, 7], 0.2 + lam * 0.9));

      drawPrims(c, prims);

      // Chunky legs.
      const fk = facingKey(yaw);
      for (const [foot, side, id] of [
        [p.footR, 1, ID_LEG_R],
        [p.footL, -1, ID_LEG_L],
      ]) {
        const hip = B([side * 2.3, -R * 0.62, 0.2]);
        const sf = S(foot);
        const other = foot === p.footR ? p.footL : p.footR;
        // Grounded feet sit on the baseline (a lone support foot always touches it); a lift is added on top so it always shows.
        let fj = Math.max(AY - 2, Math.min(pixY(c, S([foot[0], 0, foot[2]])[1]), AY - 1));
        if (foot[1] < 0.3 && other[1] >= 0.3) fj = AY - 1;
        fj -= Math.round(foot[1] * Math.cos(ELEV));
        const ankle = [sf[0], c.oy - (fj - 1) - 0.5, S(add(foot, [0, 1.0, 0]))[2]];
        capsule(c, S(hip), ankle, 1.25, (_t, off) => (off < -0.4 ? 5 : off < 0.5 ? 4 : 3), id);
        stamp(c, pixX(c, sf[0]), fj, sf[2] + 1.6, FOOT[fk], FOOT_KEY, id, 2, 1);
      }

      // Segmented arms with red ribbing.
      for (const [h, side, id] of [
        [p.handR, 1, ID_ARM_R],
        [p.handL, -1, ID_ARM_L],
      ]) {
        const sh = B([side * R * 0.97, -0.8, 0.4]);
        const [el, hd] = ik(sh, B(h), 2.6, 2.5, mv(RB, [side, 0.2, -0.6]));
        const rib = (L) => (t, off) => (Math.floor(t * L * 1.1 + 0.4) % 3 === 2 ? (off < 0 ? 18 : 17) : off < 0 ? 5 : 3);
        capsule(c, S(sh), S(el), 0.8, rib(2.6), id);
        capsule(c, S(el), S(hd), 0.8, rib(2.5), id);
      }

      // Red-banded hose: from the tube's cap, arching over the top, into her right-front shoulder.
      const capTop = add(tubeC, mv(RB, mul(tubeAxis, 3.5)));
      // It lies low over the crown (a soft cable, never a handle) and plugs in on her right side.
      const end = B(mul(unit([0.86, 0.36, 0.36]), R * 0.98));
      const cp = [
        capTop,
        B([-2.2, R + 1.0 + p.hoseFlex, -2.2]),
        B([1.4, R + 0.8 + p.hoseFlex * 0.6, -0.6]),
        B([R * 0.8, R * 0.66, 0.9]),
        end,
      ];
      curve(c, spline(cp, 6).map(S), (k) => (k % 3 === 2 ? 18 : 4), ID_HOSE);

      contours(c, 1.2, () => INK, toneOf, ARMS);
      outline(c, INK);
      return c.px;
    }

    const ARMS = new Set([ID_ARM_R, ID_ARM_L]);

    // ---------------------------------------------------------------------------------------------
    // Animations
    // ---------------------------------------------------------------------------------------------

    const FACING = { se: Math.PI / 4, sw: -Math.PI / 4, ne: (3 * Math.PI) / 4, nw: (-3 * Math.PI) / 4 };

    function idle(f) {
      const p = basePose();
      // Slow blink: open, open, open, half, shut, half (3 fps).
      if (f === 3 || f === 5) p.face.lidTop = 0.02;
      if (f === 4) p.face.shut = true;
      return p;
    }

    function walk(f) {
      const p = basePose();
      // Two-footed hop: squash, launch, air, peak, fall, land.
      const bob = [-0.9, 0.5, 1.6, 2.0, 1.2, 0.1][f];
      const lift = [0, 0, 1.1, 1.4, 0.6, 0][f];
      p.bob = bob;
      p.squash = [0.92, 1.04, 1.02, 1.0, 1.0, 0.98][f];
      p.pitch = [0.02, 0.1, 0.06, 0, -0.04, -0.06][f];
      p.footR = [2.3, lift, 0.3];
      p.footL = [-2.3, lift, 0.3];
      const arm = [-0.6, -0.2, 1.0, 1.3, 0.6, -0.3][f];
      p.handR = [R + 1.5 + arm * 0.3, -3.6 + arm, 0.8];
      p.handL = [-R - 1.5 - arm * 0.3, -3.6 + arm, 0.8];
      p.hoseFlex = [-0.6, 0.2, 0.5, 0.2, -0.2, -0.5][f];
      return p;
    }

    function talk(f) {
      const p = basePose();
      p.face.pulse = [0, 1, 0, -1][f];
      if (f === 1) p.handR = [R + 1.2, -2.2, 1.6];
      if (f === 3) p.handL = [-R - 1.2, -2.2, 1.6];
      return p;
    }

    function fold(f) {
      const p = basePose();
      // Her right arm reaches up and forward, then folds something shut.
      p.handR = [
        [R + 0.4, 0.6, 3.4],
        [R * 0.55, R + 0.6, R * 0.45],
        [R * 0.4, 2.4, R + 1.3],
        [R * 0.55, -1.2, R + 0.9],
      ][f];
      p.pitch = [0.02, -0.05, 0.12, 0.06][f];
      p.bob = [0, 0.3, -0.3, 0][f];
      if (f === 2) p.face.lidTop = 0.12;
      return p;
    }

    function look(f) {
      const p = basePose();
      const u = [-0.17, -0.17, 0.17, 0][f];
      p.face.lookU = u;
      p.face.yaw = u * 0.6;
      return p;
    }

    function nod(f) {
      const p = basePose();
      p.pitch = [0.22, 0.38, 0.1][f];
      p.bob = [-0.2, -0.5, 0][f];
      p.hoseFlex = [-0.2, -0.4, 0][f];
      return p;
    }

    /* ---------------- 7C: poses for this game ---------------- */

    /** 7C: tips toward the other side of the line. For V-TGM this is a great deal of movement. */
    function lehn(f, fc) {
      const p = basePose();
      const side = fc === "se" ? -1 : 1; // toward screen-right when facing se, screen-left when sw
      p.roll = side * [0.12, 0.16][f];
      p.face.lookU = fc === "se" ? 0.14 : -0.14;
      p.face.yaw = p.face.lookU * 0.6;
      p.hoseFlex = f ? 0.2 : 0;
      return p;
    }

    /** 7C: jumps for the handshake. Crouch, launch, top with one hand up, fall, land. */
    function hopp(f, fc) {
      const p = basePose();
      p.bob = [-0.9, 1.6, 3.8, 1.8, -0.4][f];
      p.squash = [0.9, 1.06, 1.0, 1.0, 0.94][f];
      const lift = [0, 0.7, 2.8, 1.1, 0][f];
      p.footR = [2.3, lift, 0.3];
      p.footL = [-2.3, lift, 0.3];
      const up = [
        [R + 1.1, -1.8, 1.6],
        [R * 0.95, 2.6, 2.6],
        [R * 0.6, R + 2.4, R * 0.6],
        [R * 0.95, 2.2, 2.6],
        [R + 1.4, -3.2, 1.0],
      ][f];
      if (fc === "sw") p.handR = up;
      else p.handL = [-up[0], up[1], up[2]];
      p.pitch = [0.06, -0.08, -0.16, -0.06, 0.08][f];
      p.face.lookV = [0, 0.08, 0.14, 0.06, 0][f];
      p.face.pulse = f === 2 ? 1 : 0;
      p.hoseFlex = [-0.5, 0.3, 0.6, 0.2, -0.5][f];
      return p;
    }

    /** 7C: stays up there, hand out, a moment longer than gravity likes. */
    function oben(f, fc) {
      const p = hopp(2, fc);
      p.bob += f ? 0.3 : 0;
      p.face.pulse = 1;
      p.face.lidLow = -0.2;
      p.face.arch = 1.2;
      return p;
    }

    /** 7C: looks straight up at a hand that is a metre too high. */
    function hinauf(f) {
      const p = basePose();
      p.pitch = [-0.2, -0.26][f];
      p.face.lookV = 0.16;
      p.face.lidTop = f ? 0.07 : 1;
      return p;
    }

    // ---------------------------------------------------------------------------------------------
    // Portraits (32×32 close-ups, turned a little toward the dialogue text on the right)
    // ---------------------------------------------------------------------------------------------

    function face(o) {
      return { ...openFace(), optic: 0.33, ring: 0.54, ...o };
    }

    const MOODS = {
      neutral: { face: face({}), roll: 0, pitch: 0 },
      // Deadpan: a flat, half-lowered lid. The look.
      deadpan: { face: face({ lidTop: 0.07 }), roll: 0, pitch: 0 },
      // Soft: relaxed, a little smaller and lower, the sphere tipped.
      soft: { face: face({ optic: 0.31, lidTop: 0.15, lidLow: -0.2, arch: 1.4, lookV: -0.02 }), roll: 0.1, pitch: 0.06 },
      // Amused: deadpan, except the lower lid rises by a hair.
      amused: { face: face({ lidTop: 0.07, lidLow: -0.24, lookU: 0.02 }), roll: -0.04, pitch: 0 },
      // 7C. The eye-roll: the optic goes up and over, the sphere stays exactly where it is.
      eyeroll: { face: face({ lookV: 0.17, lookU: 0.08, lidTop: 0.3 }), roll: 0, pitch: -0.05 },
      // 7C. A slit, held. The longer it is held, the more it means.
      slit: { face: face({ lidTop: 0.045, lidLow: -0.045, arch: 0.5 }), roll: 0.03, pitch: 0.03 },
      // 7C. Caught off guard, which is rare: everything a size larger.
      wide: { face: face({ optic: 0.4, ring: 0.6, pulse: 1 }), roll: 0, pitch: -0.06 },
      // 7C. Looking away so as not to be seen looking.
      aside: { face: face({ lookU: -0.16, lidTop: 0.2, yaw: -0.12 }), roll: -0.05, pitch: 0.02 },
    };

    function renderPortraitVtgm(m) {
      const c = canvas(32, 32, 16, 18.5);
      const cam = camera(0.42, 0.14);
      const S = (q) => mv(cam, q);
      const RP = 11.0;
      const k = RP / R;
      const RB = mm(rotX(m.pitch), rotZ(m.roll));
      const B = (q) => mv(RB, q);
      const prims = [];

      // Legs peeking out below.
      for (const side of [1, -1])
        prims.push({
          cyl: true,
          c: S([side * 4.4, -11.4, 0.6]),
          m: cam,
          r: [2.0, 3.2, 2.0],
          clip: 0,
          id: side > 0 ? ID_LEG_R : ID_LEG_L,
          shade: (_q, _n, lam) => ramp(BLACK, 0.25 + lam * 0.9),
        });
      prims.push({
        cyl: false,
        c: [0, 0, 0],
        m: mm(cam, RB),
        r: [RP, RP, RP],
        clip: 0,
        id: ID_BODY,
        shade: sphereShade(m.face, RB, true, 0.3, true),
      });

      // Test tube behind her left shoulder.
      const tilt = 0.38;
      const tubeAxis = unit(add([0, Math.cos(tilt), 0], mul(TUBE_DIR, Math.sin(tilt))));
      const tubeC = B(add(mul(TUBE_DIR, RP * 0.62), [0, RP * 0.8, 0]));
      const tz = unit([TUBE_DIR[2], 0, -TUBE_DIR[0]]);
      const tx = unit([
        tubeAxis[1] * tz[2] - tubeAxis[2] * tz[1],
        tubeAxis[2] * tz[0] - tubeAxis[0] * tz[2],
        tubeAxis[0] * tz[1] - tubeAxis[1] * tz[0],
      ]);
      prims.push({
        cyl: true,
        c: S(tubeC),
        m: mm(cam, mm(RB, [...tx, ...tubeAxis, ...tz])),
        r: [1.3 * k, 3.4 * k, 1.3 * k],
        clip: 0,
        id: ID_TUBE,
        shade: (q, _n, lam) => {
          if (q[1] > 0.78) return ramp(GREY, 0.25 + lam * 0.9);
          if (Math.abs(q[1] - 0.2) < 0.08) return 17;
          return ramp(RED, 0.2 + lam * 0.95);
        },
      });
      drawPrims(c, prims);

      // Red-banded hose, low over the crown, into her right side.
      const capTop = add(tubeC, mv(RB, mul(tubeAxis, 3.5 * k)));
      const cp = [
        capTop,
        B([-2.2 * k, RP + 1.0 * k, -2.2 * k]),
        B([1.4 * k, RP + 0.8 * k, -0.6 * k]),
        B([RP * 0.8, RP * 0.66, 0.9 * k]),
        B(mul(unit([0.86, 0.36, 0.36]), RP * 0.98)),
      ];
      const pts = spline(cp, 10).map(S);
      let run = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i],
          b = pts[i + 1];
        const band = Math.floor(run / 1.7) % 3 === 2;
        capsule(c, a, b, 0.85, (_t, off) => (band ? (off < 0 ? 18 : 17) : off < 0 ? 5 : 4), ID_HOSE);
        run += Math.hypot(b[0] - a[0], b[1] - a[1]);
      }
      contours(c, 1.2, () => INK, toneOf);
      outline(c, INK);
      return c.px;
    }

    // ---------------------------------------------------------------------------------------------
    // Assembly
    // ---------------------------------------------------------------------------------------------

    let cache = null;

    function buildVtgm() {
      if (cache) return cache;
      const frames = [];
      const seen = new Map();
      const anims = {};
      const addFrame = (px) => {
        const key = String.fromCharCode(...px);
        const hit = seen.get(key);
        if (hit !== undefined) return hit;
        frames.push(px);
        seen.set(key, frames.length - 1);
        return frames.length - 1;
      };
      const def = (name, n, fps, loop, facings, pose) => {
        for (const fc of facings) {
          const list = [];
          for (let f = 0; f < n; f++) list.push(addFrame(renderVtgm(pose(f, fc), FACING[fc])));
          anims[`${name}_${fc}`] = { frames: list, fps, loop };
        }
      };
      const ALL = ["se", "sw", "ne", "nw"],
        FRONT = ["se", "sw"];
      def("idle", 6, 3, true, ALL, idle);
      def("walk", 6, 10, true, ALL, walk);
      def("talk", 4, 6, true, ALL, talk);
      def("fold", 4, 6, false, FRONT, fold);
      def("look", 4, 4, false, FRONT, look);
      def("nod", 3, 6, false, FRONT, nod);
      // 7C
      def("lehn", 2, 2, true, FRONT, lehn);
      def("hopp", 5, 9, false, FRONT, hopp);
      def("oben", 2, 4, true, FRONT, oben);
      def("hinauf", 2, 2, false, FRONT, hinauf);
      const portraits = {};
      for (const m of Object.keys(MOODS)) portraits[m] = renderPortraitVtgm(MOODS[m]);
      cache = { w: W, h: H, ax: AX, ay: AY, frames, anims, portraits };
      return cache;
    }

    return buildVtgm;
  })();

  root.ACTORS = { r3mi: buildR3mi, vtgm: buildVtgm };
})(typeof window !== "undefined" ? window : globalThis);
