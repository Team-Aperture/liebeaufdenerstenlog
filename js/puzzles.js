/* =====================================================================
 * puzzles.js — the three measurements, as pure rules.
 *
 * No drawing, no text, no DOM: only what a board is, which moves exist
 * and what follows from them. Every board keeps its moves, never its
 * result; a saved board is played again from the start with these same
 * rules, so a position that cannot exist simply does not load.
 *
 *   kabel   KABELSALAT        swap two plugs until no cable crosses another
 *   baum    WER IST WER       swap the JA and NEIN signs of a question
 *   weg     DER GEMEINSAME WEG  walk every path exactly once
 *
 * Each has a practice round (0) and the real one (1). None of the three
 * appears in any other part of the series; tests/run.js counts every
 * board through with rules of its own.
 *
 * Common shape:
 *   P.fresh(round)            -> state
 *   P.act(state, action)      -> true if something changed
 *   P.view(state)             -> everything a board or a status line needs
 *   P.moves(state)            -> what to save
 *   P.replay(round, moves)    -> state, or null if the moves are not possible
 * ===================================================================== */
"use strict";

(function (root) {
  /* ==================================================================
   * 1 · KABELSALAT
   *
   * Plugs sit in sockets on a panel. Two log lines run from the top of
   * the panel to the bottom, each through four relay plugs. Tapping two
   * plugs swaps their sockets. The four end sockets are screwed down.
   * Goal: no cable crosses another.
   *
   * Real round: twelve sockets on the outline of a heart. Out of the
   * 40,320 ways to seat the eight loose plugs exactly one is free of
   * crossings: the red line down the left side, the green one down the
   * right. Nobody says "heart" before it is there.
   * ================================================================== */
  const KABEL = [
    {
      id: "uebung",
      w: 140, h: 132,
      /* a loop through four plugs on the corners of a square */
      slots: [[44, 36], [96, 36], [96, 96], [44, 96]],
      fixed: [],
      plugs: [{ id: "a", col: "amber" }, { id: "b", col: "amber" }, { id: "c", col: "amber" }, { id: "d", col: "amber" }],
      edges: [[0, 1, "amber"], [1, 2, "amber"], [2, 3, "amber"], [3, 0, "amber"]],
      start: [0, 2, 1, 3]            // plug at slot 0, 1, 2, 3
    },
    {
      id: "herz",
      w: 140, h: 132,
      slots: [
        [63, 40], [77, 40], [64, 114], [76, 114],                   // 0-3: in red, in green, out red, out green (fixed)
        [58, 20], [32, 18], [16, 46], [38, 86],                     // 4-7: left side, top to bottom
        [82, 20], [108, 18], [124, 46], [102, 86]                   // 8-11: right side, top to bottom
      ],
      fixed: [0, 1, 2, 3],
      plugs: [
        { id: "ri", col: "red", end: true }, { id: "gi", col: "green", end: true },
        { id: "ro", col: "red", end: true }, { id: "go", col: "green", end: true },
        { id: "r1", col: "red" }, { id: "r2", col: "red" }, { id: "r3", col: "red" }, { id: "r4", col: "red" },
        { id: "g1", col: "green" }, { id: "g2", col: "green" }, { id: "g3", col: "green" }, { id: "g4", col: "green" }
      ],
      edges: [
        [0, 4, "red"], [4, 5, "red"], [5, 6, "red"], [6, 7, "red"], [7, 2, "red"],
        [1, 8, "green"], [8, 9, "green"], [9, 10, "green"], [10, 11, "green"], [11, 3, "green"]
      ],
      /* plug at each slot. Five swaps at the least; r2 already sits where it belongs. */
      start: [0, 1, 2, 3, 9, 5, 11, 8, 6, 10, 4, 7]
    }
  ];

  function segCross(a, b, c, d) {
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
    if (!(o1 * o2 < 0 && o3 * o4 < 0)) return null;
    const den = (a[0] - b[0]) * (c[1] - d[1]) - (a[1] - b[1]) * (c[0] - d[0]);
    const t = ((a[0] - c[0]) * (c[1] - d[1]) - (a[1] - c[1]) * (c[0] - d[0])) / den;
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  }

  const kabel = {
    id: "kabel",
    rounds: KABEL,
    fresh(round) {
      const R = KABEL[round];
      return { r: round, at: R.start.slice(), sel: null, hist: [] };
    },
    /** slot of every plug */
    slotOf(st) { const s = []; st.at.forEach((plug, slot) => { s[plug] = slot; }); return s; },
    crossings(st) {
      const R = KABEL[st.r], so = kabel.slotOf(st), out = [];
      for (let i = 0; i < R.edges.length; i++) for (let j = i + 1; j < R.edges.length; j++) {
        const [a, b] = R.edges[i], [c, d] = R.edges[j];
        if (a === c || a === d || b === c || b === d) continue;
        const p = segCross(R.slots[so[a]], R.slots[so[b]], R.slots[so[c]], R.slots[so[d]]);
        if (p) out.push({ x: p[0], y: p[1], e: [i, j] });
      }
      return out;
    },
    movable(st, slot) { return KABEL[st.r].fixed.indexOf(slot) < 0; },
    act(st, a) {
      const R = KABEL[st.r];
      if (a.t === "tap") {
        const s = a.slot | 0;
        if (s < 0 || s >= R.slots.length || !kabel.movable(st, s)) return false;
        if (st.sel == null) { st.sel = s; return true; }
        if (st.sel === s) { st.sel = null; return true; }
        return kabel.act(st, { t: "swap", a: st.sel, b: s });
      }
      if (a.t === "swap") {
        const i = a.a | 0, j = a.b | 0;
        if (i === j || i < 0 || j < 0 || i >= R.slots.length || j >= R.slots.length) return false;
        if (!kabel.movable(st, i) || !kabel.movable(st, j)) return false;
        const t = st.at[i]; st.at[i] = st.at[j]; st.at[j] = t;
        st.hist.push([i, j]); st.sel = null;
        return true;
      }
      if (a.t === "undo") {
        const h = st.hist.pop();
        if (!h) return false;
        const t = st.at[h[0]]; st.at[h[0]] = st.at[h[1]]; st.at[h[1]] = t;
        st.sel = null;
        return true;
      }
      if (a.t === "reset") {
        if (!st.hist.length && st.sel == null) return false;
        st.at = R.start.slice(); st.hist = []; st.sel = null;
        return true;
      }
      return false;
    },
    view(st) {
      const R = KABEL[st.r];
      const x = kabel.crossings(st);
      /* which cables are involved in a crossing */
      const bad = {};
      x.forEach((c) => { bad[c.e[0]] = true; bad[c.e[1]] = true; });
      return { round: R, at: st.at, sel: st.sel, crossings: x, count: x.length, badEdges: bad,
               solved: x.length === 0, moves: st.hist.length, canUndo: st.hist.length > 0 };
    },
    solved(st) { return kabel.crossings(st).length === 0; },
    moves(st) { return st.hist.map((h) => h.slice()); },
    replay(round, moves) {
      if (!KABEL[round] || !Array.isArray(moves)) return null;
      const st = kabel.fresh(round);
      for (const m of moves) if (!Array.isArray(m) || !kabel.act(st, { t: "swap", a: m[0], b: m[1] })) return null;
      return st;
    },
    /** What a reload brings back besides the moves: the plug that was picked up. */
    restore(st, saved) {
      const s = saved && saved.sel;
      if (Number.isInteger(s) && s >= 0 && s < KABEL[st.r].slots.length && kabel.movable(st, s)) st.sel = s;
      return st;
    },
    /** The next swap that puts one more plug where it belongs (for the third help stage). */
    nextSwap(st) {
      const R = KABEL[st.r];
      const goal = kabel.goal(st.r);
      for (let s = 0; s < R.slots.length; s++) {
        if (!kabel.movable(st, s) || st.at[s] === goal[s]) continue;
        return [s, st.at.indexOf(goal[s])];
      }
      return null;
    },
    /** One layout without crossings (the only one on the heart). */
    goal(round) { return round === 1 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [0, 1, 2, 3]; }
  };

  /* ==================================================================
   * 2 · WER IST WER
   *
   * A chart of yes/no questions that tells the facility what something
   * is. Whoever is tested answers truthfully and follows the sign that
   * says the answer. R-3MI has dusted the signs and hung them back
   * alphabetically, so every JA now hangs on the left. The player swaps
   * the two signs of a question until everyone arrives at their own
   * name. 2^5 = 32 charts, exactly one is right.
   * ================================================================== */
  const BAUM = [
    {
      id: "uebung",
      w: 156, h: 140,
      nodes: [{ id: "q0", x: 78, y: 50, key: "rot", L: "leaf:r3mi", R: "leaf:vtgm", yes: "R" }],
      leaves: { r3mi: { x: 44, y: 104 }, vtgm: { x: 112, y: 104 } },
      subjects: [
        { id: "r3mi", is: "r3mi", ans: { rot: false } },
        { id: "vtgm", is: "vtgm", ans: { rot: true } }
      ],
      start: { q0: "L" }
    },
    {
      id: "wer",
      w: 156, h: 140,
      /* L / R: where each exit leads. yes: on which side JA belongs. */
      nodes: [
        { id: "q1", x: 86, y: 24, key: "wurzeln", L: "q2", R: "leaf:pflanze", yes: "R" },
        { id: "q2", x: 56, y: 50, key: "gross", L: "q3", R: "q4", yes: "L" },
        { id: "q3", x: 28, y: 78, key: "moebel", L: "leaf:schrank", R: "leaf:r3mi", yes: "R" },
        { id: "q4", x: 84, y: 78, key: "korrigiert", L: "leaf:vtgm", R: "q5", yes: "L" },
        { id: "q5", x: 114, y: 100, key: "freiwillig", L: "leaf:tasse", R: "leaf:sie", yes: "R" }
      ],
      leaves: {
        pflanze: { x: 134, y: 50 }, schrank: { x: 12, y: 118 }, r3mi: { x: 42, y: 118 },
        vtgm: { x: 70, y: 118 }, tasse: { x: 100, y: 128 }, sie: { x: 130, y: 128 }
      },
      subjects: [
        { id: "r3mi", is: "r3mi", ans: { wurzeln: false, gross: true, moebel: true } },
        { id: "vtgm", is: "vtgm", ans: { wurzeln: false, gross: false, korrigiert: true } },
        { id: "pflanze", is: "pflanze", ans: { wurzeln: true, gross: false, korrigiert: false, freiwillig: false, moebel: false } },
        { id: "sie", is: "sie", ans: { wurzeln: false, gross: false, korrigiert: false, freiwillig: true } }
      ],
      start: { q1: "L", q2: "L", q3: "L", q4: "L", q5: "L" }
    }
  ];

  const baum = {
    id: "baum",
    rounds: BAUM,
    fresh(round) {
      return { r: round, ja: Object.assign({}, BAUM[round].start), flips: [], sent: null };
    },
    node(round, id) { return BAUM[round].nodes.find((n) => n.id === id); },
    /** The way one subject takes: [{node, answer, side, to}], and the leaf it ends on. */
    run(st, subjectId) {
      const R = BAUM[st.r];
      const sub = R.subjects.find((s) => s.id === subjectId);
      const path = [];
      let at = R.nodes[0].id, guard = 0;
      while (at.indexOf("leaf:") !== 0 && guard++ < 20) {
        const n = baum.node(st.r, at);
        const answer = !!sub.ans[n.key];
        const jaSide = st.ja[n.id];
        const side = answer ? jaSide : (jaSide === "L" ? "R" : "L");
        const to = n[side];
        path.push({ node: n.id, key: n.key, answer: answer, side: side, to: to });
        at = to;
      }
      const leaf = at.slice(5);
      return { subject: subjectId, path: path, leaf: leaf, ok: leaf === sub.is };
    },
    act(st, a) {
      const R = BAUM[st.r];
      if (a.t === "flip") {
        if (!baum.node(st.r, a.node)) return false;
        st.ja[a.node] = st.ja[a.node] === "L" ? "R" : "L";
        st.flips.push(a.node);
        return true;
      }
      if (a.t === "send") {
        if (!R.subjects.some((s) => s.id === a.subject)) return false;
        st.sent = a.subject;
        return true;
      }
      if (a.t === "undo") {
        const n = st.flips.pop();
        if (!n) return false;
        st.ja[n] = st.ja[n] === "L" ? "R" : "L";
        return true;
      }
      if (a.t === "reset") {
        if (!st.flips.length) return false;
        st.ja = Object.assign({}, R.start); st.flips = []; st.sent = null;
        return true;
      }
      return false;
    },
    view(st) {
      const R = BAUM[st.r];
      const runs = R.subjects.map((s) => baum.run(st, s.id));
      const wrong = runs.filter((r) => !r.ok);
      return { round: R, ja: st.ja, runs: runs, wrong: wrong.length, solved: wrong.length === 0,
               sent: st.sent, moves: st.flips.length, canUndo: st.flips.length > 0 };
    },
    solved(st) { return baum.view(st).solved; },
    moves(st) { return st.flips.slice(); },
    replay(round, moves) {
      if (!BAUM[round] || !Array.isArray(moves)) return null;
      const st = baum.fresh(round);
      for (const m of moves) if (!baum.act(st, { t: "flip", node: m })) return null;
      return st;
    },
    /** What a reload brings back besides the moves: whose way is being shown. */
    restore(st, saved) {
      const s = saved && saved.sent;
      if (typeof s === "string" && BAUM[st.r].subjects.some((x) => x.id === s)) st.sent = s;
      return st;
    },
    /** A question whose signs hang the wrong way round (for the third help stage). */
    nextFlip(st) {
      const n = BAUM[st.r].nodes.find((q) => st.ja[q.id] !== q.yes);
      return n ? n.id : null;
    }
  };

  /* ==================================================================
   * 3 · DER GEMEINSAME WEG
   *
   * The site plan. Both step counters agree: the two units set off at
   * the gate and walked every path exactly once. The player walks it
   * again from place to place. A path cannot be used twice.
   *
   * Only two places have an odd number of paths: the gate and one other.
   * Wherever the walk goes, it can only end there. That is where the
   * tin was.
   * ================================================================== */
  const WEG = [
    {
      id: "uebung",
      w: 160, h: 120,
      nodes: [
        { id: "start", x: 44, y: 84 }, { id: "p", x: 44, y: 36 }, { id: "q", x: 96, y: 36 }, { id: "ende", x: 124, y: 84 }
      ],
      edges: [["start", "p"], ["p", "q"], ["q", "start"], ["start", "ende"]],
      start: "start"
    },
    {
      id: "gelaende",
      w: 160, h: 120,
      nodes: [
        { id: "tor", x: 14, y: 60 },
        { id: "halt", x: 44, y: 22 },
        { id: "wiese", x: 44, y: 98 },
        { id: "teich", x: 66, y: 60 },
        { id: "turm", x: 128, y: 20 },
        { id: "bach", x: 128, y: 100 },
        { id: "punkt", x: 110, y: 60 }
      ],
      edges: [
        ["tor", "halt"], ["tor", "teich"], ["tor", "wiese"],
        ["halt", "turm"], ["wiese", "bach"],
        ["teich", "turm"], ["teich", "bach"], ["teich", "punkt"],
        ["turm", "bach"], ["turm", "punkt"], ["bach", "punkt"]
      ],
      start: "tor",
      /* metres on the ground per board pixel, so the LOG can do sums */
      scale: 4
    }
  ];

  const ekey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);

  const weg = {
    id: "weg",
    rounds: WEG,
    fresh(round) { return { r: round, at: WEG[round].start, used: {}, trail: [WEG[round].start] }; },
    neighbours(st, id) {
      const out = [];
      WEG[st.r].edges.forEach(([a, b]) => { if (a === id) out.push(b); else if (b === id) out.push(a); });
      return out;
    },
    /** Places that can be walked to from here: joined by a path that has not been used. */
    open(st) { return weg.neighbours(st, st.at).filter((n) => !st.used[ekey(st.at, n)]); },
    act(st, a) {
      const R = WEG[st.r];
      if (a.t === "go") {
        if (weg.open(st).indexOf(a.node) < 0) return false;
        st.used[ekey(st.at, a.node)] = true;
        st.at = a.node; st.trail.push(a.node);
        return true;
      }
      if (a.t === "undo") {
        if (st.trail.length < 2) return false;
        const here = st.trail.pop(), before = st.trail[st.trail.length - 1];
        delete st.used[ekey(here, before)];
        st.at = before;
        return true;
      }
      if (a.t === "reset") {
        if (st.trail.length < 2) return false;
        st.at = R.start; st.used = {}; st.trail = [R.start];
        return true;
      }
      return false;
    },
    view(st) {
      const R = WEG[st.r];
      const usedN = Object.keys(st.used).length;
      const left = R.edges.length - usedN;
      const open = weg.open(st);
      return { round: R, at: st.at, trail: st.trail, used: st.used, usedN: usedN, left: left, open: open,
               solved: left === 0, stuck: left > 0 && open.length === 0, moves: st.trail.length - 1,
               canUndo: st.trail.length > 1, walked: weg.length(st), isUsed: (a, b) => !!st.used[ekey(a, b)] };
    },
    solved(st) { return Object.keys(st.used).length === WEG[st.r].edges.length; },
    moves(st) { return st.trail.slice(1); },
    replay(round, moves) {
      if (!WEG[round] || !Array.isArray(moves)) return null;
      const st = weg.fresh(round);
      for (const m of moves) if (!weg.act(st, { t: "go", node: m })) return null;
      return st;
    },
    pos(round, id) { return WEG[round].nodes.find((n) => n.id === id); },
    /** Metres walked so far (real round), from the plan's scale. */
    length(st) {
      const R = WEG[st.r];
      let px = 0;
      for (let i = 1; i < st.trail.length; i++) {
        const a = weg.pos(st.r, st.trail[i - 1]), b = weg.pos(st.r, st.trail[i]);
        px += Math.hypot(a.x - b.x, a.y - b.y);
      }
      return Math.round(px * (R.scale || 1));
    },
    /** Is there still a complete walk from this position? (for the third help stage) */
    canFinish(st) {
      const R = WEG[st.r];
      const rec = (at, used, n) => {
        if (n === R.edges.length) return true;
        for (const [a, b] of R.edges) {
          const k = ekey(a, b);
          if (used[k] || (a !== at && b !== at)) continue;
          used[k] = true;
          const ok = rec(a === at ? b : a, used, n + 1);
          delete used[k];
          if (ok) return true;
        }
        return false;
      };
      return rec(st.at, Object.assign({}, st.used), Object.keys(st.used).length);
    },
    /** A next step from which the walk can still be finished. */
    nextStep(st) {
      for (const n of weg.open(st)) {
        const probe = { r: st.r, at: st.at, used: Object.assign({}, st.used), trail: st.trail.slice() };
        weg.act(probe, { t: "go", node: n });
        if (weg.canFinish(probe)) return n;
      }
      return null;
    }
  };

  const ALL = { kabel: kabel, baum: baum, weg: weg };

  root.PUZZLES = {
    kabel: kabel, baum: baum, weg: weg,
    get: (id) => ALL[id],
    ids: ["kabel", "baum", "weg"],
    segCross: segCross
  };
})(typeof window !== "undefined" ? window : globalThis);
