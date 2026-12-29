/* =====================================================================
 * logic.js — where the story is, and what may happen next.
 *
 * Pure: no DOM, no drawing, no storage. It reads story.js and
 * puzzles.js and keeps one plain object, the position, which is exactly
 * what gets saved. Everything the page shows follows from it, so a
 * reload at any moment shows the same thing again.
 *
 * The story is a row of beats (STORY.beats). A beat is
 *   a scene that plays by itself,
 *   something in the room that has to be touched (the goal line says so),
 *   or a board, which can be left and come back to.
 * Between beats, and whenever a board is closed, the room is free:
 * everything in it can be looked at, as often as you like.
 *
 *   current(st)   what is on screen: line | choice | room | board
 *   advance(st)   next line
 *   choose(st)    answer a choice
 *   tap(st, id)   touch something in the room
 *   board*(st)    moves on an open board
 * ===================================================================== */
"use strict";

(function (root) {
  const S = () => root.STORY;
  const P = () => root.PUZZLES;

  const BOARD_IDS = ["kabel", "baum", "weg"];
  const RED_BASE = 1207;                 // presses of the red button before the examiner arrived

  function freshBoard() { return { round: 0, st: null, done: [false, false], help: [0, 0] }; }

  function freshStory() {
    return {
      beat: 0,
      play: null,          // { key, i } main scene · { obj, sk, list, n, i } something looked at · { opt: [...lines], i }
      pend: null,          // an unanswered choice: { key } or { obj }
      dist: 0,             // metres between the two right now
      act: { r3mi: "idle", vtgm: "idle" },
      choices: {},
      seen: {},            // "<object>.<stage key>" -> times looked at
      said: {},            // remarks made on boards, each only once
      records: { 1: false, 2: false, 3: false },
      boards: { kabel: freshBoard(), baum: freshBoard(), weg: freshBoard() },
      open: null,          // the board whose panel is open
      red: 0,              // the examiner's own presses of the red button
      rec: ["start"],      // what the LOG has noted, in order
      crt: "idle",
      neon: false, tea: false, page: false, photo: false,
      finished: false
    };
  }

  /* ------------------------------------------------------------------
   * Small helpers
   * ------------------------------------------------------------------ */
  const beatOf = (st) => S().beats[st.beat] || null;

  /** How far things have got, for what people say: 0-3 measurements done, 4 after the ending. */
  function stage(st) {
    if (st.finished) return 4;
    return (st.records[1] ? 1 : 0) + (st.records[2] ? 1 : 0) + (st.records[3] ? 1 : 0);
  }

  /** Which lighting of the room belongs to this moment (see room.js):
   *  it follows the distance, and at the very end the heart comes on. */
  function lightStage(st) {
    if (st.neon || st.finished) return 4;
    return 3 - Math.max(0, Math.min(3, st.dist | 0));
  }

  function passes(line, st) {
    if (!line.if) return true;
    return Object.keys(line.if).every((k) => {
      const want = line.if[k], have = st.choices[k];
      return Array.isArray(want) ? want.indexOf(have) >= 0 : want === have;
    });
  }

  function note(st, key) {
    if (key && S().record[key] && st.rec.indexOf(key) < 0) st.rec.push(key);
  }

  /** Stage key of an object's scenes that applies now: the latest that exists. */
  function stageKey(id, st) {
    const o = S().objects[id];
    if (!o) return null;
    for (let s = stage(st); s >= 0; s--) if (o["s" + s]) return "s" + s;
    return null;
  }

  function objectLines(id, sk, list, n) {
    const sc = S().objects[id] && S().objects[id][sk];
    if (!sc) return [];
    if (list === "first") return sc.first;
    const again = sc.again || [];
    /* `again` is either one short scene, or several that take turns */
    if (again.length && Array.isArray(again[0])) return again[n % again.length];
    return again;
  }

  /** The lines of whatever is playing. */
  function linesOf(st) {
    const p = st.play;
    if (!p) return [];
    if (p.key) return S().scenes[p.key].lines;
    if (p.opt) return p.opt;
    if (p.obj) return objectLines(p.obj, p.sk, p.list, p.n);
    return [];
  }

  /** What a line changes for good. Runs when the line comes on screen. */
  function applyLine(st, line) {
    if (line.dist != null) st.dist = line.dist;
    if (line.act) st.act = Object.assign({}, st.act, line.act);
    if (line.logged) note(st, line.logged);
    if (line.red) st.red = (st.red | 0) + 1;
    if (line.fx) {
      const fx = line.fx;
      if (fx.indexOf("crt:") === 0) st.crt = fx.slice(4);
      else if (fx === "neon") st.neon = true;
      else if (fx === "tea") st.tea = true;
      else if (fx === "page") st.page = true;
      else if (fx === "pageOff") st.page = false;
      else if (fx === "photo") st.photo = true;
      else if (fx === "photoOff") st.photo = false;
    }
  }

  /** Skip lines that belong to another route; apply the first one that stays. */
  function land(st) {
    for (let guard = 0; guard < 50; guard++) {
      const p = st.play;
      if (!p) return;
      const ls = linesOf(st);
      while (p.i < ls.length && !passes(ls[p.i], st)) p.i++;
      if (p.i < ls.length) { applyLine(st, ls[p.i]); return; }
      endOfScene(st);
    }
  }

  function startScene(st, key) {
    st.play = { key: key, i: 0 };
    land(st);
  }

  /** Whatever was playing has run out of lines. */
  function endOfScene(st) {
    const p = st.play;
    st.play = null;
    st.act = { r3mi: "idle", vtgm: "idle" };
    if (p.key) {
      const sc = S().scenes[p.key];
      if (sc.then && sc.then.choice) { st.pend = { key: p.key }; return; }
      if (sc.then && sc.then.next) { st.play = { key: sc.then.next, i: 0 }; return; }
      endOfBeat(st);
    }
    /* something looked at: back to the room */
  }

  function endOfBeat(st) {
    const b = beatOf(st);
    if (b) {
      if (b.record) st.records[b.record] = true;
      if (b.finish) { st.finished = true; st.neon = true; st.page = false; st.photo = false; note(st, "end"); }
    }
    st.beat++;
    const nb = beatOf(st);
    if (nb && nb.puzzle) openBoard(st, nb.puzzle);      /* the board comes up by itself the first time */
    begin(st);
  }

  /** Start whatever starts by itself. */
  function begin(st) {
    if (st.play || st.pend || st.open) return;
    const b = beatOf(st);
    if (b && b.scene && !b.tap && !b.puzzle) st.play = { key: b.scene, i: 0 };
  }

  function settle(st) {
    if (!st.play && !st.pend && !st.open) { begin(st); if (st.play) land(st); }
  }

  /* ------------------------------------------------------------------
   * What is on screen
   * ------------------------------------------------------------------ */
  function choiceOf(st) {
    if (!st.pend) return null;
    if (st.pend.key) return S().scenes[st.pend.key].then;
    if (st.pend.obj) return S().objects[st.pend.obj].choice;
    return null;
  }

  function lineKey(st) {
    const p = st.play;
    if (!p) return "";
    return (p.key ? "S:" + p.key : p.obj ? "O:" + p.obj + ":" + p.sk + ":" + p.list + ":" + p.n : "X") + ":" + p.i;
  }

  function targetOf(st) {
    const b = beatOf(st);
    if (!b) return null;
    return b.tap || b.at || null;
  }

  function goal(st) {
    const b = beatOf(st);
    if (!b) return S().goalAfter;
    return b.goal || null;
  }

  function chapter(st) {
    const b = beatOf(st);
    return b ? b.chapter : 5;
  }

  function current(st) {
    settle(st);
    if (st.play) {
      const line = linesOf(st)[st.play.i];
      if (line) return { kind: "line", line: line, key: lineKey(st) };
    }
    if (st.pend) return { kind: "choice", choice: choiceOf(st) };
    const b = beatOf(st);
    if (b && b.puzzle && st.open === b.puzzle) return { kind: "board", id: b.puzzle, round: st.boards[b.puzzle].round };
    return { kind: "room", goal: goal(st), target: targetOf(st), free: !b };
  }

  /* ------------------------------------------------------------------
   * Moving on
   * ------------------------------------------------------------------ */
  function advance(st) {
    if (!st.play) return false;
    st.play.i++;
    land(st);
    settle(st);
    return true;
  }

  function choose(st, optionId) {
    const ch = choiceOf(st);
    if (!ch) return false;
    const o = ch.options.find((x) => x.id === optionId);
    if (!o) return false;
    if (st.pend.key) {
      st.choices[ch.choice] = o.id;
      st.pend = null;
      startScene(st, o.next);
    } else {
      st.pend = null;
      st.play = { opt: o.scene, i: 0 };
      land(st);
    }
    settle(st);
    return true;
  }

  /** Everything that can be touched right now. */
  function hot(st) {
    if (st.play || st.pend || st.open) return [];
    const t = targetOf(st);
    return Object.keys(S().objects).map((id) => {
      const sk = stageKey(id, st);
      const isNew = !S().objects[id].choice && !!sk && !st.seen[id + "." + sk];
      return { id: id, target: id === t, fresh: isNew };
    });
  }

  function tap(st, id) {
    if (st.play || st.pend || st.open) return false;
    const b = beatOf(st);
    if (b && b.tap === id) {
      if (b.scene) startScene(st, b.scene); else endOfBeat(st);
      settle(st);
      return true;
    }
    if (b && b.puzzle && b.at === id) { openBoard(st, b.puzzle); return true; }
    const o = S().objects[id];
    if (!o) return false;
    if (o.choice) { st.pend = { obj: id }; return true; }
    const sk = stageKey(id, st);
    if (!sk) return false;
    const k = id + "." + sk;
    const n = st.seen[k] | 0;
    st.seen[k] = n + 1;
    st.play = { obj: id, sk: sk, list: n === 0 ? "first" : "again", n: Math.max(0, n - 1), i: 0 };
    if (!linesOf(st).length) st.play = { obj: id, sk: sk, list: "first", n: 0, i: 0 };
    land(st);
    return true;
  }

  /* ------------------------------------------------------------------
   * Boards
   * ------------------------------------------------------------------ */
  function boardState(st, id) {
    const b = st.boards[id];
    if (!b.st) b.st = P().get(id).fresh(b.round);
    return b.st;
  }

  function openBoard(st, id) {
    st.open = id;
    boardState(st, id);
  }

  function boardClose(st) {
    if (!st.open) return false;
    st.open = null;
    return true;
  }

  function once(st, key) {
    if (st.said[key]) return false;
    st.said[key] = true;
    return true;
  }

  /**
   * One move on the open board.
   * Returns { changed, solved, barks: [lines] }: barks are remarks for the panel,
   * each made only once.
   */
  function boardAct(st, action) {
    const id = st.open;
    if (!id) return { changed: false, barks: [] };
    const b = st.boards[id], pz = P().get(id), T = S().boards[id];
    if (b.done[b.round]) return { changed: false, barks: [] };
    const bs = boardState(st, id);
    const before = pz.view(bs);
    const changed = pz.act(bs, action);
    if (!changed) return { changed: false, barks: [] };
    const v = pz.view(bs);
    const barks = [];
    const say = (key, lines) => { if (lines && once(st, id + "." + b.round + "." + key)) lines.forEach((l) => barks.push(l)); };
    const real = b.round === 1;

    if (id === "kabel") {
      if (real && action.t === "reset") say("reset", T.barks.reset);
      if (real && v.moves === 1 && before.moves === 0) say("first", T.barks.first);
      if (real && v.count <= 5 && v.count > 0 && before.count > 5) say("half", T.barks.half);
      const h = bs.hist;
      if (h.length >= 2) {
        const a = h[h.length - 1], c = h[h.length - 2];
        if ((a[0] === c[0] && a[1] === c[1]) || (a[0] === c[1] && a[1] === c[0])) say("back", T.barks.back);
      }
    } else if (id === "baum") {
      if (real && action.t === "reset") say("reset", T.barks.reset);
      const order = v.sent ? v.runs.slice().sort((x, y) => (y.subject === v.sent) - (x.subject === v.sent)) : v.runs;
      for (const r of order) {
        if (r.ok) continue;
        const k = r.subject + ">" + r.leaf;
        if (T.wrong[k] && once(st, "baum.wrong." + k)) {
          T.wrong[k].forEach((l) => barks.push(l));
          if (k === "sie>pflanze") note(st, "plant.you");
          if (k === "sie>tasse") note(st, "mug.you");
          break;
        }
      }
    } else if (id === "weg") {
      if (real && action.t === "reset") say("reset", T.barks.reset);
      if (real && action.t === "go" && T.barks[v.at]) say(v.at, T.barks[v.at]);
      if (v.stuck) { say("stuck", T.barks.stuck); note(st, "stuck"); }
    }

    if (v.solved) {
      b.done[b.round] = true;
      (T.rounds[b.round].solved || []).forEach((l) => barks.push(l));
      if (real) note(st, "done." + id);
    }
    return { changed: true, solved: v.solved, barks: barks };
  }

  /** Remarks due the moment a round is first shown, before any move. */
  function boardGreet(st) {
    const id = st.open;
    if (!id) return [];
    const b = st.boards[id], T = S().boards[id];
    const out = [];
    if (id === "baum" && b.round === 0 && once(st, "baum.0.first")) {
      /* on the practice chart each of the two is the other one to begin with, and says so */
      ["r3mi>vtgm", "vtgm>r3mi"].forEach((k) => { if (once(st, "baum.wrong." + k)) T.wrong[k].forEach((l) => out.push(l)); });
    }
    if (id === "baum" && b.round === 1 && once(st, "baum.1.first")) {
      T.barks.first.forEach((l) => out.push(l));
      const k = "sie>pflanze";
      if (once(st, "baum.wrong." + k)) { T.wrong[k].forEach((l) => out.push(l)); note(st, "plant.you"); }
    }
    return out;
  }

  /** Ask for the next of the three hints. Returns { level, bark }. */
  function boardHelp(st) {
    const id = st.open;
    if (!id) return { level: 0, bark: null };
    const b = st.boards[id];
    if (b.help[b.round] >= 3) return { level: 3, bark: null };
    b.help[b.round]++;
    note(st, "help." + id);
    const lvl = b.help[b.round];
    const bark = once(st, "help." + lvl) ? S().helpBarks[lvl - 1] : null;
    return { level: lvl, bark: bark };
  }

  /** After a solved round: on to the real one, or out of the board and on with the story. */
  function boardNext(st) {
    const id = st.open;
    if (!id) return false;
    const b = st.boards[id];
    if (!b.done[b.round]) return false;
    if (b.round === 0) {
      b.round = 1;
      b.st = P().get(id).fresh(1);
      return true;
    }
    st.open = null;
    b.st = null;                     /* solved and left: the room shows it from now on */
    endOfBeat(st);
    settle(st);
    return true;
  }

  /** Everything the panel needs to draw the open board. */
  function board(st) {
    const id = st.open;
    if (!id) return null;
    const b = st.boards[id], pz = P().get(id);
    const bs = boardState(st, id);
    return { id: id, round: b.round, state: bs, view: pz.view(bs), done: b.done[b.round], help: b.help[b.round], text: S().boards[id] };
  }

  /* ------------------------------------------------------------------
   * Loading: never trust a saved board, play it again.
   * ------------------------------------------------------------------ */
  function repair(st) {
    const isObj = (o) => !!o && typeof o === "object" && !Array.isArray(o);
    if (!isObj(st)) return freshStory();
    const out = Object.assign(freshStory(), st);
    ["choices", "seen", "said"].forEach((k) => { if (!isObj(out[k])) out[k] = {}; });
    if (!isObj(out.act)) out.act = { r3mi: "idle", vtgm: "idle" };
    if (!Array.isArray(out.rec)) out.rec = ["start"];
    out.rec = out.rec.filter((k) => typeof k === "string" && S().record[k]);
    out.beat = Math.max(0, Math.min(S().beats.length, out.beat | 0));
    out.dist = [0, 1, 2, 3].indexOf(out.dist) >= 0 ? out.dist : 0;
    out.red = Math.max(0, out.red | 0);
    if (!S().crt[out.crt]) out.crt = "idle";

    /* boards: replay the moves with the rules; anything impossible starts over */
    const beats = S().beats;
    const boards = {};
    BOARD_IDS.forEach((id) => {
      const src = isObj(st.boards) && isObj(st.boards[id]) ? st.boards[id] : {};
      const b = freshBoard();
      const pz = P().get(id);
      const at = beats.findIndex((x) => x.puzzle === id);
      const clamp = (n) => Math.max(0, Math.min(3, n | 0));
      if (out.beat >= at && Array.isArray(src.help)) b.help = [clamp(src.help[0]), clamp(src.help[1])];
      if (out.beat > at) {                         /* the story is past this board: it is solved */
        b.round = 1; b.done = [true, true];
      } else if (out.beat === at) {
        b.round = src.round === 1 ? 1 : 0;
        let live = null;
        if (isObj(src.st) && src.st.r === b.round) {
          try {
            live = pz.replay(b.round, pz.moves(src.st));
            if (live && pz.restore) pz.restore(live, src.st);
          } catch (_) { live = null; }
        }
        b.st = live;
        b.done = [b.round === 1, false];
        if (live && pz.solved(live)) b.done[b.round] = true;
      }
      boards[id] = b;
    });
    out.boards = boards;

    /* records, the ending and the light follow from how far the story is */
    const past = (n) => out.beat > beats.findIndex((x) => x.record === n);
    out.records = { 1: past(1), 2: past(2), 3: past(3) };
    out.finished = out.beat >= beats.length;
    if (out.finished) { out.neon = true; out.dist = 0; out.page = false; out.photo = false; }

    /* what is being said must exist */
    const b = beats[out.beat];
    if (out.open && !(b && b.puzzle === out.open)) out.open = null;
    if (out.pend) {
      const sc = out.pend.key && S().scenes[out.pend.key];
      const ok = (sc && sc.then && sc.then.choice) || (out.pend.obj && S().objects[out.pend.obj] && S().objects[out.pend.obj].choice);
      if (!ok) out.pend = null;
    }
    if (out.play) {
      const p = out.play;
      let ok = false;
      if (p.key) ok = !!S().scenes[p.key];
      else if (p.obj) ok = !!(S().objects[p.obj] && S().objects[p.obj][p.sk]);
      else if (Array.isArray(p.opt)) ok = p.opt.every((l) => l && l.text && l.who);
      if (!ok || typeof p.i !== "number" || p.i < 0 || p.i >= linesOf(out).length) out.play = null;
    }
    if (out.play && out.pend) out.pend = null;
    if (out.play || out.pend) out.open = null;
    settle(out);
    return out;
  }

  /**
   * Which remark fits what the player has written on line 2 of the logbook:
   * their own name (plain), or something that is not theirs to write. Null
   * for an empty line.
   */
  function line2Kind(name) {
    const k = String(name || "").toUpperCase().replace(/[^A-Z0-9ÄÖÜ]/g, "");
    if (!k) return null;
    if (k === "R3MI") return "r3mi";
    if (k === "VTGM") return "vtgm";
    if (/^(DAS|THE)?LOG(7C)?$/.test(k)) return "log";
    if (/^(DIE|THE)?(TOPF|ZIMMER)?PFLANZE$/.test(k) || /^(THE)?(POTTED)?PLANT$/.test(k)) return "plant";
    if (/^(DIE|THE)?(PRÜF|PRUEF|TEST)PERSON$/.test(k) || /^(THE)?(EXAMINER|TESTSUBJECT)$/.test(k)) return "role";
    return "plain";
  }

  /** Have the LOG note something that did not happen inside the story (once). */
  function record(st, key) { note(st, key); }

  /** The red button's counter as the LOG reads it out: all presses, and the examiner's own.
   *  Unit R-3MI had pressed it 1,206 times before the examiner arrived. */
  function redCount(st) {
    const mine = (st.red | 0) + (st.choices.knopf === "rot" ? 1 : 0);
    return { n: RED_BASE - 1 + mine, m: mine };
  }

  root.LOGIC = {
    BOARD_IDS: BOARD_IDS, RED_BASE: RED_BASE,
    freshStory: freshStory, current: current, advance: advance, choose: choose, tap: tap, hot: hot,
    stage: stage, lightStage: lightStage, goal: goal, chapter: chapter, targetOf: targetOf, passes: passes,
    board: board, boardAct: boardAct, boardGreet: boardGreet, boardHelp: boardHelp, boardNext: boardNext, boardClose: boardClose,
    repair: repair, redCount: redCount, stageKey: stageKey, lineKey: lineKey,
    line2Kind: line2Kind, record: record
  };
})(typeof window !== "undefined" ? window : globalThis);
