#!/usr/bin/env node
/* =====================================================================
 * tests/run.js — story graph, saves and the coordinate adapter.
 *
 *   node tests/run.js
 *
 * No dependencies. Loads the game's own data and logic files into a
 * sandbox and checks them:
 *   - every scene, target, aside and line exists in both languages
 *   - every route through every decision reaches the ending, with no
 *     softlock and no early access to the coordinates
 *   - saving and reloading at any step changes nothing
 *   - old saves migrate the way README.md promises
 *   - the coordinate adapter feeds the owner's decoder the shape it
 *     expects, and the setup tool round-trips (leading zeros included)
 *   - the two stamp layers rebuild the emblem exactly
 *
 * The coordinates themselves are never printed: checks compare digits
 * with each other, and the codec tests use synthetic values only.
 * ===================================================================== */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

/* ------------------------------------------------------------------ */
let passed = 0, failed = 0;
const failures = [];
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; failures.push(msg); }
}
function section(name) { process.stdout.write("\n" + name + "\n"); }
function report(name, before) {
  const f = failures.length - before;
  process.stdout.write("  " + (f ? "✗ " : "✓ ") + name + (f ? "  (" + f + " failures)" : "") + "\n");
}
function check(name, fn) {
  const before = failures.length;
  try { fn(); } catch (e) { failed++; failures.push(name + ": threw " + (e && e.stack || e)); }
  report(name, before);
}

/* ------------------------------------------------------------------ */
function sandbox() {
  const ctx = { console: console, Date: Date, Math: Math, JSON: JSON };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  ["js/coords.js", "js/story.js", "js/logic.js", "js/progress.js", "js/emblem.js"].forEach((f) => {
    vm.runInContext(read(f), ctx, { filename: f });
  });
  return ctx;
}

const W = sandbox();
const { STORY, LOGIC, PROGRESS, GEO, EMBLEM } = W;
const clone = (o) => JSON.parse(JSON.stringify(o));

/* ==================================================================
 * 1. Data
 * ================================================================== */
section("Story data");

check("every scene has a room, lines and a next step", () => {
  Object.keys(STORY.scenes).forEach((id) => {
    const sc = STORY.scenes[id];
    ok(typeof sc.room === "string", id + ": room");
    ok(Array.isArray(sc.lines) && sc.lines.length > 0, id + ": lines");
    const t = sc.then || {};
    const kinds = ["goto", "choice", "interaction", "end"].filter((k) => t[k] != null);
    ok(kinds.length === 1, id + ": exactly one kind of next step");
    if (t.goto) ok(!!STORY.scenes[t.goto], id + ": goto " + t.goto);
    if (t.interaction) {
      ok(["inspect", "camera", "playback", "stamps"].indexOf(t.interaction) !== -1, id + ": interaction");
      ok(!!STORY.scenes[t.next], id + ": interaction next " + t.next);
    }
    if (t.choice) {
      ok(t.options.length >= 2, id + ": at least two options");
      t.options.forEach((o) => {
        ok(!!STORY.scenes[o.next], id + ": option " + o.id + " -> " + o.next);
        ok(o.label && o.label.de && o.label.en, id + ": option " + o.id + " label");
      });
    }
  });
});

function allLines() {
  const out = [];
  Object.keys(STORY.scenes).forEach((id) => STORY.scenes[id].lines.forEach((l, i) => out.push([id + "#" + i, l])));
  Object.keys(STORY.asides).forEach((k) => STORY.asides[k].forEach((l, i) => out.push([k + "#" + i, l])));
  return out;
}

check("every line names a cast member and has German and English", () => {
  allLines().forEach(([where, l]) => {
    ok(!!STORY.cast[l.who], where + ": unknown speaker " + l.who);
    ok(typeof l.text.de === "string" && l.text.de.trim().length > 0, where + ": German text");
    ok(typeof l.text.en === "string" && l.text.en.trim().length > 0, where + ": English text");
    ok(!/TODO|FIXME|\{\w+\}/.test(l.text.de + l.text.en), where + ": placeholder left in text");
    if (l.if) Object.keys(l.if).forEach((k) =>
      ok(["sig", "first", "note", "souvenir"].indexOf(k) !== -1, where + ": unknown condition " + k));
  });
});

