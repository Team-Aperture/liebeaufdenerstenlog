/* =====================================================================
 * stage.js — draws the room, the two units and everything that moves.
 *
 * The room itself is baked once per light stage by room.js: palette
 * indices and a depth value for every pixel. Each frame this file
 *   1. takes the bake (or dithers from one light stage to the next),
 *   2. redraws the faces that change (screen, boards, beacon),
 *   3. puts the two units in, pixel by pixel against the depth buffer,
 *      so they stand behind the table and in front of the wall,
 *   4. adds the markers that say what can be touched.
 *
 * It knows nothing about the story. game.js hands it a plain "view"
 * (distance, light stage, who talks, which clip) and asks where things
 * are on screen.
 * ===================================================================== */
"use strict";

(function (root) {
  const K = root.KA, ROOM = root.ROOM;
  const C = K.C;
  const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];

  /** For every palette colour, the palette colour nearest to a darker version of it. */
  const DARKER = (function () {
    const P = K.PALETTE_RGB, out = new Uint8Array(P.length);
    for (let i = 0; i < P.length; i++) {
      const r = P[i][0] * 0.56, g = P[i][1] * 0.56, b = P[i][2] * 0.6;
      let best = 0, bd = 1e9;
      for (let j = 0; j < P.length; j++) {
        const d = (P[j][0] - r) * (P[j][0] - r) + (P[j][1] - g) * (P[j][1] - g) + (P[j][2] - b) * (P[j][2] - b);
        if (d < bd) { bd = d; best = j; }
      }
      out[i] = best;
    }
    return out;
  })();

  const WALK_SPEED = 20;           // world units per second
  const FADE_MS = 700;

  function create(canvas) {
    const built = ROOM.build();
    const bakes = {};
    const bakeOf = (s) => bakes[s] || (bakes[s] = ROOM.bake(built, s));
    const first = bakeOf(3);
    const W = first.w, H = first.h, OX = first.ox, OY = first.oy;
    const depth = first.depth;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(W, H);
    const out32 = new Uint32Array(img.data.buffer);
    const frame = new Uint8Array(W * H);
    const PAL = K.PALETTE_U32;
    const SPR = { r3mi: root.ACTORS.r3mi(), vtgm: root.ACTORS.vtgm() };

    let view = { light: 3, dist: 0, act: { r3mi: "idle", vtgm: "idle" }, speaker: null, talking: false, faces: {}, hot: [], focus: null,
                 showAll: false, reduced: false, tea: false, room: true };
    let clock = 0;
    let lightFrom = 3, lightTo = 3, lightT = 1;
    const a0 = ROOM.anchors(0);
    const actors = {
      vtgm: { x: a0.vtgm.x, y: a0.vtgm.y, face: "se", home: "se", clip: "idle", t: 0, walking: false },
      r3mi: { x: a0.r3mi.x, y: a0.r3mi.y, face: "sw", home: "sw", clip: "idle", t: 0, walking: false }
    };
    let placed = false;
    const fxs = { tea: -1, spark: -1 };       // time each effect has been running, -1 = not running

    /* -------------------------------------------------------------- */
    function set(v) {
      view = Object.assign({}, view, v);
      if (view.light !== lightTo) {
        if (view.reduced || !placed) { lightFrom = lightTo = view.light; lightT = 1; }
        else { lightFrom = lightT < 1 ? lightFrom : lightTo; lightTo = view.light; lightT = 0; bakeOf(lightTo); }
      }
      const an = ROOM.anchors(view.dist);
      for (const who of ["vtgm", "r3mi"]) {
        const a = actors[who];
        a.tx = an[who].x; a.ty = an[who].y;
        if (!placed || view.reduced) { a.x = a.tx; a.y = a.ty; a.walking = false; }
      }
      placed = true;
    }

    function fx(name) {
      if (view.reduced) return;
      if (name in fxs) fxs[name] = 0;
    }

    function tick(dt) {
      const s = dt / 1000;
      clock += s;
      if (lightT < 1) lightT = Math.min(1, lightT + dt / FADE_MS);
      for (const k of Object.keys(fxs)) if (fxs[k] >= 0) { fxs[k] += s; if (fxs[k] > (k === "tea" ? 1.5 : 0.3)) fxs[k] = -1; }
      for (const who of ["vtgm", "r3mi"]) {
        const a = actors[who];
        const dx = a.tx - a.x, dy = a.ty - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.05) {
          const step = Math.min(d, WALK_SPEED * s);
          a.x += dx / d * step; a.y += dy / d * step;
          const right = (dx - dy) > 0;                 // moving right on screen
          a.face = right ? "se" : "sw";
          if (!a.walking) { a.walking = true; a.t = 0; }
        } else {
          a.x = a.tx; a.y = a.ty;
          if (a.walking) { a.walking = false; a.t = 0; a.face = a.home; }
        }
        /* which clip */
        let clip = "idle";
        if (a.walking) clip = "walk";
        else {
          const want = view.act && view.act[who];
          if (want && want !== "idle") clip = want;
          else if (view.talking && view.speaker === who) clip = "talk";
        }
        if (!a.walking) a.face = a.home;
        if (clip !== a.clip) { a.clip = clip; a.t = 0; } else a.t += s;
      }
    }

    function busy() { return actors.vtgm.walking || actors.r3mi.walking; }

    /* -------------------------------------------------------------- */
    function frameOf(who) {
      const a = actors[who], S = SPR[who];
      let an = S.anims[a.clip + "_" + a.face] || S.anims["idle_" + a.face];
      const n = an.frames.length;
      const speed = view.reduced && an.loop && a.clip !== "walk" ? 0.5 : 1;
      const i = an.loop ? Math.floor(a.t * an.fps * speed) % n : Math.min(n - 1, Math.floor(a.t * an.fps));
      return S.frames[an.frames[i]];
    }

    function spritePos(who) {
      const a = actors[who], S = SPR[who];
      const sx = Math.round(a.x - a.y) - OX, sy = Math.round((a.x + a.y) / 2) - OY;
      return { x: sx - S.ax, y: sy - S.ay, w: S.w, h: S.h, fx: sx, fy: sy };
    }

    function drawShadow(who) {
      const a = actors[who];
      const p = spritePos(who);
      const rx = who === "r3mi" ? 7 : 6, ry = 3;
      const dFloor = a.x + a.y;
      for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
        const e = (x * x) / (rx * rx) + (y * y) / (ry * ry);
        if (e > 1) continue;
        const X = p.fx + x, Y = p.fy + y;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const i = Y * W + X;
        if (depth[i] > dFloor + 2 * y + 6) continue;         // something stands in front
        if (e > 0.55 && BAYER[(Y & 7) * 8 + (X & 7)] < 32) continue;
        if (frame[i] !== 255) frame[i] = DARKER[frame[i]];
      }
    }

    function drawActor(who) {
      const a = actors[who], S = SPR[who];
      const f = frameOf(who), p = spritePos(who);
      const base = a.x + a.y + 0.5;
      for (let y = 0; y < S.h; y++) {
        const Y = p.y + y;
        if (Y < 0 || Y >= H) continue;
        const d = base + (S.ay - y);
        for (let x = 0; x < S.w; x++) {
          const c = f[y * S.w + x];
          if (c === 255) continue;
          const X = p.x + x;
          if (X < 0 || X >= W) continue;
          const i = Y * W + X;
          if (d < depth[i]) continue;
          frame[i] = c;
        }
      }
    }

    function put(x, y, c) { if (x >= 0 && y >= 0 && x < W && y < H) frame[y * W + x] = c; }

    /** A small mug on the floor: pushed along the line from one unit to the other, where it
     *  stays until the two stand together again and it has been picked up. */
    function drawTea() {
      if (!view.tea || view.dist === 0) return;
      const t = fxs.tea >= 0 ? Math.min(1, fxs.tea / 1.2) : 1;
      const e = t * t * (3 - 2 * t);
      const x0 = actors.vtgm.x + 3, y0 = actors.vtgm.y - 1, x1 = actors.r3mi.x - 4, y1 = actors.r3mi.y + 5;
      const wx = x0 + (x1 - x0) * e, wy = y0 + (y1 - y0) * e;
      const sx = Math.round(wx - wy) - OX, sy = Math.round((wx + wy) / 2) - OY;
      const body = [[0, -3], [1, -3], [2, -3], [0, -2], [1, -2], [2, -2], [0, -1], [1, -1], [2, -1]];
      body.forEach(([dx, dy]) => put(sx + dx - 1, sy + dy, dy === -3 ? C.MINT : C.WHITE));
      put(sx + 2, sy - 2, C.S9);                                  // handle
      put(sx, sy, C.S3); put(sx + 1, sy, C.S3);
    }

    /* -------------------------------------------------------------- */
    function rect(id) {
      if (id === "r3mi" || id === "vtgm") { const p = spritePos(id); return { x: p.x, y: p.y, w: p.w, h: p.h }; }
      const h = ROOM.HOT.find((o) => o.id === id);
      if (!h) return null;
      const r = ROOM.screenRect(h.box);
      return { x: Math.round(r.x - OX), y: Math.round(r.y - OY), w: Math.max(4, Math.round(r.w)), h: Math.max(4, Math.round(r.h)) };
    }

    function brackets(r, col) {
      const x0 = r.x - 2, y0 = r.y - 2, x1 = r.x + r.w + 1, y1 = r.y + r.h + 1, n = 3;
      for (let i = 0; i < n; i++) {
        put(x0 + i, y0, col); put(x0, y0 + i, col); put(x1 - i, y0, col); put(x1, y0 + i, col);
        put(x0 + i, y1, col); put(x0, y1 - i, col); put(x1 - i, y1, col); put(x1, y1 - i, col);
      }
    }

    function diamond(cx, cy, col, edge) {
      for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
        const m = Math.abs(x) + Math.abs(y);
        if (m <= 2) put(cx + x, cy + y, col); else if (m === 3) put(cx + x, cy + y, edge);
      }
    }

    function drawMarkers() {
      if (!view.room) return;
      const hot = view.hot || [];
      for (const h of hot) {
        const r = rect(h.id);
        if (!r) continue;
        const cx = r.x + (r.w >> 1);
        if (h.target) {
          const bob = view.reduced ? 0 : Math.round(Math.sin(clock * 4) * 1.4);
          diamond(cx, r.y - 7 + bob, C.AMBER, C.S1);
          brackets(r, C.AMBER);
        } else if (view.showAll) {
          brackets(r, C.S9);
        } else if (h.fresh) {
          const on = view.reduced || Math.floor(clock * 2 + (cx % 3)) % 3 !== 0;
          const cy = r.y + Math.min(4, r.h >> 1);
          if (on) { put(cx, cy, C.WHITE); put(cx - 1, cy, C.MINT); put(cx + 1, cy, C.MINT); put(cx, cy - 1, C.MINT); put(cx, cy + 1, C.MINT); }
          else put(cx, cy, C.MINT);
        }
        if (view.focus === h.id) brackets(r, C.WHITE);
      }
    }

    function draw() {
      const A = bakeOf(lightFrom), B = bakeOf(lightTo);
      if (lightT >= 1) frame.set(B.idx);
      else {
        const th = lightT * 64;
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) frame[i] = BAYER[(y & 7) * 8 + (x & 7)] < th ? B.idx[i] : A.idx[i];
      }
      /* faces */
      const faces = view.faces || {};
      for (const name of Object.keys(built.faces)) {
        const buf = faces[name];
        if (!buf) continue;
        const fm = built.faces[name];
        for (let k = 0; k < fm.src.length; k++) { const v = buf[fm.dst[k]]; if (v !== 255) frame[fm.src[k]] = v; }
      }
      /* the beacon blinks while the two are kept apart */
      if (lightTo < 3 && !view.reduced && Math.floor(clock * 1.6) % 2 === 1) {
        for (let k = 0; k < built.lampPx.length; k++) frame[built.lampPx[k]] = C.RED_D;
      }
      const order = ["vtgm", "r3mi"].sort((p, q) => (actors[p].x + actors[p].y) - (actors[q].x + actors[q].y));
      order.forEach(drawShadow);
      drawTea();
      order.forEach(drawActor);
      drawMarkers();
      /* the camera */
      if (fxs.spark >= 0) {
        const th = (1 - fxs.spark / 0.3) * 64;
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (frame[i] !== 255 && BAYER[(y & 7) * 8 + (x & 7)] < th) frame[i] = C.WHITE;
      }
      for (let i = 0; i < frame.length; i++) out32[i] = frame[i] === 255 ? 0 : PAL[frame[i]];
      ctx.putImageData(img, 0, 0);
    }

    /** The thing nearest to a point of the canvas, within reach. */
    function pick(px, py, reach) {
      const hot = view.hot || [];
      let best = null, bd = 1e9;
      for (const h of hot) {
        const r = rect(h.id);
        if (!r) continue;
        const dx = Math.max(r.x - px, 0, px - (r.x + r.w)), dy = Math.max(r.y - py, 0, py - (r.y + r.h));
        const d = Math.hypot(dx, dy) + (r.w * r.h) / 4000 - (h.target ? 0.6 : 0);
        if (Math.hypot(dx, dy) <= (reach || 6) && d < bd) { bd = d; best = h.id; }
      }
      return best;
    }

    /* Light the other stages while nothing else is going on, so a change of light never stutters. */
    function prebake(defer) {
      const todo = [0, 1, 2, 4].filter((s) => !bakes[s]);
      const step = () => { const s = todo.shift(); if (s == null) return; bakeOf(s); defer(step); };
      defer(step);
    }

    return {
      w: W, h: H, set: set, tick: tick, draw: draw, fx: fx, rect: rect, pick: pick, busy: busy, prebake: prebake,
      faces: Object.keys(built.faces).reduce((o, k) => { o[k] = { w: built.faces[k].fw, h: built.faces[k].fh }; return o; }, {})
    };
  }

  root.STAGE = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
