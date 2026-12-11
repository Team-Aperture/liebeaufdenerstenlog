/* =====================================================================
 * scenes.js — the rooms of Archive 7C, drawn on the 320x180 stage.
 *
 * Paper, ink and one pink lamp. Every room is painted in two halves:
 * the parts that never move are baked once into an offscreen canvas,
 * the rest is redrawn each frame from a view model that game.js builds
 * out of the save (see render()). Nothing in here decides anything;
 * it only shows what the story position says.
 *
 * ROOMS
 *   archive  the records room: printer, desk, outgoing-mail tray
 *   leak     recording 1: a rain-damaged photo, then two camera feeds
 *   charge   recording 2: a charging station with one working outlet
 *   form     recording 3: the form itself, the stamp field, two ink pads
 *   secret   something that should not be watching
 * ===================================================================== */
"use strict";

window.SCENES = (function () {
  const W = ART.VIEW_W, H = ART.VIEW_H;
  const R = (ctx, x, y, w, h, c) => ART.rect(ctx, x, y, w, h, c);

  const C = {
    ink: "#2b1630", inkSoft: "#5a3a5e", inkBlue: "#2c3f78",
    paper: "#f4ecd9", paperShade: "#dccfb3", paperDark: "#b9a98a", paperBack: "#e6dbc2",
    wall0: "#1d0d1a", wall1: "#2c1428", wall2: "#3c1d36", wall3: "#4e2745",
    pink: "#ff5d9e", pinkSoft: "#ff9ec4", pinkDim: "#a23a6b",
    wood0: "#2d1712", wood1: "#4a281c", wood2: "#6a3c27", wood3: "#8c5536",
    metal0: "#2a2c38", metal1: "#474b5c", metal2: "#6e7387", metal3: "#a2a8bb", metal4: "#d4d8e3",
    red: "#e0473f", redDark: "#8f2621", green: "#2ecf62", greenDark: "#1b7a3b",
    amber: "#ffc857", amberDark: "#a8741f", white: "#fffaf0",
    rain: "#9fc3d6", rainHi: "#d6ecf5",
    tile0: "#1e2d33", tile1: "#2a3d44", tile2: "#365058"
  };

  /* ------------------------------------------------------------------
   * Small drawing helpers
   * ------------------------------------------------------------------ */
  function line(ctx, x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let g = 0; g < 600; g++) {
      R(ctx, x0, y0, 1, 1, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function poly(ctx, x, y, pts, c, maxX) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (maxX != null && a[0] > maxX) break;
      line(ctx, x + a[0], y + a[1], x + Math.min(b[0], maxX == null ? b[0] : maxX), y + b[1], c);
    }
  }

  function disc(ctx, cx, cy, r, c) {
    for (let dy = -r; dy <= r; dy++) {
      const dx = Math.floor(Math.sqrt(r * r - dy * dy));
      R(ctx, cx - dx, cy + dy, dx * 2 + 1, 1, c);
    }
  }

  function ring(ctx, cx, cy, r, c, dotted) {
    const n = Math.max(12, Math.round(r * 6.3));
    for (let i = 0; i < n; i++) {
      if (dotted && i % 3 === 2) continue;
      const a = (i / n) * Math.PI * 2;
      R(ctx, Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1, c);
    }
  }

  function frame(ctx, x, y, w, h, c) {
    R(ctx, x, y, w, 1, c); R(ctx, x, y + h - 1, w, 1, c);
    R(ctx, x, y, 1, h, c); R(ctx, x + w - 1, y, 1, h, c);
  }

  function dottedFrame(ctx, x, y, w, h, c) {
    for (let i = 0; i < w; i += 2) { R(ctx, x + i, y, 1, 1, c); R(ctx, x + i, y + h - 1, 1, 1, c); }
    for (let i = 0; i < h; i += 2) { R(ctx, x, y + i, 1, 1, c); R(ctx, x + w - 1, y + i, 1, 1, c); }
  }

  function dither(ctx, x, y, w, h, c, step) {
    const s = step || 2;
    for (let j = 0; j < h; j++) {
      for (let i = ((y + j) % 2) * (s >> 1); i < w; i += s) R(ctx, x + i, y + j, 1, 1, c);
    }
  }

  const wrap = (v, span) => ((v % span) + span) % span;
  const textC = (ctx, str, cx, y, s, c) => ART.text(ctx, str, Math.round(cx - ART.textWidth(str, s) / 2), y, s, c);

  /* A pane of the old 3x5 face, word-wrapped to a width. */
  function textBlock(ctx, str, x, y, maxW, c) {
    const words = String(str).split(" ");
    let row = "", yy = y;
    words.forEach((w) => {
      const tryRow = row ? row + " " + w : w;
      if (ART.textWidth(tryRow, 1) > maxW && row) { ART.text(ctx, row, x, yy, 1, c); yy += 8; row = w; }
      else row = tryRow;
    });
    if (row) ART.text(ctx, row, x, yy, 1, c);
    return yy + 8;
  }

  /* ------------------------------------------------------------------
   * Effects: bursts and a colour wash. Nothing ambient: particles only
   * ever exist for a second after something happened.
   * ------------------------------------------------------------------ */
  let particles = [];
  function burst(x, y, n, color, kind) {
    for (let i = 0; i < (n || 10); i++) {
      if (particles.length > 160) particles.shift();
      const a = Math.random() * Math.PI * 2, sp = 20 + Math.random() * 46;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 12, life: 0.7 + Math.random() * 0.5,
                       age: 0, color: color || C.amber, kind: kind || "spark" });
    }
  }
  function updateParticles(dt) {
    particles.forEach((p) => { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; });
    particles = particles.filter((p) => p.age < p.life);
  }
  function drawParticles(ctx) {
    particles.forEach((p) => {
      if (p.kind === "crumb") R(ctx, p.x, p.y, 1, 1, p.color);
      else if (p.kind === "drop") R(ctx, p.x, p.y, 1, 2, p.color);
      else { R(ctx, p.x, p.y, 1, 1, p.color); if (p.age < p.life * 0.4) R(ctx, p.x - 1, p.y, 3, 1, p.color); }
    });
  }

  let flash = { a: 0, color: "#ffffff" };
  function setFlash(color, a) { flash = { a: a || 0.6, color: color || "#ffffff" }; }

  /* Block dissolve between rooms. */
  const CELL = 8, COLS = W / CELL, ROWS = Math.ceil(H / CELL);
  const order = [];
  for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) {
    order.push(Math.min(1, ((cx + cy) / (COLS + ROWS)) * 0.7 + (((cx * 73 + cy * 151) % 97) / 97) * 0.45));
  }
  let trans = { active: false, k: 0, dir: 1, onSwap: null };
  function beginTransition(onSwap) { trans = { active: true, k: 0, dir: 1, onSwap: onSwap }; }
  function updateTransition(dt) {
    if (!trans.active) return;
    trans.k += dt * (trans.dir > 0 ? 3.4 : -2.6);
    if (trans.dir > 0 && trans.k >= 1) {
      trans.k = 1; trans.dir = -1;
      const f = trans.onSwap; trans.onSwap = null; if (f) f();
    } else if (trans.dir < 0 && trans.k <= 0) { trans.k = 0; trans.active = false; }
  }
  function drawTransition(ctx) {
    if (!trans.active) return;
    let i = 0;
    for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++, i++) {
      if (order[i] < trans.k) R(ctx, cx * CELL, cy * CELL, CELL, CELL, "#12080f");
    }
  }

  /* ------------------------------------------------------------------
   * Baked layers
   * ------------------------------------------------------------------ */
  const baked = {};
  function bake(key, paint) {
    if (baked[key]) return baked[key];
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    paint(g);
    baked[key] = c;
    return c;
  }

  /* ------------------------------------------------------------------
   * The units
   * ------------------------------------------------------------------ */
  function unit(ctx, vm, who, x, foot, scale) {
    const p = (vm.poses && vm.poses[who]) || "neutral/idle";
    const parts = p.split("/");
    HOSTS.set(who, parts[0], parts[1]);
    return HOSTS.draw(ctx, who, x, foot, scale, { t: vm.t, talking: vm.speaker === who && vm.typing });
  }

  /* ------------------------------------------------------------------
   * The form. Drawn the same way on the archive desk and in recording 3.
   * ------------------------------------------------------------------ */
  const SIG_R = [[0, 8], [3, 2], [5, 9], [8, 3], [10, 8], [12, 4], [15, 9], [17, 2], [19, 8], [22, 5], [26, 6], [30, 4], [34, 6]];
  const SIG_R2 = [[2, 11], [33, 10]];
  const SIG_V = [[0, 9], [4, 1], [7, 9], [10, 3], [13, 9], [15, 5], [20, 5], [22, 1], [24, 9], [28, 6], [33, 6]];

  function signature(ctx, who, x, y, maxX, fade) {
    const c = who === "r3mi" ? (fade ? "#8ad6a3" : C.greenDark) : (fade ? "#e9a29c" : C.redDark);
    if (who === "r3mi") { poly(ctx, x, y, SIG_R, c, maxX); poly(ctx, x, y, SIG_R2, c, maxX); }
    else poly(ctx, x, y, SIG_V, c, maxX);
  }

  function crumbs(ctx, x, y, n) {
    for (let i = 0; i < n; i++) {
      R(ctx, x + ((i * 7) % 34), y + 3 + ((i * 5) % 9), 1 + (i % 2), 1, i % 3 ? "#c9b9c6" : "#e7c3d4");
    }
  }

  function witnessMark(ctx, who, x, y) {
    const c = who === "r3mi" ? C.greenDark : C.redDark;
    ring(ctx, x + 7, y + 7, 6, c);
    ring(ctx, x + 7, y + 7, 4, c, true);
    ART.text(ctx, who === "r3mi" ? "R" : "V", x + 6, y + 5, 1, c);
  }

  /**
   * One copy of the maintenance log.
   *   opts: { lang, sig, view, fx, stampsField: fn | null, small }
   */
  function formSheet(ctx, x, y, w, h, o) {
    const v = o.view || {};
    const fx = o.fx || {};
    const L = o.lang === "en";
    const light = v.light ? 1 : 0;

    /* paper with a soft shadow */
    R(ctx, x + 3, y + 3, w, h, "#00000055");
    R(ctx, x, y, w, h, light ? "#fffbe8" : C.paper);
    R(ctx, x, y + h - 3, w, 3, C.paperShade);
    R(ctx, x + w - 2, y, 2, h, C.paperShade);
    if (light) { dither(ctx, x + 2, y + 2, w - 4, h - 4, "#fff3b0", 4); }

    /* header */
    ART.text(ctx, L ? "MAINTENANCE LOG" : "WARTUNGSPROTOKOLL", x + 6, y + 6, 1, C.inkSoft);
    ART.text(ctx, "7C-0001", x + w - 6 - ART.textWidth("7C-0001", 1), y + 6, 1, C.inkSoft);
    R(ctx, x + 6, y + 13, w - 12, 1, C.paperDark);
    for (let i = 0; i < 3; i++) R(ctx, x + 6, y + 17 + i * 4, (w - 12) * (0.9 - i * 0.18), 1, C.paperDark);

    /* the field */
    const fy = y + 32, fh = h - 62, fx0 = x + 10, fw = w - 20;
    ART.text(ctx, L ? "RESPONSIBLE UNIT" : "VERANTWORTLICHE EINHEIT", fx0, fy - 7, 1, C.ink);
    frame(ctx, fx0, fy, fw, fh, C.ink);
    const resp = v.joint ? 1 : v.resp != null ? v.resp : 2;
    ART.text(ctx, (L ? "COUNT " : "ANZAHL ") + resp, x + w - 10 - ART.textWidth((L ? "COUNT " : "ANZAHL ") + resp, 1), fy + fh + 4, 1,
             resp === 1 ? C.greenDark : C.redDark);

    const sx = fx0 + Math.round(fw / 2) - 38, sy = fy + Math.round(fh / 2) - 6;
    if (o.stampsField) {
      o.stampsField(ctx, fx0, fy, fw, fh);
    } else if (v.joint) {
      const big = fh >= 50;
      if (big) EMBLEM.draw(ctx, fx0 + (fw >> 1) - 23, fy + (fh >> 1) - 23, {});
      else EMBLEM.draw(ctx, fx0 + (fw >> 1) - 7, fy + (fh >> 1) - 7, { variant: "badge" });
    } else {
      /* the two signatures on the one line */
      R(ctx, fx0 + 6, sy + 12, fw - 12, 1, C.paperDark);
      const sig = o.sig;
      const eraseP = fx.erase == null ? 1 : fx.erase;
      const zero = v.resp === 0 && !sig;
      const drawSig = (who, xx) => {
        const erased = sig && sig !== "fold" && sig !== who;
        if (!erased) { signature(ctx, who, xx, sy, null, zero); return; }
        if (eraseP < 1) {
          signature(ctx, who, xx, sy, 34 - Math.round(34 * eraseP), false);
          const ex = xx + 34 - Math.round(34 * eraseP);
          R(ctx, ex - 2, sy - 3, 7, 14, "#f2a7c3"); R(ctx, ex - 2, sy - 3, 7, 4, "#5a6bb0");
        }
        crumbs(ctx, xx, sy, Math.round(14 * eraseP));
      };
      drawSig("r3mi", sx);
      drawSig("vtgm", sx + 42);
    }

    /* the witness box */
    if (!o.small) {
      const wx = x + 8, wy = y + h - 24;
      ART.text(ctx, L ? "WITNESS" : "ZEUGE", wx, wy, 1, C.inkSoft);
      frame(ctx, wx + 34, wy - 4, 18, 18, C.paperDark);
      if (v.witness && (o.sig === "r3mi" || o.sig === "vtgm")) {
        witnessMark(ctx, o.sig === "r3mi" ? "vtgm" : "r3mi", wx + 36, wy - 2);
      }
    }

    /* the folded margin, and what is on its back */
    if (v.fold && o.sig === "fold") {
      const p = fx.fold == null ? 1 : fx.fold;
      const fw2 = Math.round((w * 0.62) * p);
      const flapX = x + w - fw2;
      R(ctx, flapX, y + 26, fw2, h - 46, light ? "#f6eecf" : C.paperBack);
      R(ctx, flapX, y + 26, 1, h - 46, C.paperDark);
      R(ctx, flapX + 1, y + 26, 1, h - 46, "#ffffff");
      dither(ctx, flapX + 2, y + 26, Math.min(6, fw2 - 2), h - 46, C.paperShade, 2);
      if (v.oldStamp && p >= 1) {
        const cx = flapX + Math.round(fw2 / 2), cy = y + 26 + Math.round((h - 46) / 2);
        ring(ctx, cx, cy, 15, light ? "#b68fb0" : "#cbb4c4", true);
        ring(ctx, cx, cy, 13, light ? "#b68fb0" : "#d6c4cf");
      }
      if (light) {
        /* backlit: both signatures show through, inside the old ring */
        const cx = x + Math.round(w / 2), cy = fy + Math.round(fh / 2);
        ring(ctx, cx, cy, 16, "#c89ab9", true);
        poly(ctx, cx - 15, cy - 5, SIG_V.map((p2) => [p2[0] * 0.42, p2[1]]), "#e3928b");
        poly(ctx, cx + 1, cy - 5, SIG_R.map((p2) => [p2[0] * 0.42, p2[1]]), "#73c48f");
      }
    }
  }

  /* ------------------------------------------------------------------
   * ARCHIVE
   * ------------------------------------------------------------------ */
  function paintArchive(g) {
    /* wall, lit pink from above */
    R(g, 0, 0, W, 140, C.wall1);
    R(g, 0, 0, W, 8, C.wall0);
    dither(g, 0, 8, W, 6, C.wall0, 3);
    for (let y = 18; y < 140; y += 30) dither(g, 0, y, W, 1, C.wall2, 4);
    /* glow pool behind the desk */
    for (let r = 70; r > 20; r -= 10) dither(g, 160 - r, 40 + (70 - r) / 2, r * 2, 90 - (70 - r), r > 50 ? C.wall2 : C.wall3, 3);

    /* shelves of boxes */
    const shelf = (y, from, to) => {
      R(g, from, y, to - from, 3, C.wood2); R(g, from, y + 3, to - from, 1, C.wood0);
      let x = from + 2, i = 0;
      while (x < to - 10) {
        const bw = 9 + ((i * 7) % 6), bh = 14 + ((i * 5) % 6);
        const col = ["#5b3448", "#4a2f4f", "#6b3c3c", "#3f3555", "#5a4140"][i % 5];
        R(g, x, y - bh, bw, bh, col);
        R(g, x, y - bh, bw, 1, "#8a5b70");
        R(g, x + 2, y - bh + 4, bw - 4, 3, "#d8c7b5");
        x += bw + 1; i++;
      }
    };
    [[44, 4, 82], [78, 4, 82], [112, 4, 82], [44, 238, 316], [78, 238, 316], [112, 238, 316]].forEach((s) => shelf(s[0], s[1], s[2]));

    /* the neon: a heart and the sector code */
    const hx = 148, hy = 14;
    ART.heart(g, hx, hy, 3, C.pinkDim);
    ART.heart(g, hx + 1, hy + 1, 2, C.pink);
    ART.text(g, "7C", hx + 18, hy + 4, 2, C.pinkSoft);

    /* cork board with three old photos: the rest of the sector */
    R(g, 96, 34, 48, 34, C.wood1); R(g, 97, 35, 46, 32, "#a8743f");
    dither(g, 97, 35, 46, 32, "#c08a4c", 3);
    [["petra", 99], ["nando", 114], ["mysti", 129]].forEach(([name, px], i) => {
      R(g, px, 38 + (i % 2), 13, 15, C.white);
      g.save();
      g.beginPath(); g.rect(px + 1, 39 + (i % 2), 11, 10); g.clip();
      R(g, px + 1, 39 + (i % 2), 11, 10, "#cfd8e8");
      ART.sprite(g, name, px - 2, 38 + (i % 2), { scale: 1 });
      g.restore();
      R(g, px + 5, 37 + (i % 2), 3, 2, C.red);
    });
    R(g, 176, 38, 26, 18, C.paper); R(g, 178, 41, 18, 1, C.paperDark); R(g, 178, 45, 14, 1, C.paperDark); R(g, 178, 49, 20, 1, C.paperDark);
    R(g, 188, 36, 3, 2, C.green);

    /* floor */
    R(g, 0, 140, W, 40, C.wood0);
    for (let y = 144; y < H; y += 6) R(g, 0, y, W, 1, "#3a1d16");
    for (let i = 0; i < 9; i++) R(g, (i * 41) % W, 146 + (i % 5) * 6, 14, 1, "#4d2a1f");
    dither(g, 110, 141, 100, 3, "#5e2a3e", 3);

    /* printer cabinet, desk, tray cabinet */
    R(g, 84, 116, 50, 26, C.wood1); R(g, 84, 116, 50, 2, C.wood3); R(g, 88, 124, 42, 1, C.wood0);
    R(g, 136, 120, 52, 4, C.wood3); R(g, 136, 124, 52, 2, C.wood1);
    R(g, 139, 126, 3, 16, C.wood1); R(g, 182, 126, 3, 16, C.wood1);
    R(g, 190, 116, 48, 26, C.wood1); R(g, 190, 116, 48, 2, C.wood3); R(g, 194, 124, 40, 1, C.wood0);
    /* desk lamp */
    R(g, 172, 108, 2, 12, C.metal1); R(g, 166, 104, 12, 5, C.pinkDim); R(g, 167, 104, 10, 1, C.pinkSoft);
  }

  function printer(ctx, vm, x, y) {
    const v = vm.view;
    R(ctx, x, y + 6, 42, 16, C.metal3);
    R(ctx, x, y + 6, 42, 2, C.metal4);
    R(ctx, x + 2, y, 38, 7, C.metal2);
    R(ctx, x + 4, y + 2, 30, 2, C.metal0);                    /* paper slot */
    R(ctx, x, y + 20, 42, 2, C.metal1);
    /* counter */
    R(ctx, x + 27, y + 10, 13, 9, "#14231c");
    const n = String(v.counter || 0).padStart(3, "0");
    ART.text(ctx, n, x + 28, y + 12, 1, v.counter >= 3 ? C.amber : "#7dfab4");
    ART.text(ctx, vm.lang === "en" ? "COPIES" : "KOPIEN", x + 2, y + 12, 1, C.metal0);
    /* a sheet coming out */
    const p = vm.fx.print;
    if (p != null && p < 1) {
      const out = Math.round(p * 14);
      R(ctx, x + 6, y + 3 - out, 26, out, C.paper);
      R(ctx, x + 9, y + 5 - out, 18, 1, C.paperDark);
    }
    const cp = vm.fx.copies;
    if (v.copies && !v.slide) {
      const k = cp == null ? 1 : cp;
      for (let i = 0; i < 2; i++) {
        if (k > i * 0.5) {
          const yy = y - 4 - i * 3 - Math.round(Math.min(1, (k - i * 0.5) * 2) * 4);
          R(ctx, x + 8 + i * 4, yy, 20, 8, C.paper); R(ctx, x + 10 + i * 4, yy + 2, 12, 1, C.paperDark);
        }
      }
    }
  }

  function tray(ctx, vm, x, y, state) {
    R(ctx, x, y + 6, 40, 12, C.metal1);
    for (let i = 0; i < 40; i += 4) R(ctx, x + i, y + 6, 1, 12, C.metal2);
    R(ctx, x, y + 6, 40, 1, C.metal3);
    ART.text(ctx, vm.lang === "en" ? "OUT" : "AUS", x + 2, y + 20, 1, C.paperDark);
    /* lamp */
    const blink = state === "blink" || state === "dest" || state === "done";
    const on = blink && (vm.reduced || Math.floor(vm.t * 2.2) % 2 === 0);
    R(ctx, x + 32, y, 6, 5, C.metal0);
    R(ctx, x + 33, y + 1, 4, 3, on ? C.amber : "#4b3a22");
    if (on) { R(ctx, x + 31, y - 1, 1, 1, C.amber); R(ctx, x + 38, y - 1, 1, 1, C.amber); }
    /* recipient field */
    if (state === "dest") {
      R(ctx, x - 6, y - 14, 52, 11, "#0c1a22");
      frame(ctx, x - 6, y - 14, 52, 11, "#3a6a80");
      ART.text(ctx, (vm.lang === "en" ? "TO:" : "AN:") + " ▒▒-III", x - 4, y - 11, 1, "#9fe0ff");
    }
    if (state === "done") {
      for (let i = 0; i < 3; i++) {
        R(ctx, x + 6 + i * 9, y + 2 - i, 8, 6, i === 2 ? "#e9e2ff" : C.paper);
        R(ctx, x + 7 + i * 9, y + 4 - i, 5, 1, i === 2 ? "#7c8ad8" : C.paperDark);
      }
    }
  }

  function archive(ctx, vm) {
    const v = vm.view, st = vm.story;
    ctx.drawImage(bake("archive", paintArchive), 0, 0);
    /* desk lamp light */
    if (!vm.reduced && Math.sin(vm.t * 0.7) > 0.98) dither(ctx, 150, 109, 40, 10, C.pinkDim, 4);
    printer(ctx, vm, 88, 94);
    tray(ctx, vm, 194, 98, vm.trayState);
    /* the form on the desk once it is joint */
    if (v.joint && !v.paper) {
      R(ctx, 146, 112, 26, 9, C.paper);
      EMBLEM.draw(ctx, 152, 103, { variant: "badge" });
    }

    unit(ctx, vm, "r3mi", 22, 178, 2);
    unit(ctx, vm, "vtgm", 254, 178, 2);

    /* copies handed over */
    if (v.slide) {
      const k = vm.fx.slide == null ? 1 : vm.fx.slide;
      const sheet = (sx, ccol) => { R(ctx, sx, 128, 14, 10, C.paper); R(ctx, sx + 2, 130, 8, 1, C.paperDark); R(ctx, sx + 10, 129, 3, 3, ccol); };
      if (v.slide === 1) {
        const ease = vm.reduced ? 1 : Math.min(1, k);
        sheet(Math.round(70 + ease * 40), C.green);
        sheet(Math.round(236 - ease * 40), C.red);
      } else {
        sheet(70, C.red);
        sheet(236, C.green);
      }
    }

    if (v.paper) {
      const p = vm.fx.paper == null ? 1 : Math.min(1, vm.fx.paper);
      const yy = Math.round(22 + (1 - p) * 150);
      formSheet(ctx, 70, yy, 180, 128, { lang: vm.lang, sig: st.choices.sig, view: v, fx: vm.fx });
    }
  }

  /* ------------------------------------------------------------------
   * LEAK: the photo, then the camera feeds
   * ------------------------------------------------------------------ */
  const HITS_LEAK = {
    toolbox: { x: 38, y: 130, w: 34, h: 26 },
    bucket: { x: 238, y: 130, w: 28, h: 24 },
    sign: { x: 268, y: 104, w: 34, h: 50 }
  };

  function paintLeak(g) {
    R(g, 0, 0, W, H, "#232a36");
    /* wall tiles */
    for (let y = 16; y < 138; y += 10) {
      R(g, 0, y, W, 1, "#2d3646");
      for (let x = (y / 10) % 2 ? 0 : 10; x < W; x += 20) R(g, x, y, 1, 10, "#2d3646");
    }
    /* the pipe */
    R(g, 0, 28, W, 8, "#5c6476"); R(g, 0, 28, W, 2, "#8a93a8"); R(g, 0, 35, W, 1, "#3a4050");
    R(g, 150, 25, 20, 14, "#6e7790"); R(g, 150, 25, 20, 2, "#a1aac0");
    R(g, 153, 39, 3, 2, "#3a4050"); R(g, 164, 39, 3, 2, "#3a4050");
    /* floor, wet */
    R(g, 0, 138, W, 42, "#1a2029");
    for (let y = 142; y < 174; y += 5) R(g, 0, y, W, 1, "#222b37");
    dither(g, 0, 140, W, 32, "#2f3c4f", 5);
    /* the dry spot, matte and pale */
    R(g, 136, 148, 42, 12, "#3b3a3a");
    R(g, 137, 147, 40, 1, "#4a4846");
    dither(g, 136, 148, 42, 12, "#4a4846", 3);
  }

  function photoFrame(ctx, vm) {
    /* water damage and a cream border: this is a print, not a window */
    R(ctx, 0, 0, W, 5, "#efe4cc"); R(ctx, 0, H - 9, W, 9, "#efe4cc");
    R(ctx, 0, 0, 5, H, "#efe4cc"); R(ctx, W - 5, 0, 5, H, "#efe4cc");
    dither(ctx, 5, 5, 60, 22, "#c9b48c", 3);
    dither(ctx, 238, 140, 77, 31, "#b9a27a", 4);
    dither(ctx, 0, 0, 30, 12, "#c7a978", 2);
    ART.text(ctx, vm.lang === "en" ? "7C / LEAK / 03:12" : "7C / LECK / 03:12", 8, H - 7, 1, "#9d8a6a");
  }

  function toolbox(ctx, x, y, open, t) {
    R(ctx, x, y + 6, 28, 12, "#d0782c"); R(ctx, x, y + 6, 28, 2, "#f0a050"); R(ctx, x, y + 16, 28, 2, "#8a4a18");
    R(ctx, x + 11, y + 2, 6, 2, "#5a3010"); R(ctx, x + 10, y + 2, 1, 4, "#5a3010"); R(ctx, x + 17, y + 2, 1, 4, "#5a3010");
    if (open) {
      const lift = Math.round(open * 6);
      R(ctx, x, y + 6 - lift - 2, 28, 3, "#e08a38");
      R(ctx, x + 4, y + 2 - lift * 2, 16, 12, C.paper);
      for (let i = 0; i < 4; i++) R(ctx, x + 6, y + 5 - lift * 2 + i * 2, 10 - (i % 2) * 3, 1, C.inkBlue);
      ART.text(ctx, "14", x + 22, y - lift * 2, 1, C.white);
    }
  }

  function bucket(ctx, x, y, wob) {
    const dx = Math.round(wob);
    R(ctx, x + 2 + dx, y + 2, 18, 14, "#8d95a6");
    R(ctx, x + dx, y + 14, 22, 3, "#b5bccb");
    R(ctx, x + 2 + dx, y + 2, 18, 2, "#6e7587");
    R(ctx, x + 6 + dx, y + 6, 4, 3, "#6e7587");               /* the dent */
    R(ctx, x + 7 + dx, y + 7, 2, 1, "#5a6070");
    R(ctx, x + 4 + dx, y + 4, 1, 9, "#c8cfdd");
  }

  function crookedSign(ctx, x, y, tilt, label) {
    const tt = Math.round(tilt);
    /* bent into a gutter: two panels meeting at a fold */
    for (let i = 0; i < 26; i++) {
      const bend = i < 13 ? Math.round(i * 0.35) : Math.round((26 - i) * 0.35);
      R(ctx, x + i + Math.round((26 - i) / 26 * tt), y + bend, 1, 24 - bend, i % 13 === 12 ? "#b08a12" : "#f0c419");
    }
    R(ctx, x + 2, y + 6, 22, 9, "#f7d84a");
    ART.text(ctx, "!", x + 4, y + 8, 1, C.ink);
    ART.text(ctx, label, x + 9, y + 8, 1, C.ink);
    R(ctx, x + 3, y + 24, 2, 10, "#8a6a12"); R(ctx, x + 21, y + 24, 2, 10, "#8a6a12");
  }

  function rainOver(ctx, t, x0, x1, y0, y1, n, reduced) {
    for (let i = 0; i < n; i++) {
      const s = i * 97.13;
      const x = x0 + wrap(s * 3.7, x1 - x0);
      const y = y0 + wrap(s * 7.3 + (reduced ? 0 : t * 150), y1 - y0);
      R(ctx, x, y, 1, 3, i % 5 ? C.rain : C.rainHi);
    }
  }

  function leak(ctx, vm) {
    const v = vm.view, st = vm.story;
    if (v.camera && st.camView) return cameraFeed(ctx, vm, st.camView);
    ctx.drawImage(bake("leak", paintLeak), 0, 0);
    const insp = vm.fx.inspect || {};
    const k = (id) => (insp.id === id && insp.p < 1 ? insp.p : 0);
    const L = vm.lang === "en";

    toolbox(ctx, 42, 134, st.inspected.toolbox ? Math.max(k("toolbox") ? Math.min(1, k("toolbox") * 3) : 1, 0) : 0, vm.t);
    bucket(ctx, 242, 136, k("bucket") ? Math.sin(k("bucket") * 18) * 2 : 0);
    crookedSign(ctx, 272, 112, k("sign") ? Math.sin(k("sign") * 14) * 3 : 0, L ? "WET" : "NASS");
    if (k("bucket")) for (let i = 0; i < 3; i++) R(ctx, 244 + i * 8, 152 + ((vm.t * 40 + i * 7) % 8), 1, 2, C.rainHi);

    unit(ctx, vm, "r3mi", 86, 154, 2);
    unit(ctx, vm, "vtgm", 182, 154, 2);
    /* the drip from the joint and the indoor rain over everything but
     * the middle, where the two of them were holding things */
    rainOver(ctx, vm.t, 20, 132, 40, 150, 34, vm.reduced);
    rainOver(ctx, vm.t, 182, 300, 40, 150, 34, vm.reduced);
    rainOver(ctx, vm.t, 154, 168, 40, 140, 6, vm.reduced);

    /* hints on the three objects while the photo is being examined */
    if (vm.interact === "inspect") {
      Object.keys(HITS_LEAK).forEach((id) => {
        const h = HITS_LEAK[id];
        const done = st.inspected[id];
        const hov = vm.hover === id || vm.focusObj === id;
        if (hov) dottedFrame(ctx, h.x - 1, h.y - 1, h.w + 2, h.h + 2, C.amber);
        const mx = h.x + (h.w >> 1) - 1, my = h.y - 9 + (vm.reduced ? 0 : Math.round(Math.sin(vm.t * 3 + h.x) * 1));
        if (done) { R(ctx, mx - 1, my + 3, 2, 2, C.green); R(ctx, mx + 1, my + 1, 2, 2, C.green); R(ctx, mx + 3, my - 1, 1, 2, C.green); }
        else ART.text(ctx, "?", mx, my, 1, C.amber);
      });
    }

    photoFrame(ctx, vm);

    if (v.camera && !st.camView) {
      /* both feeds still broken */
      ctx.save(); ctx.globalAlpha = 0.6; R(ctx, 0, 0, W, H, "#0b0d14"); ctx.restore();
      [["R-3MI", 52, C.green], ["V-TGM", 176, C.red]].forEach(([name, x, c]) => {
        R(ctx, x, 54, 92, 64, "#05060a"); frame(ctx, x, 54, 92, 64, C.metal2);
        for (let i = 0; i < 70; i++) {
          const nx = x + 2 + ((i * 37 + Math.floor(vm.t * (vm.reduced ? 0 : 24)) * 13) % 88);
          const ny = 56 + ((i * 53 + Math.floor(vm.t * (vm.reduced ? 0 : 30)) * 7) % 60);
          R(ctx, nx, ny, 2, 1, i % 3 ? "#3a3f4f" : "#7b8296");
        }
        ART.text(ctx, (L ? "CAM " : "KAM ") + name, x + 4, 58, 1, c);
        textC(ctx, L ? "NO SIGNAL" : "KEIN SIGNAL", x + 46, 84, 1, C.metal3);
      });
    }
  }

  function cameraFeed(ctx, vm, which) {
    const L = vm.lang === "en";
    const t = vm.t;
    const p = vm.fx.restore == null ? 1 : vm.fx.restore;
    if (which === "his") {
      /* from up high: looking down at her, the bucket held over the paper */
      R(ctx, 0, 0, W, H, "#1c232e");
      for (let i = 0; i < 9; i++) line(ctx, 160 + (i - 4) * 12, 40, 160 + (i - 4) * 60, H, "#262f3d");
      for (let y = 60; y < H; y += 14 + (y - 60) / 5) R(ctx, 0, Math.round(y), W, 1, "#262f3d");
      /* crate with the instructions */
      R(ctx, 108, 132, 70, 30, "#6a4a2a"); R(ctx, 108, 132, 70, 3, "#8a6a40");
      R(ctx, 116, 120, 50, 18, C.paper); R(ctx, 116, 136, 50, 2, C.paperShade);
      for (let i = 0; i < 6; i++) R(ctx, 120, 123 + i * 2, 30 + ((i * 7) % 12), 1, C.inkBlue);
      ART.text(ctx, "9.", 152, 129, 1, C.red);
      /* her, holding the bucket upside down over it */
      HOSTS.set("vtgm", "neutral", "panic");
      HOSTS.draw(ctx, "vtgm", 170, 178, 3, { t: t });
      R(ctx, 128, 70, 30, 6, "#b5bccb"); R(ctx, 130, 76, 26, 16, "#8d95a6"); R(ctx, 136, 80, 5, 4, "#6e7587");
      for (let i = 0; i < 12; i++) {
        const s = i * 41.3;
        const x = 116 + wrap(s * 2.9, 56), y = wrap(s * 5.1 + (vm.reduced ? 0 : t * 140), 70);
        R(ctx, x, y, 1, 3, C.rain);
        if (x > 126 && x < 160 && y > 60) R(ctx, x + (x < 143 ? -6 : 6), 68 + (y % 6), 1, 1, C.rainHi);
      }
      rainOver(ctx, t, 0, 110, 0, H, 24, vm.reduced);
      rainOver(ctx, t, 190, W, 0, H, 24, vm.reduced);
    } else {
      /* from down low: him, holding the bent sign into the drip */
      R(ctx, 0, 0, W, H, "#1a1f2a");
      for (let i = 0; i < 8; i++) line(ctx, 160, 200, (i - 1) * 50, 0, "#232a37");
      R(ctx, 0, 6, W, 6, "#5c6476"); R(ctx, 0, 6, W, 1, "#8a93a8");
      HOSTS.set("r3mi", "neutral", "panic");
      HOSTS.draw(ctx, "r3mi", 110, 196, 3, { t: t });
      /* the sign, bent into a gutter, water running off to the left */
      for (let i = 0; i < 60; i++) R(ctx, 104 + i, 30 + Math.round(Math.abs(i - 30) * 0.12), 1, 6, i === 30 ? "#b08a12" : "#f0c419");
      for (let i = 0; i < 10; i++) {
        const k2 = wrap(i * 0.1 + (vm.reduced ? 0 : t * 0.9), 1);
        R(ctx, 160 - Math.round(k2 * 58), 31 + Math.round(Math.abs(30 - k2 * 58) * 0.12) - 1, 2, 1, C.rainHi);
      }
      for (let i = 0; i < 14; i++) R(ctx, 98 - (i % 3), 36 + wrap(i * 11 + (vm.reduced ? 0 : t * 120), 140), 1, 4, C.rain);
      rainOver(ctx, t, 0, 90, 0, H, 20, vm.reduced);
      /* her own shell in the corner, the open port, dry */
      disc(ctx, 300, 200, 70, "#1b1620");
      disc(ctx, 300, 200, 68, "#ded9d0");
      R(ctx, 252, 150, 12, 6, "#1b1620"); R(ctx, 254, 151, 8, 4, "#ff6f61");
      if (!vm.reduced && Math.floor(t * 3) % 2) R(ctx, 255, 152, 6, 2, "#ffb0a8");
    }
    /* restoration static clears over the first second */
    if (p < 1) {
      for (let i = 0; i < Math.round((1 - p) * 260); i++) {
        R(ctx, (i * 97 + Math.floor(t * 60) * 31) % W, (i * 57 + Math.floor(t * 50) * 17) % H, 3, 1, i % 2 ? "#6b7183" : "#1b1e28");
      }
    }
    /* REC overlay */
    const c = which === "his" ? C.green : C.red;
    [[6, 6], [W - 14, 6], [6, H - 14], [W - 14, H - 14]].forEach(([x, y], i) => {
      R(ctx, x, y, 8, 1, c); R(ctx, i % 2 ? x + 7 : x, y, 1, 8, c);
    });
    if (vm.reduced || Math.floor(t * 1.5) % 2 === 0) disc(ctx, 20, 20, 2, C.red);
    ART.text(ctx, "REC  " + (L ? "CAM " : "KAM ") + (which === "his" ? "R-3MI" : "V-TGM"), 26, 18, 1, c);
    ART.text(ctx, "03:12:" + String(Math.floor(t * 7) % 60).padStart(2, "0"), W - 52, 18, 1, c);
    ctx.save(); ctx.globalAlpha = 0.12;
    for (let y = 0; y < H; y += 2) R(ctx, 0, y, W, 1, "#000000");
    ctx.restore();
  }

  /* ------------------------------------------------------------------
   * CHARGE: one outlet, two seats, one night
   * ------------------------------------------------------------------ */
  const SEAT = [103, 183];

  function paintCharge(g) {
    R(g, 0, 0, W, 124, C.tile1);
    for (let y = 0; y < 124; y += 12) {
      R(g, 0, y, W, 1, C.tile0);
      for (let x = (y / 12) % 2 ? 0 : 12; x < W; x += 24) R(g, x, y, 1, 12, C.tile0);
    }
    dither(g, 0, 100, W, 24, C.tile0, 3);
    R(g, 0, 124, W, 56, "#1b1d24");
    for (let y = 128; y < H; y += 7) R(g, 0, y, W, 1, "#23262f");
    /* the outlet panel: one socket, one taped over */
    R(g, 36, 70, 30, 22, C.metal2); R(g, 36, 70, 30, 1, C.metal3);
    R(g, 40, 75, 8, 8, C.metal0); R(g, 42, 77, 1, 3, "#111"); R(g, 45, 77, 1, 3, "#111");
    R(g, 53, 75, 8, 8, C.metal0);
    line(g, 52, 74, 62, 84, "#e0c070"); line(g, 62, 74, 52, 84, "#e0c070");
    R(g, 40, 86, 3, 3, "#3cf28a");
    /* lamps */
    [SEAT[0], SEAT[1]].forEach((x) => { R(g, x - 1, 0, 2, 26, C.metal1); R(g, x - 7, 26, 14, 4, C.metal2); });
  }

  function seat(ctx, cx, folded) {
    if (folded) {
      R(ctx, cx - 4, 96, 8, 30, C.metal1); R(ctx, cx - 4, 96, 8, 1, C.metal3);
      R(ctx, cx - 1, 126, 2, 12, C.metal0);
      return;
    }
    R(ctx, cx - 22, 98, 44, 16, "#3e5a8c"); R(ctx, cx - 22, 98, 44, 2, "#5a7ab0");
    R(ctx, cx - 24, 120, 48, 6, "#3e5a8c"); R(ctx, cx - 24, 120, 48, 1, "#5a7ab0");
    R(ctx, cx - 20, 126, 3, 12, C.metal0); R(ctx, cx + 17, 126, 3, 12, C.metal0);
  }

  function battery(ctx, vm, who, cx, topY, pct) {
    const name = who === "r3mi" ? "R-3MI" : "V-TGM";
    const label = name + " " + pct + "%";
    const w = ART.textWidth(label, 1) + 6;
    const x = Math.round(cx - w / 2);
    R(ctx, x, topY - 14, w, 12, "#0d1014cc");
    ART.text(ctx, label, x + 3, topY - 12, 1, C.white);
    R(ctx, x + 3, topY - 5, w - 6, 2, "#333");
    R(ctx, x + 3, topY - 5, Math.round((w - 6) * pct / 100), 2, who === "r3mi" ? C.green : C.red);
  }

  function charge(ctx, vm) {
    const v = vm.view, st = vm.story, L = vm.lang === "en";
    const play = st.play || { moment: v.moment || 0, mode: v.mode || "room" };
    const inPlay = vm.interact === "playback";
    const moment = inPlay ? play.moment : (v.moment != null ? v.moment : play.moment);
    const mode = inPlay ? play.mode : (v.mode || "room");
    const M = STORY.moments[moment];

    ctx.drawImage(bake("charge", paintCharge), 0, 0);
    /* the clock */
    R(ctx, 134, 8, 52, 16, "#0c1014"); frame(ctx, 134, 8, 52, 16, C.metal1);
    ART.text(ctx, M.time, 141, 11, 2, "#ff7a6b");

    if (v.clock) {
      R(ctx, 226, 18, 30, 40, "#8a8f9c"); R(ctx, 226, 18, 30, 2, "#b3b8c4");
      disc(ctx, 241, 30, 7, C.white); line(ctx, 241, 30, 241, 25, C.ink); line(ctx, 241, 30, 245, 31, C.ink);
      R(ctx, 230, 42, 22, 3, C.metal0); R(ctx, 230, 48, 22, 3, C.metal0);
      R(ctx, 236, 39, 4, 9, C.paper); R(ctx, 243, 46, 4, 8, C.paper);
    }

    if (mode === "trace") {
      /* the tidy graph the facility keeps quoting */
      R(ctx, 26, 34, 268, 112, C.paper); R(ctx, 26, 144, 268, 2, C.paperShade);
      for (let x = 46; x < 290; x += 12) R(ctx, x, 46, 1, 88, "#e2d6bd");
      for (let y = 46; y < 134; y += 11) R(ctx, 46, y, 244, 1, "#e2d6bd");
      R(ctx, 46, 46, 1, 88, C.ink); R(ctx, 46, 133, 244, 1, C.ink);
      ART.text(ctx, L ? "OPERATIONAL" : "EINSATZBEREIT", 32, 37, 1, C.ink);
      ART.text(ctx, "100%", 28, 47, 1, C.inkSoft); ART.text(ctx, "0%", 34, 129, 1, C.inkSoft);
      R(ctx, 47, 50, 242, 2, C.red);
      ART.text(ctx, L ? "SENSOR: OUTLET 1" : "MESSPUNKT: STECKDOSE 1", 150, 37, 1, C.redDark);
      const xs = [60, 168, 276];
      STORY.moments.forEach((m, i) => {
        ART.text(ctx, m.time, xs[i] - 10, 137, 1, i === moment ? C.ink : C.paperDark);
        if (i === moment) {
          for (let y = 47; y < 133; y += 2) R(ctx, xs[i], y, 1, 1, C.inkBlue);
          R(ctx, xs[i] - 2, 49, 5, 5, C.inkBlue);
        }
      });
      textC(ctx, L ? "BOTH UNITS FULLY OPERATIONAL" : "BEIDE EINHEITEN VOLL EINSATZBEREIT", 168, 100, 1, C.inkSoft);
      return;
    }

    /* room view */
    const quiet = v.seat;
    const seats = M.seats;
    seat(ctx, SEAT[0], false);
    seat(ctx, SEAT[1], seats[1] === null && !quiet);
    if (v.tag) {
      line(ctx, SEAT[0] - 22, 104, SEAT[0] - 28, 112, C.paperDark);
      R(ctx, SEAT[0] - 42, 110, 28, 9, "#f2dc9a"); frame(ctx, SEAT[0] - 42, 110, 28, 9, "#b0904a");
      ART.text(ctx, L ? "BROKEN" : "DEFEKT", SEAT[0] - 40, 112, 1, C.redDark);
    }
    if (v.blanket) {
      for (let y = 0; y < 3; y++) for (let x = 0; x < 10; x++) R(ctx, 112 + x * 8, 160 + y * 5, 8, 5, (x + y) % 2 ? C.white : "#d0463f");
      R(ctx, 182, 148, 8, 16, "#5a6bb0"); R(ctx, 182, 146, 8, 3, C.metal3);
      ART.text(ctx, "M", 184, 153, 1, C.white);
    }

    const cableTo = M.cable;
    const occupant = [seats[0], quiet ? "vtgm" : seats[1]];
    const pos = {};
    occupant.forEach((who, i) => { if (who) pos[who] = SEAT[i]; });
    if (!pos.vtgm) pos.vtgm = 258;
    if (!pos.r3mi) pos.r3mi = 258;

    /* lamps: on above the seat whose unit is plugged in */
    [0, 1].forEach((i) => {
      const lit = occupant[i] === cableTo;
      R(ctx, SEAT[i] - 6, 30, 12, 2, lit ? C.amber : "#5a4a2a");
      if (lit) dither(ctx, SEAT[i] - 14, 32, 28, 20, "#f5d27a", 4);
      ART.text(ctx, lit ? (L ? "ON" : "AN") : (L ? "OFF" : "AUS"), SEAT[i] + 10, 28, 1, lit ? C.amber : C.metal2);
    });

    const size = { r3mi: 48, vtgm: 56 };
    const head = {};
    ["r3mi", "vtgm"].forEach((who) => {
      const x = pos[who] - size[who] / 2;
      unit(ctx, vm, who, x, 150, 2);
      head[who] = who === "r3mi" ? 150 - 71 : 150 - 58;
    });
    /* the cable from the one live socket to whoever has the turn */
    const tx = pos[cableTo], ty = cableTo === "r3mi" ? 112 : 118;
    const midY = 130;
    line(ctx, 44, 81, 44, midY, C.ink); line(ctx, 44, midY, tx - 6, midY, C.ink); line(ctx, tx - 6, midY, tx - 2, ty, C.ink);
    R(ctx, tx - 3, ty - 1, 3, 3, C.amber);

    ["r3mi", "vtgm"].forEach((who) => battery(ctx, vm, who, pos[who], head[who], M.charge[who]));
  }

  /* ------------------------------------------------------------------
   * FORM: recording 3, the field and the stamps
   * ------------------------------------------------------------------ */
  /* Where the hands meet for grid point (gx, gy), in stage pixels. */
  const GRID = { x0: 128, y0: 66, step: 8 };
  const seamX = (gx) => GRID.x0 + gx * GRID.step;
  const contactY = (gy) => GRID.y0 + gy * GRID.step;
  const PADS = { a: { x: 4, y: 128, w: 58, h: 46 }, b: { x: 258, y: 128, w: 58, h: 46 } };
  const FIELD = { x: 92, y: 40, w: 136, h: 104 };

  function gridPoint(px, py) {
    const gx = Math.round((px - GRID.x0) / GRID.step);
    const gy = Math.round((py - GRID.y0) / GRID.step);
    return { x: Math.max(0, Math.min(LOGIC.GRID_W - 1, gx)), y: Math.max(0, Math.min(LOGIC.GRID_H - 1, gy)) };
  }

  function paintDesk(g) {
    R(g, 0, 0, W, H, C.wood1);
    for (let y = 0; y < H; y += 9) { R(g, 0, y, W, 1, C.wood0); dither(g, 0, y + 3, W, 1, C.wood2, 5); }
    for (let i = 0; i < 14; i++) R(g, (i * 67) % W, (i * 23) % H, 18, 1, C.wood2);
  }

  function inkPad(ctx, vm, which) {
    const p = PADS[which];
    const s = vm.story.stamps;
    const held = s && s.sel === which;
    const placed = s && s[which];
    const col = which === "a" ? C.redDark : C.greenDark;
    R(ctx, p.x + 2, p.y + 24, p.w - 4, 20, C.metal0);
    R(ctx, p.x + 4, p.y + 26, p.w - 8, 16, col);
    dither(ctx, p.x + 4, p.y + 26, p.w - 8, 16, which === "a" ? "#b2352f" : "#26a052", 3);
    if (!placed || held) {
      const lift = held ? (vm.reduced ? 6 : 6 + Math.round(Math.sin(vm.t * 5))) : 0;
      const bx = p.x + (which === "a" ? 6 : 22), by = p.y + 6 - lift;
      /* the stamp: a wooden handle on a block with the face showing */
      R(ctx, bx + 8, by - 2, 14, 10, C.wood3); R(ctx, bx + 8, by - 2, 14, 2, "#b07a4c");
      R(ctx, bx + 4, by + 8, 22, 12, C.wood2); R(ctx, bx + 4, by + 8, 22, 1, C.wood3);
      /* the face: its half of the small badge, at double size */
      const off = which === "a" ? 0 : -7;
      EMBLEM.pixels(which, "badge").forEach(([x, y, i]) =>
        R(ctx, bx + 7 + (x + off) * 2, by + 21 + y * 2 - 30, 2, 2, EMBLEM.PALETTES.warm[i]));
    } else {
      ART.text(ctx, "OK", p.x + p.w - 14, p.y + 30, 1, C.white);
    }
    if (held || vm.hover === "pad" + which) dottedFrame(ctx, p.x, p.y, p.w, p.h, C.amber);
    const name = which === "a" ? "V-TGM" : "R-3MI";
    ART.text(ctx, name, p.x + 4, p.y + p.h - 2 - 5, 1, C.white);
  }

  function stampsField(ctx, vm) {
    const s = vm.story.stamps;
    return function () {
      /* grid points */
      for (let gy = 0; gy < LOGIC.GRID_H; gy++) {
        for (let gx = 0; gx < LOGIC.GRID_W; gx++) R(ctx, seamX(gx), contactY(gy), 1, 1, C.paperDark);
      }
      if (!s) return;
      const aligned = s.a && s.b && s.a.x === s.b.x && s.a.y === s.b.y;
      const drawHalf = (which, p, alpha) => EMBLEM.draw(ctx, seamX(p.x) - EMBLEM.SEAM, contactY(p.y) - EMBLEM.CONTACT,
                                                         { layer: which, alpha: alpha });
      if (s.a && !(s.sel === "a" && vm.drag)) drawHalf("a", s.a, s.sel === "a" ? 0.45 : 1);
      if (s.b && !(s.sel === "b" && vm.drag)) drawHalf("b", s.b, s.sel === "b" ? 0.45 : 1);
      if (aligned && s.done) {
        const sp = vm.fx.spark;
        if (sp != null && sp < 1 && !vm.reduced) {
          EMBLEM.draw(ctx, seamX(s.a.x) - EMBLEM.SEAM, contactY(s.a.y) - EMBLEM.CONTACT, { variant: "lit" });
        } else {
          EMBLEM.draw(ctx, seamX(s.a.x) - EMBLEM.SEAM, contactY(s.a.y) - EMBLEM.CONTACT, { layer: "spark" });
        }
      }
      /* the stamp in hand, at the cursor or under the pointer */
      if (s.sel && !s.done) {
        const at = vm.drag ? gridPoint(vm.drag.x, vm.drag.y) : s.cur;
        drawHalf(s.sel, at, 0.7);
        const cx = seamX(at.x), cy = contactY(at.y);
        R(ctx, cx - 4, cy, 9, 1, C.amber); R(ctx, cx, cy - 4, 1, 9, C.amber);
      }
    };
  }

  function formRoom(ctx, vm) {
    const v = vm.view, st = vm.story, L = vm.lang === "en";
    ctx.drawImage(bake("desk", paintDesk), 0, 0);
    if (v.clock || st.choices.note === "shift") {
      R(ctx, 6, 6, 28, 30, "#8a8f9c"); disc(ctx, 20, 16, 6, C.white);
      line(ctx, 20, 16, 20, 12, C.ink); line(ctx, 20, 16, 23, 17, C.ink);
      R(ctx, 10, 26, 20, 3, C.metal0);
    }
    /* the annotation's leftovers, below the outbox badge and above R-3MI */
    if (st.choices.note === "chair") {
      R(ctx, 276, 56, 30, 4, "#3e5a8c"); R(ctx, 276, 40, 4, 30, "#3e5a8c"); R(ctx, 302, 60, 3, 16, C.metal0); R(ctx, 278, 60, 3, 16, C.metal0);
      line(ctx, 290, 60, 292, 68, C.paperDark);
      R(ctx, 280, 68, 28, 9, "#f2dc9a"); ART.text(ctx, L ? "BROKEN" : "DEFEKT", 282, 70, 1, C.redDark);
    }
    if (st.choices.note === "picnic") {
      R(ctx, 270, 62, 40, 4, "#c9a26a"); R(ctx, 270, 62, 40, 1, "#e6c48e");
      line(ctx, 274, 66, 282, 80, "#8a6a3a"); line(ctx, 306, 66, 298, 80, "#8a6a3a");
      line(ctx, 282, 66, 274, 80, "#8a6a3a"); line(ctx, 298, 66, 306, 80, "#8a6a3a");
      R(ctx, 286, 50, 7, 12, "#5a6bb0"); R(ctx, 286, 48, 7, 3, C.metal3);
    }

    const interacting = vm.interact === "stamps" || (st.stamps && (st.stamps.a || st.stamps.b));
    formSheet(ctx, 64, 8, 192, 162, {
      lang: vm.lang, sig: st.choices.sig, view: Object.assign({}, v, { joint: v.joint && !interacting }), fx: vm.fx,
      stampsField: interacting ? stampsField(ctx, vm) : null
    });

    unit(ctx, vm, "vtgm", -2, 180, 2);
    unit(ctx, vm, "r3mi", 274, 180, 2);
    inkPad(ctx, vm, "a");
    inkPad(ctx, vm, "b");

    if (v.sign) crookedSign(ctx, 14, 52, 0, L ? "WET" : "NASS");
  }

  /* ------------------------------------------------------------------
   * SECRET
   * ------------------------------------------------------------------ */
  function secretRoom(ctx, vm) {
    R(ctx, 0, 0, W, H, "#02040a");
    const p = vm.fx.secret == null ? 1 : Math.min(1, vm.fx.secret);
    const flick = vm.reduced ? 1 : (p < 1 ? (Math.random() > 0.3 ? 1 : 0.4) : 1);
    ctx.save();
    ctx.globalAlpha = flick * Math.min(1, p * 1.5);
    EMBLEM.draw(ctx, 160 - 47, 12, { palette: "cold", scale: 2 });
    ctx.restore();
    const lines = STORY.secret.slice(0, vm.secretShown || 0);
    lines.forEach((l, i) => textC(ctx, l[vm.lang], 160, 116 + i * 12, 1, i === 4 ? "#ff6b6b" : "#9fd8ff"));
    ctx.save(); ctx.globalAlpha = 0.18;
    for (let y = 0; y < H; y += 2) R(ctx, 0, y, W, 1, "#000000");
    ctx.restore();
  }

  /* ------------------------------------------------------------------
   * Overlays shared by every room
   * ------------------------------------------------------------------ */
  function chapterCard(ctx, vm) {
    const n = vm.view.card;
    if (!n) return;
    const p = vm.fx.card == null ? 1 : Math.min(1, vm.fx.card * 2.5);
    const yy = Math.round(54 - (1 - p) * 30);
    ctx.save(); ctx.globalAlpha = Math.min(1, p) * 0.9;
    R(ctx, 0, yy - 8, W, 72, "#14080fee");
    ctx.restore();
    R(ctx, 0, yy - 8, W, 1, C.pink); R(ctx, 0, yy + 63, W, 1, C.pink);
    textC(ctx, vm.ui.chapterN + " " + n, 160, yy + 6, 2, C.pinkSoft);
    textC(ctx, vm.ui.records[n - 1], 160, yy + 28, 2, C.white);
    textC(ctx, "7C-0001 / " + n + "/3", 160, yy + 50, 1, C.pinkDim);
  }

  function trayBadge(ctx, vm) {
    if (vm.room === "archive" || vm.room === "secret" || vm.trayState === "idle") return;
    R(ctx, W - 54, 4, 50, 11, "#0c0d14dd");
    const on = vm.reduced || Math.floor(vm.t * 2.2) % 2 === 0;
    R(ctx, W - 51, 7, 4, 4, on ? C.amber : "#4b3a22");
    ART.text(ctx, vm.lang === "en" ? "OUTBOX" : "AUSGANG", W - 45, 7, 1, C.paperShade);
    if (vm.trayState === "dest") {
      R(ctx, W - 76, 17, 72, 11, "#0c1a22");
      ART.text(ctx, (vm.lang === "en" ? "TO:" : "AN:") + " ▒▒-III", W - 73, 20, 1, "#9fe0ff");
    }
  }

  /* ------------------------------------------------------------------
   * Entry points
   * ------------------------------------------------------------------ */
  const ROOMS = { archive: archive, leak: leak, charge: charge, form: formRoom, secret: secretRoom };

  /**
   * vm: { room, t, view, story, lang, ui, poses, speaker, typing, fx,
   *       interact, hover, focusObj, drag, reduced, trayState, secretShown }
   */
  function render(ctx, vm) {
    (ROOMS[vm.room] || archive)(ctx, vm);
    chapterCard(ctx, vm);
    trayBadge(ctx, vm);
    drawParticles(ctx);
    if (flash.a > 0.01) {
      ctx.save(); ctx.globalAlpha = Math.min(0.8, flash.a);
      R(ctx, 0, 0, W, H, flash.color); ctx.restore();
    }
    drawTransition(ctx);
    if (vm.room !== "secret") {
      ctx.save(); ctx.globalAlpha = 0.06;
      for (let y = 0; y < H; y += 3) R(ctx, 0, y, W, 1, "#000000");
      ctx.restore();
    }
  }

  /** What is under a stage pixel, for pointer input. */
  function hitTest(vm, x, y) {
    const inside = (r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    if (vm.room === "leak" && vm.interact === "inspect") {
      for (const id of Object.keys(HITS_LEAK)) if (inside(HITS_LEAK[id])) return id;
    }
    if (vm.room === "form" && vm.interact === "stamps") {
      if (inside(PADS.a)) return "pada";
      if (inside(PADS.b)) return "padb";
      if (inside(FIELD)) return "field";
    }
    return null;
  }

  function title(ctx, t, reduced) {
    ctx.drawImage(bake("title", (g) => {
      const stops = [[0, "#33174a"], [30, "#6d2a63"], [62, "#b23f70"], [92, "#e86a86"]];
      stops.forEach((s, i) => {
        const y1 = i + 1 < stops.length ? stops[i + 1][0] : 124;
        R(g, 0, s[0], W, y1 - s[0], s[1]);
        if (i) dither(g, 0, s[0], W, 2, stops[i - 1][1], 2);
      });
      disc(g, 160, 96, 34, "#ffd98f");
      for (let y = 82; y < 130; y += 5) R(g, 126, y, 69, 2, "#b23f70");
      for (let x = 0; x < W; x++) { const h = 124 + Math.round(Math.sin(x * 0.02) * 5); R(g, x, h, 1, H - h, "#3b1d43"); }
      for (let i = 1; i < 9; i++) R(g, 0, Math.round(130 + i * i * 0.8), W, 1, "#7a3a6b");
      for (let i = -8; i <= 8; i++) line(g, W / 2 + i * 6, 130, W / 2 + i * 40, H, "#7a3a6b");
    }), 0, 0);
    if (reduced) return;
    for (let i = 0; i < 6; i++) {
      const s = i * 61.7;
      ART.heart(ctx, wrap(s * 9.1 + Math.sin(t + i) * 9, W), wrap(s * 3.7 - t * 8, 120) + 6, 1, "#ff8ab5");
    }
  }

  function update(dt) {
    updateParticles(dt);
    updateTransition(dt);
    HOSTS.update(dt);
    if (flash.a > 0) flash.a = Math.max(0, flash.a - dt * 2.2);
  }

  return {
    W: W, H: H,
    render: render,
    update: update,
    title: title,
    hitTest: hitTest,
    gridPoint: gridPoint,
    seamX: seamX,
    contactY: contactY,
    HITS_LEAK: HITS_LEAK,
    PADS: PADS,
    burst: burst,
    flash: setFlash,
    beginTransition: beginTransition,
    inTransition: () => trans.active,
    clearParticles: () => { particles = []; }
  };
})();