check("robots keep their languages (no swapped German/English)", () => {
  /* A crude but useful tripwire: German lines usually contain one of
   * these words, English ones one of those. */
  const de = /\b(ich|und|nicht|der|die|das|ist|wir|du|mit|ein|eine|zu|hab|da)\b/i;
  const en = /\b(the|and|not|is|we|you|with|a|to|it|I|that|of)\b/;
  allLines().forEach(([where, l]) => {
    if (l.text.de.length < 12) return;
    ok(!en.test(l.text.de) || de.test(l.text.de), where + ": German side looks English");
    ok(!de.test(l.text.en) || en.test(l.text.en), where + ": English side looks German");
  });
});

check("every referenced aside exists", () => {
  STORY.inspect.forEach((o) => ok(!!STORY.asides[o.aside], "inspect " + o.id));
  ["cam.his", "cam.hers", "cam.both", "play.discover", "stamp.firstA", "stamp.firstB",
   "stamp.reversed", "stamp.overlap", "stamp.apart", "stamp.offset", "stamp.assist", "stamp.done"]
    .forEach((k) => ok(!!STORY.asides[k], "aside " + k));
});

check("interface text exists in both languages with the same keys", () => {
  const de = STORY.ui.de, en = STORY.ui.en;
  const keys = new Set(Object.keys(de).concat(Object.keys(en)));
  keys.forEach((k) => {
    ok(k in de && k in en, "ui." + k + " missing in one language");
    ok(typeof de[k] === typeof en[k], "ui." + k + " type differs");
    if (typeof de[k] === "string") ok(de[k].trim() && en[k].trim(), "ui." + k + " empty");
    if (typeof de[k] === "function") ok(String(de[k](1, 2)).length && String(en[k](1, 2)).length, "ui." + k + "()");
  });
  ok(de.cacheNameLines.length === 2 && en.cacheNameLines.length === 2, "title lines");
  ok(de.records.length === 3 && en.records.length === 3, "record titles");
});

check("moments and the secret are localised", () => {
  STORY.moments.forEach((m, i) => {
    ok(m.room.de && m.room.en && m.trace.de && m.trace.en, "moment " + i);
    ok(/\d/.test(m.room.de) && /\d/.test(m.room.en), "moment " + i + " carries its numbers as text");
  });
  ok(STORY.secret.length === 5, "five secret lines");
  STORY.secret.forEach((l, i) => ok(l.de && l.en, "secret " + i));
});

check("canvas text only uses letters the pixel font has", () => {
  const src = read("js/art.js");
  const keys = new Set();
  const re = /^\s+(?:"((?:\\.|[^"\\]){1,6})"|([A-Za-z0-9_]{1,6})): \[/gm;
  let m;
  while ((m = re.exec(src))) {
    const k = m[1] != null ? m[1] : m[2];
    keys.add(k === '\\"' ? '"' : k === "\\u2592" ? "▒" : k);
  }
  const extra = "ÄÖÜß»«„“—–… ";
  const canDraw = (str) => String(str).toUpperCase().split("").every((c) => keys.has(c) || extra.indexOf(c) !== -1);
  const drawn = [];
  STORY.secret.forEach((l) => drawn.push(l.de, l.en));
  ["de", "en"].forEach((lg) => {
    const u = STORY.ui[lg];
    drawn.push(u.chapterN, u.cacheName, u.facility, u.facilityTag, u.motto, u.sectorTab);
    u.records.forEach((r) => drawn.push(r));
    u.bootLines.forEach((b) => drawn.push(b));
  });
  drawn.forEach((s) => ok(canDraw(s), "pixel font cannot draw: " + s));
});

/* ==================================================================
 * 2. Graph
 * ================================================================== */
section("Story graph");

check("every scene is reachable and the ending is reachable", () => {
  const seen = new Set([STORY.entry]);
  const todo = [STORY.entry];
  while (todo.length) {
    const sc = STORY.scenes[todo.pop()];
    const t = sc.then;
    const next = [];
    if (t.goto) next.push(t.goto);
    if (t.next) next.push(t.next);
    if (t.options) t.options.forEach((o) => next.push(o.next));
    next.forEach((n) => { if (!seen.has(n)) { seen.add(n); todo.push(n); } });
  }
  Object.keys(STORY.scenes).forEach((id) => ok(seen.has(id), "unreachable scene " + id));
  ok(seen.has("end"), "end reachable");
});

/* A scripted player. Each strategy answers choices and works the
 * interactions in its own way; everything else is "next". */
