/* =====================================================================
 * boards.js — everything that is drawn flat: the three boards, their
 * small twins on the walls of the room, and a few pictures.
 *
 * Like the room, all of it is palette indices in a byte buffer (255 =
 * nothing there) and the 3x5 font; a canvas only sees it at the very end.
 * No rules live here: a board is drawn from what puzzles.js reports.
 *
 *   draw(id, board, opts)     the board itself
 *   targets(id, board, L)     what can be pressed on it, and where
 *   face(name, ...)           its twin on the wall
 *   logPortrait / page / photo / icon
 * ===================================================================== */
"use strict";

(function (root) {
  const K = root.KA, C = K.C;
  const P = () => root.PUZZLES;

  /* ------------------------------------------------------------------
   * A byte buffer to draw on
   * ------------------------------------------------------------------ */
  function buf(w, h, fill) {
    const d = new Uint8Array(w * h);
    d.fill(fill == null ? 255 : fill);
    return { w: w, h: h, d: d };
  }
  function px(b, x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < b.w && y < b.h) b.d[y * b.w + x] = c; }
  function rect(b, x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(b, x + i, y + j, c); }
  function frame(b, x, y, w, h, c) {
    for (let i = 0; i < w; i++) { px(b, x + i, y, c); px(b, x + i, y + h - 1, c); }
    for (let j = 0; j < h; j++) { px(b, x, y + j, c); px(b, x + w - 1, y + j, c); }
  }
  /** Bresenham; `col` is a colour or a function of the step number; `thick` 1 or 2. */
  function line(b, x0, y0, x1, y1, col, thick) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy, n = 0;
    const steep = dy > dx;
    for (;;) {
      const c = typeof col === "function" ? col(n) : col;
      if (c !== 255 && c != null) {
        px(b, x0, y0, c);
        if (thick === 2) { if (steep) px(b, x0 + 1, y0, c); else px(b, x0, y0 + 1, c); }
      }
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
      n++;
    }
  }
  function disc(b, cx, cy, r, c) {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) px(b, cx + x, cy + y, c);
  }
  function ring(b, cx, cy, r, c) {
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
      const d = Math.sqrt(x * x + y * y);
      if (Math.abs(d - r) < 0.6) px(b, cx + x, cy + y, c);
    }
  }
  /* The house font is three pixels wide, which makes M and W look like H.
   * On a board everything has to be read at once, so here those two (and
   * N) get the room they need. */
  const WIDE = {
    M: ["#...#", "##.##", "#.#.#", "#...#", "#...#"],
    W: ["#...#", "#...#", "#.#.#", "##.##", "#...#"],
    N: ["#..#", "##.#", "#.##", "#..#", "#..#"]
  };
  const glyphW = (ch) => { const g = WIDE[ch.toUpperCase()]; return g ? g[0].length : 3; };
  function glyphAt(ch, gx, gy) {
    const g = WIDE[ch.toUpperCase()];
    if (g) return g[gy][gx] === "#";
    return gx < 3 && K.glyphBits(ch)[gy * 3 + gx] === 1;
  }
  /** Width of a text in pixels at scale 1. */
  function tw(s) {
    s = String(s);
    let w = 0;
    for (let i = 0; i < s.length; i++) w += glyphW(s[i]) + 1;
    return Math.max(0, w - 1);
  }
  function text(b, s, x, y, c, sc) {
    s = String(s); sc = sc || 1; x = Math.round(x); y = Math.round(y);
    for (let i = 0; i < s.length; i++) {
      const gw = glyphW(s[i]);
      for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < gw; gx++) {
        if (!glyphAt(s[i], gx, gy)) continue;
        if (sc === 1) px(b, x + gx, y + gy, c); else rect(b, x + gx * sc, y + gy * sc, sc, sc, c);
      }
      x += (gw + 1) * sc;
    }
    return x;
  }
  function textC(b, s, cx, y, c) { text(b, s, Math.round(cx - tw(s) / 2), y, c); }
  /** A stamp from rows of characters; `map` gives the colour of each character. */
  function stamp(b, rows, x, y, map) {
    for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
      const c = map[rows[j][i]];
      if (c != null) px(b, x + i, y + j, c);
    }
  }

  /* ------------------------------------------------------------------
   * Small pictures of who and what
   * ------------------------------------------------------------------ */
  const INK = { s: C.S9, d: C.S6, k: C.S2, w: C.WHITE, g: C.MINT, G: C.G2, r: C.RED, R: C.RED_D, b: C.BR3, B: C.BR1, o: C.OCHRE,
    a: C.AMBER, p: C.PINK, P: C.PINK_M, l: C.S10, c: C.CYAN };
  const ICON = {
    r3mi: [
      ".....d.....",
      ".....d.....",
      "...sssss...",
      "...sgwss...",
      "...sssss...",
      "....ddd....",
      "...sssss...",
      "...sdsds...",
      "...sssss...",
      "...d...d...",
      "...d...d..."
    ],
    vtgm: [
      "...........",
      "....sss....",
      "..sssssss..",
      ".sssssssss.",
      ".ssrrsssss.",
      ".ssrwsssss.",
      ".sssssssss.",
      "..sssssss..",
      "...ddddd...",
      "...d...d...",
      "..........."
    ],
    pflanze: [
      "....g......",
      "...gGg..g..",
      "..gGgGggGg.",
      "...gGgGGg..",
      "..g.GgG.g..",
      ".....G.....",
      "..bbbbbbb..",
      "..bBBBBBb..",
      "...bbbbb...",
      "...bbbbb...",
      "...........",
    ],
    schrank: [
      ".bbbbbbbbb.",
      ".bBBBbBBBb.",
      ".bBBBbBBBb.",
      ".bBBBbBBBb.",
      ".bBBobBBBb.",
      ".bBBBboBBb.",
      ".bBBBbBBBb.",
      ".bBBBbBBBb.",
      ".bBBBbBBBb.",
      ".bbbbbbbbb.",
      ".b.......b."
    ],
    tasse: [
      "...........",
      "...........",
      "..rrrrrr...",
      "..wwwwww.w.",
      "..wwwwwwww.",
      "..wwwwww.w.",
      "..wwwwwww..",
      "..wwwwww...",
      "...wwww....",
      ".dddddddd..",
      "..........."
    ],
    sie: [
      "....aaa....",
      "...aaaaa...",
      "...aaaaa...",
      "....aaa....",
      "...........",
      "..aaaaaaa..",
      ".aaaaaaaaa.",
      ".aa.aaa.aa.",
      ".aa.aaa.aa.",
      "....a.a....",
      "....a.a...."
    ]
  };
  const TOKEN = {
    r3mi: ["...d...", ".sssss.", ".sgwss.", ".sssss.", "..sss..", ".sssss.", ".s...s."],
    vtgm: [".......", "..sss..", ".sssss.", ".srwss.", ".sssss.", "..sss..", "..d.d.."],
    pflanze: ["..g.g..", ".gGgGg.", "..gGg..", "...G...", ".bbbbb.", ".bBBBb.", "..bbb.."],
    sie: ["..aaa..", "..aaa..", "...a...", ".aaaaa.", ".a.a.a.", "..a.a..", "..a.a.."]
  };

  /* ==================================================================
   * 1 · KABELSALAT
   * ================================================================== */
  const CABLE = {
    red: { a: C.RED, b: C.RED_D },
    green: { a: C.MINT, b: C.G2 },
    amber: { a: C.AMBER, b: C.OCHRE }
  };

  function kabelPolygon(R, so) {
    /* the outline the two lines make once they are in order */
    const pts = [R.slots[0]];
    [4, 5, 6, 7].forEach((p) => pts.push(R.slots[so[p]]));
    pts.push(R.slots[2]); pts.push(R.slots[3]);
    [11, 10, 9, 8].forEach((p) => pts.push(R.slots[so[p]]));
    pts.push(R.slots[1]);
    return pts;
  }
  function inside(pts, x, y) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  function drawKabel(board, o) {
    const v = board.view, R = v.round;
    const b = buf(R.w, R.h, C.S2);
    /* the panel: a steel plate with a frame and a rivet in each corner */
    for (let y = 0; y < R.h; y++) for (let x = 0; x < R.w; x++) if (((x * 7 + y * 13) % 29) === 0) px(b, x, y, C.S3);
    frame(b, 0, 0, R.w, R.h, C.S5); frame(b, 1, 1, R.w - 2, R.h - 2, C.S1);
    [[4, 4], [R.w - 5, 4], [4, R.h - 5], [R.w - 5, R.h - 5]].forEach(([x, y]) => { px(b, x, y, C.S7); px(b, x + 1, y + 1, C.S1); });

    const so = []; v.at.forEach((plug, slot) => { so[plug] = slot; });
    if (v.solved && R.id === "herz") {
      const pts = kabelPolygon(R, so);
      for (let y = 2; y < R.h - 2; y++) for (let x = 2; x < R.w - 2; x++) {
        if (inside(pts, x + 0.5, y + 0.5) && K.bayer(x, y) < 0.34) px(b, x, y, C.PINK_D);
      }
    }
    /* sockets */
    R.slots.forEach((s) => { disc(b, s[0], s[1], 5, C.S1); ring(b, s[0], s[1], 5, C.S5); });
    /* cables: a dark underside, then the cable. Green is dotted so it is not told apart by colour alone. */
    R.edges.forEach((e) => {
      const p = R.slots[so[e[0]]], q = R.slots[so[e[1]]];
      line(b, p[0], p[1] + 2, q[0], q[1] + 2, C.S1, 2);
    });
    R.edges.forEach((e) => {
      const p = R.slots[so[e[0]]], q = R.slots[so[e[1]]];
      const col = CABLE[e[2]];
      line(b, p[0], p[1], q[0], q[1], e[2] === "green" ? (n) => (n % 4 === 3 ? col.b : col.a) : col.a, 2);
    });
    /* plugs */
    R.plugs.forEach((plug, id) => {
      const s = R.slots[so[id]], col = CABLE[plug.col];
      if (plug.end) {
        rect(b, s[0] - 4, s[1] - 4, 9, 9, C.S8); frame(b, s[0] - 4, s[1] - 4, 9, 9, C.S1);
        rect(b, s[0] - 2, s[1] - 2, 5, 5, col.a);
        line(b, s[0] - 2, s[1], s[0] + 2, s[1], C.S2, 1); line(b, s[0], s[1] - 2, s[0], s[1] + 2, C.S2, 1);   // the screw
      } else {
        disc(b, s[0], s[1], 4, C.S1); disc(b, s[0], s[1], 3, col.a);
        px(b, s[0] - 1, s[1] - 1, C.WHITE); px(b, s[0] + 1, s[1] + 2, col.b); px(b, s[0] + 2, s[1] + 1, col.b);
      }
    });
    /* crossings */
    v.crossings.forEach((c) => {
      const x = Math.round(c.x), y = Math.round(c.y);
      for (let k = -3; k <= 3; k++) { px(b, x + k, y + k + 1, C.S1); px(b, x + k, y - k + 1, C.S1); px(b, x + k + 1, y + k, C.S1); px(b, x + k - 1, y - k, C.S1); }
      for (let k = -2; k <= 2; k++) { px(b, x + k, y + k, C.WHITE); px(b, x + k, y - k, C.WHITE); }
    });
    /* the next right swap, once asked for */
    if (o.hint && !v.solved) o.hint.forEach((slot) => { const s = R.slots[slot]; ring(b, s[0], s[1], 7, C.AMBER); ring(b, s[0], s[1], 8, C.OCHRE); });
    if (v.sel != null) { const s = R.slots[v.sel]; ring(b, s[0], s[1], 6, C.WHITE); ring(b, s[0], s[1], 7, C.S1); }
    return b;
  }

  function targetsKabel(board, L) {
    const v = board.view, R = v.round;
    const side = (s) => (s[0] < R.w / 2 - 4 ? (L === "de" ? "links" : "left") : s[0] > R.w / 2 + 4 ? (L === "de" ? "rechts" : "right") : (L === "de" ? "Mitte" : "middle"));
    const colName = { red: L === "de" ? "rotes Kabel" : "red cable", green: L === "de" ? "grünes Kabel" : "green cable", amber: L === "de" ? "Übungskabel" : "practice cable" };
    const out = [];
    R.slots.forEach((s, slot) => {
      if (R.fixed.indexOf(slot) >= 0) return;
      const plug = R.plugs[v.at[slot]];
      out.push({
        key: "s" + slot, x: s[0], y: s[1], w: 16, h: 16, action: { t: "tap", slot: slot }, pressed: v.sel === slot,
        label: (L === "de" ? "Stecker " : "Plug ") + (out.length + 1) + ", " + colName[plug.col] + ", " + side(s)
      });
    });
    return out;
  }

  /* ==================================================================
   * 2 · WER IST WER
   * ================================================================== */
  const BAUM_W = 156, BAUM_H = 168;
  const LAYOUT = [
    {
      subjects: { r3mi: [58, 14], vtgm: [98, 14] },
      nodes: { q0: [78, 62] },
      leaves: { r3mi: [48, 104], vtgm: [108, 104] }
    },
    {
      subjects: { r3mi: [33, 14], vtgm: [63, 14], pflanze: [93, 14], sie: [123, 14] },
      nodes: { q1: [78, 42], q2: [52, 66], q3: [26, 92], q4: [80, 92], q5: [110, 114] },
      leaves: { pflanze: [130, 66], schrank: [11, 122], r3mi: [37, 122], vtgm: [64, 122], tasse: [96, 140], sie: [126, 140] }
    }
  ];
  const plateW = (label) => Math.max(40, tw(label) + 6);

  function baumGeom(board, L) {
    const v = board.view, R = v.round, lay = LAYOUT[board.round], T = board.text;
    const nodes = {};
    R.nodes.forEach((n) => {
      const p = lay.nodes[n.id], label = T.short[n.key][L], w = plateW(label);
      nodes[n.id] = { x: p[0], y: p[1], w: w, label: label, exL: p[0] - w / 2 + 6, exR: p[0] + w / 2 - 6, n: n };
    });
    return { nodes: nodes, leaves: lay.leaves, subjects: lay.subjects };
  }

  function drawBaum(board, o) {
    const v = board.view, R = v.round, L = o.lang, T = board.text;
    const g = baumGeom(board, L);
    const b = buf(BAUM_W, BAUM_H, C.WHITE);
    /* paper: a few specks, a frame, a pin in each corner */
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (((x * 11 + y * 17) % 61) === 0) px(b, x, y, C.PEACH);
    frame(b, 0, 0, b.w, b.h, C.S7); frame(b, 1, 1, b.w - 2, b.h - 2, C.S10);
    [[5, 5], [b.w - 6, 5], [5, b.h - 6], [b.w - 6, b.h - 6]].forEach(([x, y]) => { disc(b, x, y, 1, C.RED_D); });

    const sent = v.sent ? v.runs.find((r) => r.subject === v.sent) : null;
    const onPath = (nodeId, side) => !!sent && sent.path.some((s) => s.node === nodeId && s.side === side);
    const dest = (to) => {
      if (to.indexOf("leaf:") === 0) { const p = g.leaves[to.slice(5)]; return [p[0], p[1] - 8]; }
      const q = g.nodes[to]; return [q.x, q.y - 6];
    };

    /* who is tested: a row of tiles, a rail under them, one way down to the first question */
    const first = g.nodes[R.nodes[0].id];
    const xs = Object.keys(g.subjects).map((k) => g.subjects[k][0]);
    const railY = 29;
    line(b, Math.min.apply(null, xs), railY, Math.max.apply(null, xs), railY, C.S8, 1);
    line(b, first.x, railY, first.x, first.y - 6, sent ? C.PINK_M : C.S8, sent ? 2 : 1);
    R.subjects.forEach((s) => {
      const p = g.subjects[s.id];
      const run = v.runs.find((r) => r.subject === s.id);
      const on = v.sent === s.id;
      line(b, p[0], p[1] + 8, p[0], railY, on ? C.PINK_M : C.S8, on ? 2 : 1);
      if (on) line(b, p[0], railY, first.x, railY, C.PINK_M, 2);
      rect(b, p[0] - 7, p[1] - 7, 15, 15, on ? C.PINK_L : C.S10); frame(b, p[0] - 7, p[1] - 7, 15, 15, on ? C.PINK_M : C.S5);
      stamp(b, ICON[s.id], p[0] - 5, p[1] - 5, INK);
      /* a tick or a cross in the corner */
      const cx = p[0] + 8, cy = p[1] - 8;
      disc(b, cx, cy, 3, run.ok ? C.G2 : C.RED_D);
      if (run.ok) { px(b, cx - 2, cy, C.WHITE); px(b, cx - 1, cy + 1, C.WHITE); px(b, cx, cy, C.WHITE); px(b, cx + 1, cy - 1, C.WHITE); px(b, cx + 2, cy - 2, C.WHITE); }
      else { for (let k = -1; k <= 1; k++) { px(b, cx + k, cy + k, C.WHITE); px(b, cx + k, cy - k, C.WHITE); } }
    });

    /* branches */
    R.nodes.forEach((n) => {
      const q = g.nodes[n.id];
      [["L", q.exL], ["R", q.exR]].forEach(([side, ex]) => {
        const d = dest(n[side]);
        const hot = onPath(n.id, side);
        line(b, ex, q.y + 14, d[0], d[1], hot ? C.PINK_M : C.S7, hot ? 2 : 1);
      });
    });
    /* questions with their two signs */
    R.nodes.forEach((n) => {
      const q = g.nodes[n.id];
      const x0 = Math.round(q.x - q.w / 2);
      rect(b, x0, q.y - 5, q.w, 11, C.S3); frame(b, x0, q.y - 5, q.w, 11, C.S1);
      px(b, x0, q.y - 5, C.WHITE); px(b, x0 + q.w - 1, q.y - 5, C.WHITE); px(b, x0, q.y + 5, C.WHITE); px(b, x0 + q.w - 1, q.y + 5, C.WHITE);
      textC(b, q.label, q.x, q.y - 2, C.WHITE);
      const jaL = v.ja[n.id] === "L";
      [["L", q.exL, jaL], ["R", q.exR, !jaL]].forEach(([side, ex, isJa]) => {
        const word = isJa ? T.ja[L] : T.nein[L];
        const w = tw(word) + 4, tx = Math.round(ex - w / 2), ty = q.y + 7;
        line(b, ex, q.y + 5, ex, ty, C.S6, 1);                      // the hook it hangs on
        rect(b, tx, ty, w, 7, isJa ? C.G2 : C.RED_D);
        frame(b, tx - 1, ty - 1, w + 2, 9, onPath(n.id, side) ? C.PINK : C.S1);
        text(b, word, tx + 2, ty + 1, C.WHITE);
      });
      if (o.hint === n.id && !v.solved) { frame(b, x0 - 3, q.y - 8, q.w + 6, 26, C.AMBER); frame(b, x0 - 4, q.y - 9, q.w + 8, 28, C.OCHRE); }
    });
    /* results, and under each one whoever has arrived there */
    Object.keys(g.leaves).forEach((id) => {
      const p = g.leaves[id];
      const end = !!sent && sent.leaf === id;
      rect(b, p[0] - 7, p[1] - 7, 15, 15, C.S10); frame(b, p[0] - 7, p[1] - 7, 15, 15, end ? C.PINK_M : C.S3);
      if (end) frame(b, p[0] - 8, p[1] - 8, 17, 17, C.PINK);
      stamp(b, ICON[id], p[0] - 5, p[1] - 5, INK);
      const here = v.runs.filter((r) => r.leaf === id);
      here.forEach((r, i) => {
        const tx = p[0] - 8 + (i % 2) * 9, ty = p[1] + 10 + ((i / 2) | 0) * 9;
        rect(b, tx - 1, ty - 1, 9, 9, r.ok ? C.MINT : C.SALMON); frame(b, tx - 1, ty - 1, 9, 9, r.ok ? C.G2 : C.RED_D);
        stamp(b, TOKEN[r.subject], tx, ty, INK);
        if (v.sent === r.subject) frame(b, tx - 2, ty - 2, 11, 11, C.PINK);
      });
    });
    return b;
  }

  function targetsBaum(board, L) {
    const v = board.view, R = v.round, T = board.text;
    const g = baumGeom(board, L);
    const out = [];
    R.subjects.forEach((s) => {
      const p = g.subjects[s.id], run = v.runs.find((r) => r.subject === s.id);
      out.push({
        key: "sub:" + s.id, x: p[0], y: p[1] + 2, w: 26, h: 26, action: { t: "send", subject: s.id }, pressed: v.sent === s.id,
        label: T.subjects[s.id][L] + ": " + (L === "de" ? "kommt an bei " : "arrives at ") + T.leaves[run.leaf][L] +
          (run.ok ? (L === "de" ? " (richtig)" : " (right)") : (L === "de" ? " (falsch)" : " (wrong)")) + ". " + (L === "de" ? "Weg zeigen" : "Show the way")
      });
    });
    R.nodes.forEach((n) => {
      const q = g.nodes[n.id], jaL = v.ja[n.id] === "L";
      out.push({
        key: n.id, x: q.x, y: q.y + 4, w: q.w + 4, h: 26, action: { t: "flip", node: n.id },
        label: T.questions[n.key][L] + " " + (L === "de" ? (jaL ? "JA hängt links, NEIN rechts." : "JA hängt rechts, NEIN links.") : (jaL ? "JA hangs left, NEIN right." : "JA hangs right, NEIN left.")) +
          " " + (L === "de" ? "Schilder tauschen" : "Swap the signs")
      });
    });
    return out;
  }

  /* ==================================================================
   * 3 · DER GEMEINSAME WEG
   * ================================================================== */
  /* where each name goes: [dx, dy, anchor] from the place; anchor l (starts there) · c (centred) */
  const LABEL_AT = {
    start: [0, 9, "c"], p: [0, -14, "c"], q: [0, -14, "c"], ende: [0, 9, "c"],
    tor: [-11, 9, "l"], halt: [0, -14, "c"], wiese: [0, 9, "c"], teich: [0, 9, "c"],
    turm: [0, -14, "c"], bach: [0, 9, "c"], punkt: [9, -2, "l"]
  };
  const PLACE = {
    tor: ["k.k.k", "kkkkk", "k.k.k", "k.k.k", "k.k.k"],
    halt: [".aaa.", ".aka.", ".aaa.", "..k..", "..k.."],
    wiese: [".....", "g.g.g", "ggggg", ".g.g.", "....."],
    teich: [".ccc.", "ccwcc", "ccccc", "cwccc", ".ccc."],
    turm: [".kkk.", ".k.k.", "kk.kk", "k...k", "kkkkk"],
    bach: ["c....", ".cc..", "...c.", "..cc.", "cc..."],
    punkt: ["..k..", ".k.k.", ".k.k.", "k...k", "kkkkk"],
    start: [".....", ".ggg.", ".ggg.", ".ggg.", "....."],
    p: [".....", ".k...", ".k...", ".kkk.", "....."],
    q: [".....", "kkkkk", ".k.k.", ".k.k.", "....."],
    ende: ["k.k.k", ".k.k.", "k.k.k", ".k.k.", "k.k.k"]
  };

  function drawWeg(board, o) {
    const v = board.view, R = v.round, L = o.lang, T = board.text;
    const b = buf(R.w, R.h, C.S3);
    /* drawing paper with a grid, like every plan in the building */
    for (let y = 0; y < R.h; y++) for (let x = 0; x < R.w; x++) if (x % 10 === 0 || y % 10 === 0) px(b, x, y, C.S4);
    frame(b, 0, 0, R.w, R.h, C.S6); frame(b, 1, 1, R.w - 2, R.h - 2, C.S1);
    const pos = {}; R.nodes.forEach((n) => { pos[n.id] = n; });

    R.edges.forEach(([a, c]) => {
      const p = pos[a], q = pos[c];
      const used = v.isUsed(a, c);
      const open = !used && !v.solved && (a === v.at || c === v.at);
      line(b, p.x, p.y + 2, q.x, q.y + 2, C.S1, 2);
      if (used) line(b, p.x, p.y, q.x, q.y, (n) => (n % 6 < 3 ? C.PINK : 255), 2);
      else line(b, p.x, p.y, q.x, q.y, open ? C.WHITE : C.S9, 2);
    });
    R.nodes.forEach((n) => {
      const here = n.id === v.at;
      const can = !v.solved && v.open.indexOf(n.id) >= 0;
      disc(b, n.x, n.y, 6, C.S1);
      disc(b, n.x, n.y, 5, here ? C.WHITE : can ? C.S10 : C.S8);
      ring(b, n.x, n.y, 6, here ? C.PINK : can ? C.MINT : C.S5);
      stamp(b, PLACE[n.id], n.x - 2, n.y - 2, { k: C.S2, a: C.OCHRE, g: C.G2, c: C.S6, w: C.WHITE });
      const at = LABEL_AT[n.id] || [0, 9, "c"];
      const rows = String(T.places[n.id][L]).split(" ");
      const lines = tw(rows.join(" ")) > 44 ? rows : [rows.join(" ")];
      lines.forEach((row, i) => {
        const w = tw(row);
        let x = at[2] === "l" ? n.x + at[0] : Math.round(n.x + at[0] - w / 2);
        x = Math.max(3, Math.min(R.w - 3 - w, x));
        const y = n.y + at[1] + i * 7 - (lines.length > 1 && at[1] < 0 ? 7 : 0) - (lines.length > 1 && at[2] === "l" ? 3 : 0);
        rect(b, x - 1, y - 1, w + 2, 7, C.S3);
        text(b, row, x, y, here ? C.WHITE : C.S10);
      });
    });
    /* the two who walked here: a red dot and a green one, side by side */
    const h = pos[v.at];
    const up = (LABEL_AT[v.at] || [0, 9])[1] < 0;
    const mx = up ? h.x - 13 : h.x, my = up ? h.y - 4 : h.y - 10;
    rect(b, mx - 4, my - 3, 9, 6, C.S1);
    rect(b, mx - 3, my - 2, 3, 4, C.RED); rect(b, mx + 1, my - 2, 3, 4, C.MINT);
    if (v.solved) { ring(b, h.x, h.y, 8, C.WHITE); ring(b, h.x, h.y, 9, C.PINK); }
    if (o.hint && !v.solved && pos[o.hint]) { ring(b, pos[o.hint].x, pos[o.hint].y, 8, C.AMBER); ring(b, pos[o.hint].x, pos[o.hint].y, 9, C.OCHRE); }
    return b;
  }

  function targetsWeg(board, L) {
    const v = board.view, R = v.round, T = board.text;
    return R.nodes.map((n) => {
      const here = n.id === v.at, can = !v.solved && v.open.indexOf(n.id) >= 0;
      const name = T.places[n.id][L];
      return {
        key: n.id, x: n.x, y: n.y, w: 20, h: 20, action: { t: "go", node: n.id }, disabled: !can, current: here,
        label: name + ": " + (here ? (L === "de" ? "hier stehst du" : "you are here") : can ? (L === "de" ? "hingehen" : "walk there") : (L === "de" ? "von hier aus nicht erreichbar" : "cannot be reached from here"))
      };
    });
  }

  /* ------------------------------------------------------------------ */
  function draw(id, board, opts) {
    const o = opts || {};
    if (id === "kabel") return drawKabel(board, o);
    if (id === "baum") return drawBaum(board, o);
    return drawWeg(board, o);
  }
  function targets(id, board, L) {
    if (id === "kabel") return targetsKabel(board, L);
    if (id === "baum") return targetsBaum(board, L);
    return targetsWeg(board, L);
  }
  /** What the third help stage points at on this board. */
  function hintFor(id, board) {
    if (board.help < 3 || board.done) return null;
    if (id === "kabel") return P().kabel.nextSwap(board.state);
    if (id === "baum") return P().baum.nextFlip(board.state);
    return P().weg.nextStep(board.state);
  }

  /* ==================================================================
   * The twins on the wall (see room.js "faces")
   * ================================================================== */
  /** The LOG's screen: three rows of six characters. */
  function crtFace(w, h, rows, cursor) {
    const b = buf(w, h, C.G0);
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x++) px(b, x, y, C.G1);
    let last = 0;
    (rows || []).forEach((r, i) => { if (r) { text(b, String(r).slice(0, 6), 1, 1 + i * 6, C.MINT); last = i; } });
    if (cursor) { const r = String((rows || [])[last] || ""); if (r.length < 6) rect(b, 1 + r.length * 4, 1 + last * 6, 3, 5, C.MINT); }
    return b.d;
  }

  /** The patch panel: the cables as they are right now. `at` is plug-at-slot. */
  function panelFace(w, h, round, at) {
    const R = P().kabel.rounds[round];
    const b = buf(w, h, C.S2);
    frame(b, 0, 0, w, h, C.S4);
    const so = []; at.forEach((plug, slot) => { so[plug] = slot; });
    const X = (s) => 1 + (s[0] / R.w) * (w - 2), Y = (s) => 1 + (s[1] / R.h) * (h - 2);
    R.edges.forEach((e) => {
      const p = R.slots[so[e[0]]], q = R.slots[so[e[1]]];
      line(b, X(p), Y(p), X(q), Y(q), e[2] === "green" ? C.MINT : e[2] === "red" ? C.RED : C.AMBER, 1);
    });
    R.slots.forEach((s) => px(b, X(s), Y(s), C.WHITE));
    return b.d;
  }

  /** The chart: ink on the paper that is already there. `ja` is the side of JA per question. */
  function chartFace(w, h, round, ja) {
    const R = P().baum.rounds[round], lay = LAYOUT[round];
    const b = buf(w, h, 255);
    const X = (x) => 1 + (x / BAUM_W) * (w - 2), Y = (y) => 1 + (y / BAUM_H) * (h - 2);
    R.nodes.forEach((n) => {
      const p = lay.nodes[n.id];
      ["L", "R"].forEach((side) => {
        const to = n[side];
        const d = to.indexOf("leaf:") === 0 ? lay.leaves[to.slice(5)] : lay.nodes[to];
        line(b, X(p[0]), Y(p[1]), X(d[0]), Y(d[1]), C.S6, 1);
      });
    });
    Object.keys(lay.leaves).forEach((k) => { const p = lay.leaves[k]; rect(b, X(p[0]) - 1, Y(p[1]) - 1, 2, 2, C.S3); });
    R.nodes.forEach((n) => {
      const p = lay.nodes[n.id];
      rect(b, X(p[0]) - 2, Y(p[1]) - 1, 5, 2, C.S2);
      const jaL = ja[n.id] === "L";
      px(b, X(p[0]) - 2, Y(p[1]) + 1, jaL ? C.G2 : C.RED); px(b, X(p[0]) + 2, Y(p[1]) + 1, jaL ? C.RED : C.G2);
    });
    Object.keys(lay.subjects).forEach((k) => { const p = lay.subjects[k]; rect(b, X(p[0]) - 1, Y(p[1]) - 1, 2, 2, C.S7); });
    return b.d;
  }

  /** The site plan: the paths, and the ones walked so far. */
  function mapFace(w, h, round, trail) {
    const R = P().weg.rounds[round];
    const b = buf(w, h, C.S4);
    frame(b, 0, 0, w, h, C.S6);
    const X = (x) => 1 + (x / R.w) * (w - 2), Y = (y) => 1 + (y / R.h) * (h - 2);
    const pos = {}; R.nodes.forEach((n) => { pos[n.id] = n; });
    R.edges.forEach(([a, c]) => line(b, X(pos[a].x), Y(pos[a].y), X(pos[c].x), Y(pos[c].y), C.S9, 1));
    for (let i = 1; i < (trail || []).length; i++) {
      const p = pos[trail[i - 1]], q = pos[trail[i]];
      line(b, X(p.x), Y(p.y), X(q.x), Y(q.y), C.PINK, 1);
    }
    R.nodes.forEach((n) => px(b, X(n.x), Y(n.y), C.WHITE));
    return b.d;
  }

  /* ==================================================================
   * Pictures
   * ================================================================== */
  /** The LOG as it looks at you: a screen, a paper slot and the beacon. 32 x 32. */
  function logPortrait(mint, blink) {
    const b = buf(32, 32, 255);
    rect(b, 4, 6, 24, 24, C.S3); frame(b, 4, 6, 24, 24, C.S1);
    rect(b, 5, 7, 22, 1, C.S5);
    rect(b, 7, 9, 18, 12, C.S1); rect(b, 8, 10, 16, 10, C.G0);
    for (let y = 10; y < 20; y += 2) rect(b, 8, y, 16, 1, C.G1);
    rect(b, 10, 12, 9, 1, C.MINT); rect(b, 10, 15, 12, 1, C.MINT);
    if (blink) rect(b, 10, 17, 2, 2, C.MINT);
    rect(b, 9, 23, 14, 1, C.S1); rect(b, 11, 24, 10, 4, C.WHITE); rect(b, 12, 25, 6, 1, C.S8); rect(b, 12, 27, 4, 1, C.S8);
    rect(b, 24, 24, 2, 2, C.MINT); rect(b, 24, 27, 2, 2, C.RED);
    rect(b, 14, 4, 4, 2, C.S6); rect(b, 14, 1, 4, 3, mint ? C.MINT : C.RED); px(b, 15, 1, C.WHITE);
    return b;
  }

  /**
   * Entry 1 of the logbook as it came out of the tin: one line, two names,
   * each in the other one's hand. V-TGM writes small and exactly (and
   * underlines the 3, because of the conversation it saves). R-3MI writes
   * large, with a ruler.
   *
   * Line 2 is the player's. `name` is what they have written there (see
   * cleanName), `shown` how many of its letters the pencil has got to;
   * leave it out for all of them.
   */
  function page(free, tick, name, shown) {
    const w = 132, h = 78;
    const b = buf(w, h, C.WHITE);
    frame(b, 0, 0, w, h, C.S8);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (((x * 13 + y * 7) % 53) === 0) px(b, x, y, C.PEACH);
    [14, 39, 64].forEach((y) => { disc(b, 7, y, 2, C.S9); disc(b, 7, y, 1, C.S4); });
    text(b, "LOGBUCH", 16, 5, C.S7);
    text(b, "7C-0001", w - 6 - tw("7C-0001"), 5, C.S9);                                    // the survey point it lies at
    line(b, 14, 13, w - 5, 13, C.S9, 1);
    line(b, 13, 2, 13, h - 3, C.SALMON, 1);
    /* line 1 */
    text(b, "1", 17, 24, C.S7);
    const xa = 28;
    const ea = text(b, "R-3MI", xa, 21, C.RED_D, 2);
    rect(b, xa + 16, 33, 6, 1, C.RED_D); rect(b, xa + 16, 35, 6, 1, C.RED_D);            // the 3, underlined twice
    text(b, "+", ea + 3, 24, C.S7);
    const x2 = ea + 12;
    const wb = tw("V-TGM") * 2;
    line(b, x2 - 3, 32, x2 + wb + 3, 32, C.S9, 1);                                        // the ruler line
    for (let x = x2 - 3; x <= x2 + wb + 3; x += 4) px(b, x, 33, C.S9);
    text(b, "V-TGM", x2, 21, C.G2, 2);
    line(b, 14, 41, w - 5, 41, C.S10, 1);
    /* line 2 */
    text(b, "2", 17, 52, C.S7);
    for (let x = 28; x < w - 8; x += 3) px(b, x, 60, C.S8);
    if (free) {
      const all = String(name || "");
      if (!all) {
        if (tick) rect(b, 28, 49, 2, 10, C.PINK);
        /* a pencil, waiting */
        pencil(b, w - 35, 64, w - 14, 46);
      } else {
        /* in pencil, by hand: no ruler, so the letters do not quite keep to the line */
        const sc = tw(all) * 2 <= LINE2_W ? 2 : 1;
        const top = sc === 2 ? 49 : 53;
        const n = shown == null ? all.length : Math.max(0, Math.min(all.length, shown));
        let x = 28;
        for (let i = 0; i < n; i++) {
          if (x + tw(all[i]) * sc > 28 + LINE2_W + 1) break;                           // never past the end of the line
          x = text(b, all[i], x, top + WOBBLE[i % WOBBLE.length], C.S5, sc);
        }
        /* the pencil stays where it stopped writing. A long entry leaves it no room there:
           while it writes it stands steeper, and afterwards it is put down under the line */
        const tip = x + 1;
        if (tip + 21 <= w - 7) pencil(b, tip, 61, tip + 21, 45);
        else if (n < all.length) pencil(b, Math.min(tip, w - 12), 61, w - 7, 45);
        else { rect(b, w - 36, 63, 22, 2, C.AMBER); rect(b, w - 14, 63, 3, 2, C.PINK); px(b, w - 38, 64, C.S2); px(b, w - 37, 63, C.PEACH); px(b, w - 37, 64, C.PEACH); }
      }
    }
    line(b, 14, 67, w - 5, 67, C.S10, 1);
    return b;
  }

  /** How wide line 2 is, and how a hand without a ruler wanders. */
  const LINE2_W = 96;
  const WOBBLE = [0, 0, 1, 0, -1, 0, 0, 1, 0, -1, 0, 1];
  const NAME_MAX = 20;

  function pencil(b, x0, y0, x1, y1) {
    line(b, x0 + 1, y0 - 2, x1, y1, C.AMBER, 2);
    line(b, x1 + 1, y1, x1 + 3, y1 - 2, C.PINK, 2);
    px(b, x0, y0, C.S2); px(b, x0 + 1, y0 - 1, C.PEACH);
  }

  const NO_GLYPH = K.glyphBits("\u2603");
  const canWrite = (ch) => ch === "?" || !!WIDE[ch] || K.glyphBits(ch) !== NO_GLYPH;

  /**
   * What somebody typed, as it can be written on the page: capitals, the
   * letters the font has, at most twenty of them and no more than fit on
   * the line (M and W are wide). Accents come off (é is written E), ä ö ü
   * stay, ß becomes SS.
   */
  function cleanName(raw) {
    const s = String(raw == null ? "" : raw).toUpperCase().replace(/\u1e9e|ß/g, "SS").replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ");
    let out = "";
    for (const c0 of s) {
      let ch = c0;
      if ("ÄÖÜ".indexOf(ch) < 0 && ch.normalize) ch = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (ch.length !== 1) continue;
      if (ch === " ") { if (out && out[out.length - 1] !== " ") out += " "; continue; }
      if (canWrite(ch)) out += ch;
    }
    out = out.trim().slice(0, NAME_MAX).trim();
    while (out && tw(out) > LINE2_W) out = out.slice(0, -1).trim();
    return out;
  }

  /** MESSFOTO 7C-0001: the handshake, as the camera caught it. */
  function photo() {
    const E = root.EMBLEM;
    const w = E.W + 14, h = E.H + 24;
    const b = buf(w, h, C.WHITE);
    frame(b, 0, 0, w, h, C.S8);
    rect(b, 6, 6, E.W + 2, E.H + 2, C.S1);
    E.pixels("all", "lit").forEach(([x, y, i]) => px(b, 7 + x, 7 + y, i));
    textC(b, "MESSFOTO", w / 2, E.H + 11, C.S6);
    textC(b, "7C-0001", w / 2, E.H + 17, C.S8);
    return b;
  }

  /** The small signs in a board's legend. 13 x 11. */
  function icon(name) {
    const b = buf(13, 11, 255);
    const cx = 6, cy = 5;
    if (name === "cross") { for (let k = -3; k <= 3; k++) { px(b, cx + k, cy + k, C.WHITE); px(b, cx + k, cy - k, C.WHITE); } }
    else if (name === "screw") { rect(b, 2, 1, 9, 9, C.S8); frame(b, 2, 1, 9, 9, C.S1); rect(b, 4, 3, 5, 5, C.RED); line(b, 4, 5, 8, 5, C.S2, 1); line(b, 6, 3, 6, 7, C.S2, 1); }
    else if (name === "pick") { disc(b, cx, cy, 3, C.MINT); ring(b, cx, cy, 5, C.WHITE); }
    else if (name === "ok") { disc(b, cx, cy, 4, C.G2); px(b, cx - 2, cy, C.WHITE); px(b, cx - 1, cy + 1, C.WHITE); px(b, cx, cy, C.WHITE); px(b, cx + 1, cy - 1, C.WHITE); px(b, cx + 2, cy - 2, C.WHITE); }
    else if (name === "no") { disc(b, cx, cy, 4, C.RED_D); for (let k = -2; k <= 2; k++) { px(b, cx + k, cy + k, C.WHITE); px(b, cx + k, cy - k, C.WHITE); } }
    else if (name === "swap") { rect(b, 0, 2, 5, 7, C.G2); rect(b, 8, 2, 5, 7, C.RED_D); px(b, 6, 4, C.WHITE); px(b, 5, 5, C.WHITE); px(b, 7, 5, C.WHITE); px(b, 6, 6, C.WHITE); }
    else if (name === "here") { disc(b, cx, cy + 1, 3, C.WHITE); ring(b, cx, cy + 1, 4, C.PINK); rect(b, cx - 3, 0, 3, 3, C.RED); rect(b, cx + 1, 0, 3, 3, C.MINT); }
    else if (name === "path") { rect(b, 0, 5, 13, 2, C.S10); }
    else if (name === "done") { for (let x = 0; x < 13; x++) if (x % 6 < 3) rect(b, x, 5, 1, 2, C.PINK); }
    return b;
  }

  /** Put a buffer on a canvas, one canvas pixel per buffer pixel. */
  function toCanvas(canvas, b) {
    if (canvas.width !== b.w) canvas.width = b.w;
    if (canvas.height !== b.h) canvas.height = b.h;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(b.w, b.h);
    const out = new Uint32Array(img.data.buffer), PAL = K.PALETTE_U32;
    for (let i = 0; i < b.d.length; i++) out[i] = b.d[i] === 255 ? 0 : PAL[b.d[i]];
    ctx.putImageData(img, 0, 0);
  }

  root.BOARDS = {
    draw: draw, targets: targets, hintFor: hintFor,
    crtFace: crtFace, panelFace: panelFace, chartFace: chartFace, mapFace: mapFace,
    logPortrait: logPortrait, page: page, photo: photo, icon: icon, toCanvas: toCanvas, buf: buf,
    cleanName: cleanName, NAME_MAX: NAME_MAX,
    BAUM_W: BAUM_W, BAUM_H: BAUM_H, LAYOUT: LAYOUT, ICON: ICON, TOKEN: TOKEN
  };
})(typeof window !== "undefined" ? window : globalThis);
