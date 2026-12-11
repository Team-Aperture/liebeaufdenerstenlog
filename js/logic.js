/* =====================================================================
 * logic.js — the story runner and the interactions, without a screen.
 *
 * Everything in here is a plain function over a plain object (the
 * `story` part of the save), so the very same code drives the game in
 * the browser and the graph tests in Node (tests/run.js). Nothing here
 * draws, plays a sound or touches the DOM.
 *
 * A story position is
 *   scene   stable scene id from STORY.scenes
 *   i       index of the line on screen (into the scene's full list)
 *   mode    "line" while lines play, "then" once the scene's lines are done
 *   aside   { key, i } while an interaction plays a short run of lines
 *
 * Interaction state lives next to it (inspected, cams, play, stamps) so
 * a reload in the middle of an interaction comes back to the same spot.
 * ===================================================================== */
"use strict";

(function (root) {
  const S = () => root.STORY;

  /* The stamp grid: points where the two hands can meet. */
  const GRID_W = 9, GRID_H = 5;
  const CENTER = { x: 4, y: 2 };
  /* One grid step in stage pixels, and the width of one stamp half:
   * two halves further apart than this no longer touch at all. */
  const STEP = 8, HALF = 23;

  function freshStory() {
    return {
      scene: S().entry,
      i: 0,
      mode: "line",
      aside: null,
      queue: [],
      vx: {},              /* view changes made by asides in this scene */
      px: {},              /* poses set by asides in this scene */
      choices: { sig: null, first: null, note: null, souvenir: null },
      inspected: {},
      cams: {},
      camView: null,
      play: null,
      stamps: null,
      records: { 1: false, 2: false, 3: false },
      finished: false,
      flags: {}
    };
  }

  /* ------------------------------------------------------------------
   * Lines
   * ------------------------------------------------------------------ */
  function passes(line, st) {
    if (!line || !line.if) return true;
    return Object.keys(line.if).every((k) => {
      const want = line.if[k];
      const have = st.choices[k];
      return Array.isArray(want) ? want.indexOf(have) !== -1 : have === want;
    });
  }

  const sceneOf = (st) => S().scenes[st.scene];
  const asideLines = (st) => (st.aside ? S().asides[st.aside.key] || [] : []);

  function applyEffects(st, line) {
    if (!line) return;
    if (line.set) {
      if (line.set.record) st.records[line.set.record] = true;
      if (line.set.finished) st.finished = true;
    }
  }

  /** Make the position point at something that can be shown. */
  function settle(st) {
    for (let guard = 0; guard < 400; guard++) {
      if (st.aside) {
        const lines = asideLines(st);
        while (st.aside.i < lines.length && !passes(lines[st.aside.i], st)) st.aside.i++;
        if (st.aside.i < lines.length) {
          const line = lines[st.aside.i];
          applyEffects(st, line);
          if (line.view) Object.assign(st.vx, line.view);
          if (line.pose) Object.assign(st.px, line.pose);
          return;
        }
        st.aside = st.queue.length ? { key: st.queue.shift(), i: 0 } : null;
        continue;
      }
      const sc = sceneOf(st);
      if (!sc) { st.scene = S().entry; st.i = 0; st.mode = "line"; continue; }
      if (st.mode === "line") {
        while (st.i < sc.lines.length && !passes(sc.lines[st.i], st)) st.i++;
        if (st.i < sc.lines.length) { applyEffects(st, sc.lines[st.i]); return; }
        st.mode = "then";
      }
      if (sc.then.goto) { enter(st, sc.then.goto); continue; }
      if (sc.then.interaction) initInteraction(st, sc.then.interaction);
      return;
    }
    throw new Error("story runner did not settle at " + st.scene);
  }

  function enter(st, id) {
    if (!S().scenes[id]) throw new Error("unknown scene " + id);
    st.scene = id;
    st.i = 0;
    st.mode = "line";
    st.aside = null;
    st.queue = [];
    st.vx = {};
    st.px = {};
    settle(st);
  }

  /**
   * What is on screen right now.
   *   { kind: "line", line, aside }  a line to show
   *   { kind: "choice", choice }     pick one of the options
   *   { kind: "interact", name }     an interaction is open
   *   { kind: "end" }                the story is finished
   */
  function current(st) {
    settle(st);
    if (st.aside) return { kind: "line", line: asideLines(st)[st.aside.i], aside: st.aside.key };
    const sc = sceneOf(st);
    if (st.mode === "line") return { kind: "line", line: sc.lines[st.i], aside: null };
    if (sc.then.choice) return { kind: "choice", choice: sc.then };
    if (sc.then.interaction) return { kind: "interact", name: sc.then.interaction };
    return { kind: "end" };
  }

  /** Next line. Does nothing while a choice or interaction waits. */
  function advance(st) {
    settle(st);
    if (st.aside) { st.aside.i++; settle(st); return true; }
    if (st.mode !== "line") return false;
    st.i++;
    settle(st);
    return true;
  }

  function choose(st, optionId) {
    const cur = current(st);
    if (cur.kind !== "choice") return false;
    const opt = cur.choice.options.find((o) => o.id === optionId);
    if (!opt) return false;
    st.choices[cur.choice.choice] = opt.id;
    enter(st, opt.next);
    return true;
  }

  /* ------------------------------------------------------------------
   * What the stage shows, folded from the start of the scene
   * ------------------------------------------------------------------ */
  function viewAt(st) {
    const sc = sceneOf(st);
    const v = Object.assign({}, sc.view || {});
    const upto = st.mode === "line" ? st.i : sc.lines.length - 1;
    for (let k = 0; k <= upto && k < sc.lines.length; k++) {
      const line = sc.lines[k];
      if (line.view && passes(line, st)) Object.assign(v, line.view);
    }
    Object.assign(v, st.vx);
    return v;
  }

  function posesAt(st) {
    const sc = sceneOf(st);
    const p = {};
    const upto = st.mode === "line" ? st.i : sc.lines.length - 1;
    for (let k = 0; k <= upto && k < sc.lines.length; k++) {
      const line = sc.lines[k];
      if (line.pose && passes(line, st)) Object.assign(p, line.pose);
    }
    return Object.assign(p, st.px);
  }

  /* ------------------------------------------------------------------
   * Interactions
   * ------------------------------------------------------------------ */
  function initInteraction(st, name) {
    if (name === "playback" && !st.play) st.play = { moment: 0, mode: "trace", found: false };
    if (name === "stamps" && !st.stamps) {
      st.stamps = { sel: null, cur: { x: CENTER.x, y: CENTER.y }, a: null, b: null,
                    hist: [], done: false, assisted: false, said: {} };
    }
  }

  function playAside(st, key) {
    if (!S().asides[key]) return;
    if (st.aside) st.queue.push(key);
    else st.aside = { key: key, i: 0 };
  }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /**
   * How two placed stamps sit relative to each other. `a` is the small
   * unit's half (its hand on its right edge), `b` the tall unit's half
   * (hand on its left edge). They belong on the same point.
   */
  function relation(a, b) {
    const dx = a.x - b.x, dy = a.y - b.y;
    if (dx === 0 && dy === 0) return "aligned";
    if (dy !== 0 && Math.abs(dx) <= 1) return "offset";
    if (dx > 0) return dx * STEP < HALF * 2 ? "overlap" : "reversed";
    return "apart";
  }

  function stampsEvaluate(st) {
    const s = st.stamps;
    if (s.a && s.b) {
      const rel = relation(s.a, s.b);
      if (rel === "aligned") {
        s.done = true;
        s.sel = null;
        if (s.assisted) playAside(st, "stamp.assist");
        playAside(st, "stamp.done");
        return rel;
      }
      if (!s.said[rel]) { s.said[rel] = true; playAside(st, "stamp." + rel); }
      return rel;
    }
    const only = s.a ? "A" : s.b ? "B" : null;
    if (only && !s.said.first) { s.said.first = true; playAside(st, "stamp.first" + only); }
    return only ? "single" : "empty";
  }

  const REDUCERS = {
    inspect(st, a) {
      if (a.type === "inspect") {
        const item = S().inspect.find((o) => o.id === a.id);
        if (!item) return false;
        st.inspected[a.id] = true;
        playAside(st, item.aside);
        return true;
      }
      return false;
    },

    camera(st, a) {
      if (a.type !== "camera" || (a.cam !== "his" && a.cam !== "hers")) return false;
      if (!st.choices.first) st.choices.first = a.cam;
      st.camView = a.cam;
      if (!st.cams[a.cam]) {
        st.cams[a.cam] = true;
        playAside(st, "cam." + a.cam);
        if (st.cams.his && st.cams.hers) playAside(st, "cam.both");
      }
      return true;
    },

    playback(st, a) {
      const p = st.play;
      const n = S().moments.length;
      if (a.type === "step") p.moment = clamp(p.moment + (a.dir < 0 ? -1 : 1), 0, n - 1);
      else if (a.type === "rewind") p.moment = 0;
      else if (a.type === "mode") p.mode = a.mode === "room" || a.mode === "trace" ? a.mode
                                          : (p.mode === "room" ? "trace" : "room");
      else return false;
      if (!p.found && p.mode === "room" && p.moment >= 1) {
        p.found = true;
        playAside(st, "play.discover");
      }
      return true;
    },

    stamps(st, a) {
      const s = st.stamps;
      if (s.done && a.type !== "noop") return false;
      const other = (w) => (w === "a" ? "b" : "a");
      switch (a.type) {
        case "select": {
          if (a.which !== "a" && a.which !== "b") return false;
          s.sel = a.which;
          const placed = s[a.which], partner = s[other(a.which)];
          s.cur = placed ? { x: placed.x, y: placed.y }
                : partner ? { x: partner.x, y: partner.y } : { x: CENTER.x, y: CENTER.y };
          return true;
        }
        case "move": {
          if (!s.sel) return false;
          s.cur = { x: clamp(s.cur.x + (a.dx | 0), 0, GRID_W - 1), y: clamp(s.cur.y + (a.dy | 0), 0, GRID_H - 1) };
          return true;
        }
        case "place": {
          let which = a.which || s.sel;
          if (!which) {
            /* Nothing in hand: if only one stamp is still free, use it. */
            if (!s.a && s.b) which = "a";
            else if (!s.b && s.a) which = "b";
            else return false;
          }
          let p = a.at ? { x: clamp(a.at.x | 0, 0, GRID_W - 1), y: clamp(a.at.y | 0, 0, GRID_H - 1) }
                       : { x: s.cur.x, y: s.cur.y };
          const partner = s[other(which)];
          /* Forgiving: one step off in any direction snaps onto the partner. */
          if (partner && Math.abs(p.x - partner.x) <= 1 && Math.abs(p.y - partner.y) <= 1) {
            p = { x: partner.x, y: partner.y };
          }
          s.hist.push({ which: which, prev: s[which] });
          s[which] = p;
          s.cur = { x: p.x, y: p.y };
          s.sel = null;
          stampsEvaluate(st);
          return true;
        }
        case "undo": {
          const h = s.hist.pop();
          if (!h) return false;
          s[h.which] = h.prev;
          s.sel = null;
          return true;
        }
        case "reset": {
          s.a = null; s.b = null; s.hist = []; s.sel = null;
          s.cur = { x: CENTER.x, y: CENTER.y };
          return true;
        }
        case "auto": {
          s.assisted = true;
          if (s.a && !s.b) { s.hist.push({ which: "b", prev: null }); s.b = { x: s.a.x, y: s.a.y }; }
          else if (s.b && !s.a) { s.hist.push({ which: "a", prev: null }); s.a = { x: s.b.x, y: s.b.y }; }
          else if (s.a && s.b) { s.hist.push({ which: "b", prev: s.b }); s.b = { x: s.a.x, y: s.a.y }; }
          else {
            s.hist.push({ which: "a", prev: null }, { which: "b", prev: null });
            s.a = { x: CENTER.x, y: CENTER.y };
            s.b = { x: CENTER.x, y: CENTER.y };
          }
          s.sel = null;
          stampsEvaluate(st);
          return true;
        }
      }
      return false;
    }
  };

  function canContinue(st) {
    const cur = current(st);
    if (cur.kind !== "interact") return false;
    switch (cur.name) {
      case "inspect": return Object.keys(st.inspected).some((k) => st.inspected[k]);
      case "camera": return !!(st.cams.his || st.cams.hers);
      case "playback": return !!(st.play && st.play.found);
      case "stamps": return !!(st.stamps && st.stamps.done);
    }
    return false;
  }

  /** Apply an interaction action. Returns true if anything changed. */
  function act(st, action) {
    const cur = current(st);
    if (cur.kind !== "interact") return false;
    if (action.type === "continue") {
      if (!canContinue(st)) return false;
      enter(st, sceneOf(st).then.next);
      return true;
    }
    const fn = REDUCERS[cur.name];
    const changed = fn ? fn(st, action) : false;
    settle(st);
    return changed;
  }

  /** The chapter (0 opening, 1-3 recordings, 4 end) of the current scene. */
  const chapterOf = (st) => (sceneOf(st) ? sceneOf(st).chapter : 0);

  root.LOGIC = {
    GRID_W: GRID_W, GRID_H: GRID_H, CENTER: CENTER, STEP: STEP, HALF: HALF,
    freshStory: freshStory,
    passes: passes,
    current: current,
    advance: advance,
    choose: choose,
    act: act,
    enter: enter,
    canContinue: canContinue,
    relation: relation,
    viewAt: viewAt,
    posesAt: posesAt,
    chapterOf: chapterOf
  };
})(typeof window !== "undefined" ? window : globalThis);