function play(strategy, opts) {
  const o = opts || {};
  let save = PROGRESS.fresh("de");
  save.started = true;
  const log = { steps: 0, lines: 0, early: false, visited: new Set(), finalSeen: null };
  const stampPlan = strategy.stamps.slice();
  const camPlan = strategy.cams.slice();
  const playPlan = strategy.play.slice();
  let inspectedOnce = false;

  for (let guard = 0; guard < 2000; guard++) {
    log.steps++;
    if (o.reload) {
      /* save and load at every single step */
      const raw = JSON.stringify(save);
      save = PROGRESS.load(raw, null, "de").save;
    }
    const st = save.story;
    log.visited.add(st.scene);
    const cur = LOGIC.current(st);
    PROGRESS.sync(save);

    const digits = PROGRESS.finalDigits(save, GEO);
    if (digits && !(st.finished)) log.early = true;

    if (cur.kind === "line") {
      ok(!!cur.line && !!cur.line.text, "missing line at " + st.scene);
      log.lines++;
      LOGIC.advance(st);
      continue;
    }
    if (cur.kind === "choice") {
      const key = cur.choice.choice;
      ok(LOGIC.choose(st, strategy[key]), "choice " + key + " = " + strategy[key]);
      continue;
    }
    if (cur.kind === "interact") {
      const name = cur.name;
      if (name === "inspect") {
        if (!inspectedOnce) {
          strategy.inspect.forEach((id) => LOGIC.act(st, { type: "inspect", id: id }));
          inspectedOnce = true;
          continue;
        }
        ok(LOGIC.canContinue(st), "inspect: continue after one discovery");
        LOGIC.act(st, { type: "continue" });
        continue;
      }
      if (name === "camera") {
        if (camPlan.length) { LOGIC.act(st, { type: "camera", cam: camPlan.shift() }); continue; }
        LOGIC.act(st, { type: "continue" });
        continue;
      }
      if (name === "playback") {
        if (playPlan.length) { LOGIC.act(st, playPlan.shift()); continue; }
        if (!LOGIC.canContinue(st)) {
          /* the strategy ran out without finding it: nudge like a player */
          LOGIC.act(st, { type: "mode", mode: "room" });
          LOGIC.act(st, { type: "step", dir: 1 });
          continue;
        }
        LOGIC.act(st, { type: "continue" });
        continue;
      }
      if (name === "stamps") {
        if (stampPlan.length) { LOGIC.act(st, stampPlan.shift()); continue; }
        if (!LOGIC.canContinue(st)) { LOGIC.act(st, { type: "auto" }); continue; }
        LOGIC.act(st, { type: "continue" });
        continue;
      }
      ok(false, "unknown interaction " + name);
      break;
    }
    if (cur.kind === "end") {
      log.finalSeen = PROGRESS.finalDigits(save, GEO);
      break;
    }
  }
  log.save = save;
  return log;
}

const SIG = ["r3mi", "vtgm", "fold"];
const NOTE = ["shift", "chair", "picnic"];
const SOUV = ["impression", "paper", "sound"];
const INSPECT = [["bucket"], ["sign"], ["toolbox"], ["toolbox", "bucket", "sign"]];
const CAMS = [["his"], ["hers"], ["his", "hers"], ["hers", "his", "his"]];
const PLAY = [
  [{ type: "mode", mode: "room" }, { type: "step", dir: 1 }],
  [{ type: "step", dir: 1 }, { type: "step", dir: 1 }, { type: "mode", mode: "room" }],
  [{ type: "step", dir: 1 }, { type: "rewind" }, { type: "mode" }, { type: "step", dir: 1 }, { type: "step", dir: -1 }, { type: "step", dir: 1 }]
];
const STAMPS = [
  /* a then b, aligned directly */
  [{ type: "select", which: "a" }, { type: "place", at: { x: 4, y: 2 } }, { type: "select", which: "b" }, { type: "place", at: { x: 4, y: 2 } }],
  /* b first, then a one step off (snaps) */
  [{ type: "select", which: "b" }, { type: "place", at: { x: 2, y: 1 } }, { type: "select", which: "a" }, { type: "place", at: { x: 3, y: 2 } }],
  /* assisted only */
  [{ type: "auto" }],
  /* reversed, then undo, then keyboard moves */
  [{ type: "select", which: "a" }, { type: "place", at: { x: 8, y: 2 } }, { type: "select", which: "b" }, { type: "place", at: { x: 0, y: 2 } },
   { type: "undo" }, { type: "select", which: "b" }, { type: "move", dx: 1, dy: 0 }, { type: "move", dx: 6, dy: 0 }, { type: "place" }],
  /* overlap, then reset, then a + auto */
  [{ type: "select", which: "a" }, { type: "place", at: { x: 6, y: 2 } }, { type: "select", which: "b" }, { type: "place", at: { x: 3, y: 2 } },
   { type: "reset" }, { type: "select", which: "a" }, { type: "place", at: { x: 1, y: 4 } }, { type: "auto" }],
  /* apart and offset, then fix by hand */
  [{ type: "select", which: "a" }, { type: "place", at: { x: 1, y: 0 } }, { type: "select", which: "b" }, { type: "place", at: { x: 6, y: 4 } },
   { type: "select", which: "b" }, { type: "place", at: { x: 1, y: 3 } }, { type: "select", which: "b" }, { type: "place", at: { x: 2, y: 1 } }]
];

check("all decision combinations reach the ending without early reward access", () => {
  let runs = 0, minLines = Infinity, maxLines = 0;
  const visited = new Set();
  const expected = GEO.digits(["petra", "nando", "mysti"]);
  SIG.forEach((sig) => NOTE.forEach((note) => SOUV.forEach((souvenir) =>
    INSPECT.forEach((inspect) => CAMS.forEach((cams) => PLAY.forEach((pl) => STAMPS.forEach((stamps) => {
      const log = play({ sig: sig, note: note, souvenir: souvenir, inspect: inspect, cams: cams, play: pl, stamps: stamps });
      runs++;
      const st = log.save.story;
      const tag = [sig, note, souvenir, inspect.join("+"), cams.join("+"), runs].join("/");
      ok(log.finalSeen !== null, tag + ": no coordinates at the end");
      ok(log.finalSeen === expected, tag + ": wrong digits at the end");
      ok(!log.early, tag + ": coordinates before the ending");
      ok(st.records[1] && st.records[2] && st.records[3], tag + ": records not all filed");
      ok(st.choices.first === cams[0], tag + ": first camera kept");
      ok(log.steps < 1500, tag + ": suspiciously long (softlock?)");
      log.visited.forEach((v) => visited.add(v));
      minLines = Math.min(minLines, log.lines);
      maxLines = Math.max(maxLines, log.lines);
    })))))));
  Object.keys(STORY.scenes).forEach((id) => ok(visited.has(id), "never visited " + id));
  process.stdout.write("    " + runs + " routes, " + minLines + "–" + maxLines + " lines each\n");
});

check("the first camera decides who narrates the transition", () => {
  const base = { sig: "fold", note: "shift", souvenir: "sound", inspect: ["sign"], play: PLAY[0], stamps: STAMPS[2] };
  ["his", "hers"].forEach((first) => {
    const save = PROGRESS.fresh("de");
    const st = save.story;
    const speakers = [];
    let at = null;
    for (let g = 0; g < 600; g++) {
      const cur = LOGIC.current(st);
      if (st.scene === "m1.filed" && cur.kind === "line") speakers.push(cur.line.who);
      if (st.scene === "m2.intro") break;
      if (cur.kind === "line") LOGIC.advance(st);
      else if (cur.kind === "choice") LOGIC.choose(st, base[cur.choice.choice]);
      else if (cur.name === "inspect") { LOGIC.act(st, { type: "inspect", id: "sign" }); LOGIC.current(st); while (LOGIC.current(st).kind === "line") LOGIC.advance(st); LOGIC.act(st, { type: "continue" }); }
      else if (cur.name === "camera") { if (!at) { at = first; LOGIC.act(st, { type: "camera", cam: first }); } else LOGIC.act(st, { type: "continue" }); }
    }
    const robots = speakers.filter((w) => w === "r3mi" || w === "vtgm");
    ok(robots.length >= 2 && robots.slice(0, 2).every((w) => w === (first === "his" ? "r3mi" : "vtgm")),
       "narrator for " + first + ": " + robots.join(","));
  });
});

check("each major decision has substantially different follow-ups", () => {
  const texts = (id) => STORY.scenes[id].lines.map((l) => l.text.de).join("|");
  ["o.keepR", "o.keepV", "o.fold"].forEach((a, i, arr) => arr.slice(i + 1).forEach((b) => ok(texts(a) !== texts(b), a + " vs " + b)));
  ["m2.shift", "m2.chair", "m2.picnic"].forEach((a, i, arr) => arr.slice(i + 1).forEach((b) => ok(texts(a) !== texts(b), a + " vs " + b)));
  ["m3.s.imp", "m3.s.paper", "m3.s.sound"].forEach((a, i, arr) => arr.slice(i + 1).forEach((b) => ok(texts(a) !== texts(b), a + " vs " + b)));
  /* the opening choice and the annotation come back later */
  ["r3mi", "vtgm", "fold"].forEach((sig) => ok(STORY.scenes["m3.form"].lines.some((l) => l.if && l.if.sig === sig), "callback for sig " + sig));
  ["r3mi", "vtgm", "fold"].forEach((sig) => ok(STORY.scenes["m3.copies"].lines.some((l) => l.if && l.if.sig === sig), "copies variation for sig " + sig));
  NOTE.forEach((n) => ok(STORY.scenes["m3.form"].lines.some((l) => l.if && l.if.note === n), "callback for note " + n));
});

check("the stamp interaction never punishes and always offers a way through", () => {
  const save = PROGRESS.fresh("en");
  const st = save.story;
  LOGIC.enter(st, "m3.form");
  while (LOGIC.current(st).kind === "line") LOGIC.advance(st);
  ok(LOGIC.current(st).kind === "interact", "stamps open");
  const rels = [];
  const pairs = [[{ x: 8, y: 2 }, { x: 0, y: 2 }], [{ x: 6, y: 2 }, { x: 3, y: 2 }], [{ x: 0, y: 2 }, { x: 6, y: 2 }], [{ x: 4, y: 0 }, { x: 4, y: 4 }]];
  pairs.forEach(([a, b]) => rels.push(LOGIC.relation(a, b)));
  ok(rels.join() === "reversed,overlap,apart,offset", "relations: " + rels.join());
  ok(LOGIC.relation({ x: 3, y: 1 }, { x: 3, y: 1 }) === "aligned", "aligned");
  /* place a, b one step off: snaps */
  LOGIC.act(st, { type: "select", which: "a" });
  LOGIC.act(st, { type: "place", at: { x: 2, y: 2 } });
  while (LOGIC.current(st).kind === "line") LOGIC.advance(st);
  LOGIC.act(st, { type: "select", which: "b" });
  LOGIC.act(st, { type: "place", at: { x: 3, y: 3 } });
  ok(st.stamps.done, "one step off snaps into place");
});

check("the secret is optional and never changes the final", () => {
  const log = play({ sig: "r3mi", note: "picnic", souvenir: "paper", inspect: ["bucket"], cams: ["his"], play: PLAY[0], stamps: STAMPS[0] });
  const before = PROGRESS.finalDigits(log.save, GEO);
  ok(before !== null && !log.save.secretSeen, "ending reached without the secret");
  log.save.secretSeen = true;
  ok(PROGRESS.finalDigits(log.save, GEO) === before, "secret leaves the digits alone");
  const reloaded = PROGRESS.load(JSON.stringify(log.save), null, "de").save;
  ok(reloaded.story.finished && reloaded.secretSeen, "secret state and ending survive a reload");
  ok(PROGRESS.canReveal(reloaded), "reward still there after reload");
});

/* ==================================================================
 * 3. Saves
 * ================================================================== */
section("Saves");

check("save and reload at every step changes nothing", () => {
  const strat = { sig: "vtgm", note: "chair", souvenir: "impression", inspect: ["toolbox", "sign"], cams: ["hers", "his"], play: PLAY[2], stamps: STAMPS[3] };
  const a = play(strat);
  const b = play(strat, { reload: true });
  ok(b.finalSeen === a.finalSeen && b.finalSeen !== null, "same reward after reloading at every step");
  ok(a.lines === b.lines, "same number of lines (" + a.lines + " vs " + b.lines + ")");
  ok(JSON.stringify(a.save.story.choices) === JSON.stringify(b.save.story.choices), "same choices");
});

check("mid-interaction state survives a reload", () => {
  const save = PROGRESS.fresh("de");
  LOGIC.enter(save.story, "m3.form");
  while (LOGIC.current(save.story).kind === "line") LOGIC.advance(save.story);
  LOGIC.act(save.story, { type: "select", which: "b" });
  LOGIC.act(save.story, { type: "place", at: { x: 7, y: 1 } });
  LOGIC.advance(save.story);           /* half-way through the aside */
  const back = PROGRESS.load(JSON.stringify(save), null, "en").save;
  ok(back.story.scene === "m3.form" && back.story.stamps.b.x === 7 && back.story.stamps.b.y === 1, "stamp position kept");
  ok(back.lang === "de", "language from the save, not the device");
  const s2 = PROGRESS.fresh("de");
  LOGIC.enter(s2.story, "m2.intro");
  while (LOGIC.current(s2.story).kind === "line") LOGIC.advance(s2.story);
  LOGIC.act(s2.story, { type: "step", dir: 1 });
  const b2 = PROGRESS.load(JSON.stringify(s2), null, "de").save;
  ok(b2.story.play.moment === 1 && b2.story.play.mode === "trace", "playback position kept");
});

check("old v3 saves: settings carry over, earned final stays open, partial runs restart once", () => {
  const goldV3 = JSON.stringify({ lang: "en", sound: true, started: true, node: "hub",
    ranks: { petra: "gold", nando: "gold", mysti: "gold" }, dates: 7 });
  const r1 = PROGRESS.load(null, goldV3, "de");
  ok(r1.save.lang === "en" && r1.save.sound === true, "settings carried over");
  ok(r1.save.legacy && r1.save.legacy.finalAccess, "final access honoured");
  ok(r1.notice === "legacy", "legacy notice");
  ok(PROGRESS.finalDigits(r1.save, GEO) === GEO.digits(["petra", "nando", "mysti"]), "legacy digits via the adapter");
  ok(r1.save.story.scene === STORY.entry, "the new story still starts at the beginning");

  const partV3 = JSON.stringify({ lang: "de", sound: false, started: true, node: "na3", ranks: { petra: "gold", nando: "silver" }, dates: 3 });
  const r2 = PROGRESS.load(null, partV3, "en");
  ok(r2.notice === "fresh" && !r2.save.legacy, "partial run: fresh-start notice, no access");
  ok(PROGRESS.finalDigits(r2.save, GEO) === null, "partial run: no digits");
  ok(r2.save.lang === "de", "partial run: language carried over");
  PROGRESS.dismissNotice(r2.save);
  const r2b = PROGRESS.load(JSON.stringify(r2.save), partV3, "en");
  ok(r2b.notice === null, "the notice shows once");

  const r3 = PROGRESS.load(null, "{not json", "de");
  ok(r3.notice === null && r3.save.story.scene === STORY.entry, "broken v3: quiet fresh start");

  const untouched = PROGRESS.load(null, JSON.stringify({ started: false, node: "pro1" }), "en");
  ok(untouched.notice === null, "a v3 save that never started needs no notice");
});

check("broken or impossible v4 saves are backed up, not dropped silently", () => {
  const r = PROGRESS.load("{oops", null, "de");
  ok(r.notice === "corrupt" && r.backupCorrupt === "{oops", "corrupt v4: notice and backup");
  const odd = PROGRESS.fresh("en");
  odd.story.scene = "no.such.scene";
  odd.everFinished = true;
  const r2 = PROGRESS.load(JSON.stringify(odd), null, "de");
  ok(r2.save.everFinished && r2.save.story.scene === STORY.entry, "unknown scene: story restarts, unlocks kept");
  ok(r2.notice === "corrupt" && r2.backupCorrupt, "unknown scene: told once, backup kept");
});

check("replay keeps the reward, full reset does not re-import the old save", () => {
  const log = play({ sig: "fold", note: "shift", souvenir: "sound", inspect: ["sign"], cams: ["his"], play: PLAY[0], stamps: STAMPS[2] });
  const save = log.save;
  ok(save.archive.length === 1 && save.archive[0].souvenir === "sound", "souvenir log written once");
  PROGRESS.sync(save);
  ok(save.archive.length === 1, "souvenir log not duplicated");
  PROGRESS.replay(save);
  ok(!save.story.finished && save.everFinished && PROGRESS.canReveal(save), "replay keeps coordinates");
  ok(PROGRESS.finalDigits(save, GEO) === GEO.digits(["petra", "nando", "mysti"]), "replay digits");
  const wiped = PROGRESS.resetAll(save);
  ok(!PROGRESS.canReveal(wiped) && wiped.importedV3 && wiped.archive.length === 0, "full reset clears");
});

/* ==================================================================
 * 4. Coordinates
 * ================================================================== */
section("Coordinate adapter and owner setup");

check("records map onto the decoder's shard keys", () => {
  ok(JSON.stringify(PROGRESS.shardKeys({ 1: true, 2: false, 3: true })) === '["petra","mysti"]', "1 and 3");
  ok(JSON.stringify(PROGRESS.shardKeys({ 1: true, 2: true, 3: true })) === '["petra","nando","mysti"]', "all");
  ok(GEO.digits(PROGRESS.shardKeys({ 1: true, 2: true, 3: false })) === null, "decoder stays shut with two records");
  ok(GEO.ROUTES.join() === "petra,nando,mysti", "decoder keys unchanged");
});

check("the codec round-trips synthetic digits, leading zeros included", () => {
  ["0000000000", "0012345678", "0900000001", "5959959999", "0101010101"].forEach((d) => {
    const c = GEO.encode(d);
    ok(/^\d{10}$/.test(c), "cipher is ten digits for " + d);
    ok(GEO.decode(c) === d, "round trip " + d);
  });
});

check("tools/setup.html parses owner input with leading zeros and round-trips", () => {
  const html = read("tools/setup.html");
  const m = html.match(/function parseHalf[\s\S]*?\n}\n\nfunction parseCoords[\s\S]*?\n}\n/);
  ok(!!m, "parser found in setup.html");
  if (!m) return;
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(m[0] + "\nthis.parseCoords = parseCoords;", ctx);
  const cases = [
    ["N 48° 01.002 E 009° 00.045", "0100200045", 48, 9],
    ["S 05° 00.500 W 001° 09.009", "0050009009", 5, 1],
    ["N48 07.005 E011 05.090", "0700505090", 48, 11],
    ["N 51 3.1 E 7 0.25", "0310000250", 51, 7]
  ];
  cases.forEach(([input, digits, latDeg, lonDeg]) => {
    const p = ctx.parseCoords(input);
    ok(!p.error, "parsed " + input);
    ok(p.digits === digits, input + " -> " + p.digits + " (want " + digits + ")");
    ok(p.latDeg === latDeg && p.lonDeg === lonDeg, input + ": degrees");
    ok(GEO.decode(GEO.encode(p.digits)) === digits, input + ": masked round trip");
  });
  const f = GEO.format("0100200045");
  ok(/ 01\.002$/.test(f.lat) && / 00\.045$/.test(f.lon), "format keeps leading zeros");
});

/* ==================================================================
 * 5. Emblem
 * ================================================================== */
section("Emblem");

check("stamp A + stamp B + spark rebuild the emblem pixel for pixel", () => {
  const W0 = EMBLEM.W, grid = new Map();
  EMBLEM.pixels("a").forEach(([x, y, i]) => grid.set(y * W0 + x, i));
  EMBLEM.pixels("b").forEach(([x, y, i]) => {
    const k = y * W0 + x;
    if (grid.has(k)) ok(grid.get(k) === i, "seam pixel agrees at " + x + "," + y);
    grid.set(k, i);
  });
  EMBLEM.pixels("spark").forEach(([x, y, i]) => grid.set(y * W0 + x, i));
  const full = EMBLEM.pixels("all");
  ok(full.length === grid.size, "same pixel count (" + full.length + " vs " + grid.size + ")");
  full.forEach(([x, y, i]) => ok(grid.get(y * W0 + x) === i, "pixel " + x + "," + y));
  ok(EMBLEM.pixels("spark").length > 0, "there is a spark");
  ok(EMBLEM.pixels("a").every(([x]) => x <= EMBLEM.SEAM) && EMBLEM.pixels("b").every(([x]) => x >= EMBLEM.SEAM), "halves split at the seam");
  ok(EMBLEM.ROWS.simple.length === 47 && EMBLEM.ROWS.simple.every((r) => r.length === 47), "47 x 47");
  ok(EMBLEM.ROWS.badge.length === 15 && EMBLEM.ROWS.badge.every((r) => r.length === 15), "15 x 15 badge");
});

/* ================================================================== */
process.stdout.write("\n" + passed + " checks passed, " + failed + " failed\n");
if (failed) {
  process.stdout.write("\n" + failures.slice(0, 40).map((f) => "  - " + f).join("\n") + "\n");
  if (failures.length > 40) process.stdout.write("  … and " + (failures.length - 40) + " more\n");
  process.exit(1);
}
