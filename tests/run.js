#!/usr/bin/env node
/* =====================================================================
 * tests/run.js — text, story, boards, saves and the coordinate adapter.
 *
 *   node tests/run.js
 *
 * No dependencies. Loads the game's own files into a sandbox and checks:
 *   - the text rules (both languages, line length, who speaks how)
 *   - every route through every decision reaches the ending, with no
 *     softlock and no early access to the coordinates
 *   - saving and reloading at any step, also in the middle of a board,
 *     changes nothing
 *   - the three boards, counted through with rules written here a
 *     second time: one right layout each, never a dead position that
 *     help cannot get out of
 *   - every number the script quotes from a board
 *   - old saves migrate the way README.md promises
 *   - the coordinate adapter feeds the owner's decoder the shape it
 *     expects, and the setup tool round-trips (leading zeros included)
 *   - the room, the boards and the pictures build without a browser
 *   - the page and the service worker name the same files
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
function check(name, fn) {
  const before = failures.length;
  try { fn(); } catch (e) { failed++; failures.push(name + ": threw " + (e && e.stack || e)); }
  const f = failures.length - before;
  process.stdout.write("  " + (f ? "✗ " : "✓ ") + name + (f ? "  (" + f + " failures)" : "") + "\n");
}

/* ------------------------------------------------------------------ */
function sandbox() {
  const ctx = { console: console, Date: Date, Math: Math, JSON: JSON };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  ["js/coords.js", "js/emblem.js", "js/iso.js", "js/actors.js", "js/room.js", "js/story.js", "js/puzzles.js", "js/logic.js",
   "js/progress.js", "js/boards.js"].forEach((f) => { vm.runInContext(read(f), ctx, { filename: f }); });
  return ctx;
}

const W = sandbox();
const { STORY, LOGIC, PROGRESS, PUZZLES, GEO, EMBLEM, KA, ROOM, ACTORS, BOARDS } = W;
const clone = (o) => JSON.parse(JSON.stringify(o));
const LANGS = ["de", "en"];

/* ==================================================================
 * Collecting every line there is
 * ================================================================== */
function allLines() {
  const out = [];
  const add = (l, where, kind) => out.push({ l: l, where: where, kind: kind });
  Object.keys(STORY.scenes).forEach((k) => STORY.scenes[k].lines.forEach((l, i) => add(l, "scene " + k + "#" + i, "scene")));
  Object.keys(STORY.objects).forEach((id) => {
    const o = STORY.objects[id];
    Object.keys(o).forEach((sk) => {
      if (sk === "choice") { o.choice.options.forEach((op) => op.scene.forEach((l, i) => add(l, id + ".choice." + op.id + "#" + i, "object"))); return; }
      (o[sk].first || []).forEach((l, i) => add(l, id + "." + sk + ".first#" + i, "object"));
      const ag = o[sk].again || [];
      (Array.isArray(ag[0]) ? [].concat.apply([], ag) : ag).forEach((l, i) => add(l, id + "." + sk + ".again#" + i, "object"));
    });
  });
  Object.keys(STORY.boards).forEach((id) => {
    const B = STORY.boards[id];
    B.rounds.forEach((r, n) => (r.solved || []).forEach((l, i) => add(l, id + ".round" + n + ".solved#" + i, "board")));
    Object.keys(B.barks || {}).forEach((k) => B.barks[k].forEach((l, i) => add(l, id + ".barks." + k + "#" + i, "board")));
    Object.keys(B.wrong || {}).forEach((k) => B.wrong[k].forEach((l, i) => add(l, id + ".wrong." + k + "#" + i, "board")));
  });
  STORY.helpBarks.forEach((l, i) => add(l, "helpBarks#" + i, "board"));
  Object.keys(STORY.line2).forEach((k) => STORY.line2[k].forEach((l, i) => add(l, "line2." + k + "#" + i, "line2")));
  return out;
}
const LINES = allLines();

/* ==================================================================
 * 1. Text
 * ================================================================== */
section("Text");

check("every line exists in both languages and stays readable", () => {
  ok(LINES.length > 250, "there is a script (" + LINES.length + " lines)");
  LINES.forEach(({ l, where }) => {
    ok(!!STORY.cast[l.who], where + ": speaker " + l.who + " exists");
    LANGS.forEach((L) => {
      const t = l.text && l.text[L];
      ok(typeof t === "string" && t.trim().length > 0, where + ": text in " + L);
      if (typeof t !== "string") return;
      ok(t.length <= 190, where + " (" + L + "): " + t.length + " characters, 190 at most");
      ok(t === t.trim() && !/ {2}/.test(t), where + " (" + L + "): no stray spaces");
      ok(!/\bRemi\b/i.test(t), where + " (" + L + "): nobody is called by a real name");
    });
  });
});

check("the LOG speaks in capitals, never says “ich”, and says “Sie”", () => {
  const log = LINES.filter((x) => x.l.who === "log");
  ok(log.length > 100, "the LOG has a lot to say (" + log.length + ")");
  log.forEach(({ l, where }) => {
    LANGS.forEach((L) => {
      const t = l.text[L].replace(/\{(?:[nm]|name)\}/g, "");
      /* quoted speech and the two JA/NEIN words may keep their own case */
      const own = t.replace(/[»“][^«”]*[«”]/g, "");
      ok(own === own.toUpperCase(), where + " (" + L + "): capitals");
    });
    ok(!/\b(ICH|MIR|MICH|MEIN|MEINE|MEINEN|MEINER)\b/.test(l.text.de.replace(/[»“][^«”]*[«”]/g, "")), where + ": the LOG is not an I (de)");
    ok(!/\b(I|ME|MY|MINE)\b/.test(l.text.en.replace(/[»“][^«”]*[«”]/g, "")), where + ": the LOG is not an I (en)");
    ok(!/\b(DU|DICH|DIR|DEIN|DEINE)\b/.test(l.text.de.replace(/[»“][^«”]*[«”]/g, "")), where + ": the LOG says Sie");
  });
});

check("the two units keep their own language and their own way of talking", () => {
  ok(STORY.cast.r3mi.speaks === "de" && STORY.cast.vtgm.speaks === "en", "R-3MI speaks German, V-TGM English");
  LINES.filter((x) => x.l.who === "r3mi").forEach(({ l, where }) => {
    /* R-3MI calls V-TGM by designation: no pronoun right after a mention would be undetectable,
       so check the two things that can be checked: never "du" for the examiner's LOG, never a lowercase designation */
    ok(!/v-tgm|r-3mi/.test(l.text.de), where + ": designations are written in capitals");
  });
  LINES.forEach(({ l, where }) => {
    LANGS.forEach((L) => {
      ok(!/\bR3MI\b|\bVTGM\b|R-3Mi|V-Tgm/.test(l.text[L]), where + " (" + L + "): designations spelled R-3MI and V-TGM");
    });
  });
  /* notes (stage directions) never give V-TGM a pronoun: a note about V-TGM names V-TGM */
  LINES.filter((x) => x.l.who === "note").forEach(({ l, where }) => {
    ok(!/\b(er|sie|ihm|ihn|ihr)\b springt|V-TGM[^.]*\. (Er|Sie) /.test(l.text.de), where + ": no pronoun for V-TGM in a note");
  });
});

check("moods, clips, effects, sounds and record keys all exist", () => {
  const R = ACTORS.r3mi(), V = ACTORS.vtgm();
  const FX = ["tea", "page", "pageOff", "photo", "photoOff", "neon", "spark", "beacon", "beaconOff"];
  const CUES = ["boot", "ok", "nope", "relay", "slide", "paper", "unlock", "stamp", "whoosh", "spark", "card", "final"];
  const audio = read("js/audio.js"), game = read("js/game.js");
  const cueMap = game.match(/const CUES = \{([\s\S]*?)\};/);
  ok(!!cueMap, "game.js has a cue table");
  LINES.forEach(({ l, where }) => {
    if (l.who === "r3mi") ok(!!R.portraits[l.mood], where + ": R-3MI has the face " + l.mood);
    if (l.who === "vtgm") ok(!!V.portraits[l.mood], where + ": V-TGM has the face " + l.mood);
    if (l.act) Object.keys(l.act).forEach((who) => {
      const S = who === "r3mi" ? R : V, face = who === "r3mi" ? "sw" : "se";
      ok(l.act[who] === "idle" || !!S.anims[l.act[who] + "_" + face], where + ": " + who + " can " + l.act[who]);
    });
    if (l.fx) ok(l.fx.indexOf("crt:") === 0 ? !!STORY.crt[l.fx.slice(4)] : FX.indexOf(l.fx) >= 0, where + ": effect " + l.fx);
    if (l.cue) {
      ok(CUES.indexOf(l.cue) >= 0, where + ": sound " + l.cue);
      const m = cueMap && cueMap[1].match(new RegExp("\\b" + l.cue + ": \"(\\w+)\""));
      ok(!!m && new RegExp("S\\." + m[1] + " = ").test(audio), where + ": sound " + l.cue + " is made in audio.js");
    }
    if (l.dist != null) ok([0, 1, 2, 3].indexOf(l.dist) >= 0, where + ": distance " + l.dist);
    if (l.logged) ok(!!STORY.record[l.logged], where + ": record line " + l.logged);
    if (l.if) Object.keys(l.if).forEach((k) => {
      const sc = Object.keys(STORY.scenes).map((s) => STORY.scenes[s].then).find((t) => t && t.choice === k);
      ok(!!sc, where + ": condition on a choice that exists (" + k + ")");
      [].concat(l.if[k]).forEach((v) => ok(!!sc && sc.options.some((o) => o.id === v), where + ": condition value " + v));
    });
  });
  /* every record line can be reached */
  const logic = read("js/logic.js");
  Object.keys(STORY.record).forEach((k) => {
    const fromLine = LINES.some((x) => x.l.logged === k);
    const head = k.split(".")[0];
    const fromLogic = logic.indexOf('"' + k + '"') >= 0 || logic.indexOf('"' + head + '." + ') >= 0 || game.indexOf('LOGIC.record(st(), "' + k + '")') >= 0;
    ok(fromLine || fromLogic, "record line " + k + " is written somewhere");
    LANGS.forEach((L) => ok(STORY.record[k][L] === STORY.record[k][L].toUpperCase(), "record " + k + " (" + L + ") is in capitals"));
  });
});

check("scenes are conversations, not fragments", () => {
  Object.keys(STORY.scenes).forEach((k) => {
    const sc = STORY.scenes[k];
    if (sc.lines.length === 0) { ok(!!(sc.then && sc.then.choice), "scene " + k + " without lines asks something"); return; }
    ok(sc.lines.length >= 3, "scene " + k + " has at least three lines (" + sc.lines.length + ")");
  });
  Object.keys(STORY.objects).forEach((id) => {
    const o = STORY.objects[id];
    if (o.choice) {
      o.choice.options.forEach((op) => { ok(op.scene.length >= 1, id + ": option " + op.id + " says something"); LANGS.forEach((L) => ok(!!op.label[L], id + " option label " + L)); });
      return;
    }
    Object.keys(o).forEach((sk) => {
      ok(/^s[0-4]$/.test(sk), id + ": stage key " + sk);
      ok((o[sk].first || []).length >= 3, id + "." + sk + ": the first look is at least three lines");
      ok((o[sk].again || []).length >= 1, id + "." + sk + ": looking again says something");
    });
    ok(!!o.s0 || id === "panel", id + ": there is something to say from the start");
  });
});

check("interface strings match in both languages", () => {
  const a = STORY.ui.de, b = STORY.ui.en;
  Object.keys(a).forEach((k) => {
    ok(k in b, "ui." + k + " exists in English");
    ok(typeof a[k] === typeof b[k], "ui." + k + " has the same shape");
    if (typeof a[k] === "function") LANGS.forEach((L) => ok(typeof STORY.ui[L][k](2, "X") === "string", "ui." + k + " (" + L + ") gives text"));
    if (Array.isArray(a[k])) ok(a[k].length === b[k].length, "ui." + k + " has the same length");
  });
  Object.keys(b).forEach((k) => ok(k in a, "ui." + k + " exists in German"));
  ok(a.motto === "TESTEN. MESSEN. VERLIEBEN." && b.motto === a.motto, "the motto is the motto");
  ok(a.sectorTab === "7C" && b.sectorTab === "7C", "Sektor 7C");
  LANGS.forEach((L) => {
    const ids = ROOM.HOT.map((h) => h.id).concat(["r3mi", "vtgm"]);
    ids.forEach((id) => ok(!!STORY.ui[L].names[id], "name for " + id + " (" + L + ")"));
    ok(STORY.ui[L].chapter.length === 6, "six chapter names (" + L + ")");
  });
  /* what can be touched and what there is to say about it are the same list */
  const hot = ROOM.HOT.map((h) => h.id).concat(["r3mi", "vtgm"]).sort().join();
  ok(Object.keys(STORY.objects).sort().join() === hot, "every thing in the room has lines, and every set of lines has a thing");
});

check("the main path is well-formed", () => {
  const beats = STORY.beats;
  ok(beats.length > 10, "there are beats");
  const rec = beats.filter((b) => b.record).map((b) => b.record);
  ok(rec.join() === "1,2,3", "measurements 1, 2, 3 are filed once each, in order");
  ok(beats.filter((b) => b.finish).length === 1 && beats[beats.length - 1].finish, "exactly one ending, and it is last");
  beats.forEach((b) => {
    if (b.scene) ok(!!STORY.scenes[b.scene], "beat " + b.id + ": scene exists");
    if (b.tap) ok(!!STORY.objects[b.tap], "beat " + b.id + ": the thing to touch exists");
    if (b.puzzle) { ok(PUZZLES.ids.indexOf(b.puzzle) >= 0, "beat " + b.id + ": board exists"); ok(!!STORY.objects[b.at], "beat " + b.id + ": the board hangs somewhere"); }
    if (b.tap || b.puzzle) LANGS.forEach((L) => ok(!!(b.goal && b.goal[L]), "beat " + b.id + ": says what to do next (" + L + ")"));
    ok(b.chapter >= 0 && b.chapter <= 4, "beat " + b.id + ": chapter");
  });
  Object.keys(STORY.scenes).forEach((k) => {
    const t = STORY.scenes[k].then;
    if (!t) return;
    if (t.next) ok(!!STORY.scenes[t.next], "scene " + k + " leads to a scene that exists");
    if (t.choice) t.options.forEach((o) => { ok(!!STORY.scenes[o.next], "scene " + k + " option " + o.id + " leads somewhere"); LANGS.forEach((L) => ok(!!o.label[L] && !!t.prompt[L], k + " option text " + L)); });
  });
  /* every scene is used */
  const used = {};
  beats.forEach((b) => { if (b.scene) used[b.scene] = 1; });
  let grew = true;
  while (grew) {
    grew = false;
    Object.keys(used).forEach((k) => {
      const t = STORY.scenes[k].then;
      const nexts = !t ? [] : t.next ? [t.next] : (t.options || []).map((o) => o.next);
      nexts.forEach((n) => { if (!used[n]) { used[n] = 1; grew = true; } });
    });
  }
  Object.keys(STORY.scenes).forEach((k) => ok(!!used[k], "scene " + k + " can be reached"));
});

check("nobody in the story knows what a geocache is (it is set before KA-III)", () => {
  /* In KA-III the "Dose" is H1-HATZZ's idea and new to everyone else. So here R-3MI and V-TGM
     find a survey point, and the logbook lying there is regulations. The interface and the
     listing may say cache; what is said in the story may not. */
  const WORDS = /\bDOSEN?\b|CACHE|\bFTF\b|ERSTFUND|FIRST TO FIND|FIRST FIND|PETLING|\bNANOS?\b|\bTINS?\b|MUGGEL|MUGGLE|TAUSCHGEGENST|TRAVEL ?BUG|GEOCOIN/i;
  const ORDINARY = /DOSE KAFFEE|TIN OF COFFEE/gi;              // a tin of coffee is a tin of coffee
  const said = [];
  const walk = (v, where, key) => {
    if (typeof v === "string") { if (key === "de" || key === "en") said.push([v, where]); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, where + "[" + i + "]", key)); return; }
    if (v && typeof v === "object") Object.keys(v).forEach((k) => walk(v[k], where + "." + k, k));
  };
  ["beats", "goalAfter", "scenes", "objects", "boards", "helpBarks", "record", "line2"].forEach((k) => walk(STORY[k], k, k));
  Object.keys(STORY.crt).forEach((k) => STORY.crt[k].forEach((r) => said.push([r, "crt." + k])));
  LANGS.forEach((L) => ["subtitle", "cardPage", "cardPageAlt", "rewardLead", "legacyLead", "roomFree", "line2Hint", "bootLines", "kicker"].forEach((k) =>
    [].concat(STORY.ui[L][k]).forEach((t) => said.push([String(t), "ui." + L + "." + k]))));
  /* what the boards say about a position */
  PUZZLES.ids.forEach((id) => LANGS.forEach((L) => {
    const P = PUZZLES.get(id);
    [0, 1].forEach((r) => (STORY.boards[id].status(L, P.view(P.fresh(r)), STORY.boards[id]) || []).forEach((x) => said.push([x.text, id + ".status"])));
  }));
  ok(said.length > 900, "everything that is said was looked at (" + said.length + " texts)");
  said.forEach(([t, where]) => ok(!WORDS.test(t.replace(ORDINARY, "")), where + ": “" + t.slice(0, 70) + "” is cacher talk"));
  ok(said.some(([t]) => /MESSPUNKT 7C-0001/.test(t)) && said.some(([t]) => /SURVEY POINT 7C-0001/.test(t)), "what the two found is survey point 7C-0001");
  ok(!/"FTF"/.test(read("js/boards.js")), "the logbook page does not say FTF either");
  /* and nobody from the later games is around yet, not even by accident (H1 is somebody's name there) */
  said.forEach(([t, where]) => ok(!/\bH1\b|HATZZ|GUN1|Z0TTL|N3-CR0W|L-UX\b/i.test(t), where + ": “" + t.slice(0, 60) + "” names somebody from KA-III"));
});

check("line 2 of the logbook: what the examiner may write there", () => {
  const clean = BOARDS.cleanName;
  ok(clean("  wald  läufer 77 ") === "WALD LÄUFER 77", "capitals, single spaces, umlauts stay");
  ok(clean("José Ñandú") === "JOSE NANDU" && clean("Straße") === "STRASSE", "accents come off, ß becomes SS");
  ok(clean("☃ 你好 🙂") === "" && clean("") === "" && clean(null) === "" && clean(undefined) === "", "what cannot be written is left out; nothing stays nothing");
  ok(clean("a".repeat(50)).length === BOARDS.NAME_MAX && BOARDS.NAME_MAX === 20, "twenty characters at most");
  ok(clean("1234567890123456789 x") === "1234567890123456789", "a cut never ends in a space");
  ok(clean(clean("Müller-Lüdenscheidt & Söhne")) === clean("Müller-Lüdenscheidt & Söhne"), "cleaning twice changes nothing");
  ok(clean("<b>R-3MI</b>") === "<B>R-3MI</B>", "markup is just characters");
  ok(clean("M".repeat(20)).length < 20 && clean("M".repeat(20)).length >= 12 && clean("I".repeat(20)).length === 20, "wide letters: only as many as fit on the line");
  /* every remark exists for every kind the classifier knows, and is a conversation */
  const kinds = { "": null, "   ": null, "Waldfee": "plain", "R-3MI": "r3mi", "r3mi": "r3mi", "V-TGM": "vtgm", " v tgm ": "vtgm", "LOG": "log", "Das LOG": "log", "LOG 7C": "log",
                  "Pflanze": "plant", "die Topfpflanze": "plant", "the potted plant": "plant", "Prüfperson": "role", "PRUEFPERSON": "role", "Testperson": "role",
                  "the examiner": "role", "test subject": "role", "LOGAN": "plain", "R-3MI + V-TGM": "plain", "Pflanzenfreund": "plain" };
  Object.keys(kinds).forEach((n) => ok(LOGIC.line2Kind(clean(n)) === kinds[n], "“" + n + "” is " + kinds[n] + " (" + LOGIC.line2Kind(clean(n)) + ")"));
  const used = {};
  Object.keys(kinds).forEach((n) => { if (kinds[n]) used[kinds[n]] = true; });
  ok(Object.keys(STORY.line2).sort().join() === Object.keys(used).sort().join(), "a remark for every kind, and no remark without one (" + Object.keys(STORY.line2).join() + ")");
  Object.keys(STORY.line2).forEach((k) => {
    const ls = STORY.line2[k];
    ok(ls.length === 3 && ls.map((l) => l.who).sort().join() === "log,r3mi,vtgm", "line2." + k + ": all three say something");
  });
  ok(/\{name\}/.test(STORY.line2.plain[0].text.de) && /\{name\}/.test(STORY.line2.plain[0].text.en), "the LOG reads the entry back");
  ok(!!STORY.record.line2, "and notes it");
  LANGS.forEach((L) => ["line2Label", "line2Placeholder", "line2Write", "line2Hint", "line2Free"].forEach((k) => ok(typeof STORY.ui[L][k] === "string" && STORY.ui[L][k].length > 3, "ui." + L + "." + k)));
  LANGS.forEach((L) => ok(/WALDFEE/.test(STORY.ui[L].line2Has("WALDFEE")), "ui." + L + ".line2Has names the entry"));
});

check("the LOG's small screen fits its text", () => {
  Object.keys(STORY.crt).forEach((k) => {
    const rows = STORY.crt[k];
    ok(rows.length === 3, "crt." + k + ": three rows");
    rows.forEach((r) => ok(r.length <= 6, "crt." + k + ": “" + r + "” is six characters at most"));
  });
});

/* ==================================================================
 * 2. Boards, counted through with rules of their own
 * ================================================================== */
section("Boards");

/* a second, independent crossing test: solve the two line equations */
function crosses(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (den === 0) return false;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9;
}
function touches(a, b, c, d) {
  /* an end of one piece lying on the other piece: would make "crossing" a matter of opinion */
  const on = (p, q, x) => {
    const cr = (q[0] - p[0]) * (x[1] - p[1]) - (q[1] - p[1]) * (x[0] - p[0]);
    if (Math.abs(cr) > 1e-9) return false;
    const dot = (x[0] - p[0]) * (q[0] - p[0]) + (x[1] - p[1]) * (q[1] - p[1]);
    return dot > 1e-9 && dot < (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 - 1e-9;
  };
  return on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b);
}
function countCross(R, slotOfPlug) {
  let n = 0, t = 0;
  for (let i = 0; i < R.edges.length; i++) for (let j = i + 1; j < R.edges.length; j++) {
    const [a, b] = R.edges[i], [c, d] = R.edges[j];
    if (a === c || a === d || b === c || b === d) continue;
    const A = R.slots[slotOfPlug[a]], B = R.slots[slotOfPlug[b]], Cc = R.slots[slotOfPlug[c]], D = R.slots[slotOfPlug[d]];
    if (crosses(A, B, Cc, D)) n++;
    else if (touches(A, B, Cc, D)) t++;
  }
  return { n: n, t: t };
}
function permutations(arr, fn) {
  const a = arr.slice(), c = new Array(a.length).fill(0);
  fn(a);
  let i = 0;
  while (i < a.length) {
    if (c[i] < i) {
      const k = i % 2 ? c[i] : 0;
      const t = a[k]; a[k] = a[i]; a[i] = t;
      fn(a); c[i]++; i = 0;
    } else { c[i] = 0; i++; }
  }
}

check("KABELSALAT, practice: one swap is enough, eight layouts are right", () => {
  const R = PUZZLES.kabel.rounds[0];
  let free = 0, total = 0;
  permutations([0, 1, 2, 3], (p) => { total++; if (countCross(R, p).n === 0) free++; });
  ok(total === 24 && free === 8, "8 of 24 layouts are free of crossings (" + free + ")");
  const st = PUZZLES.kabel.fresh(0);
  ok(PUZZLES.kabel.view(st).count === 1, "one crossing to start with");
  let best = 99;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const s = PUZZLES.kabel.fresh(0);
    PUZZLES.kabel.act(s, { t: "swap", a: i, b: j });
    if (PUZZLES.kabel.solved(s)) best = 1;
  }
  ok(best === 1, "one swap solves it");
  /* the swap the help text names: top right with bottom right */
  const h = PUZZLES.kabel.fresh(0);
  PUZZLES.kabel.act(h, { t: "swap", a: 1, b: 2 });
  ok(PUZZLES.kabel.solved(h), "the swap named in help 3 works");
  ok(R.slots[1][0] > R.slots[0][0] && R.slots[1][1] < R.slots[2][1] && R.slots[2][0] === R.slots[1][0], "and those two plugs really are top right and bottom right");
});

check("KABELSALAT, the real round: 40,320 layouts, exactly one without a crossing", () => {
  const R = PUZZLES.kabel.rounds[1];
  ok(R.slots.length === 12 && R.fixed.join() === "0,1,2,3", "twelve sockets, four screwed down");
  const loose = [4, 5, 6, 7, 8, 9, 10, 11];
  let total = 0, free = 0, touching = 0, found = null;
  permutations(loose, (p) => {
    total++;
    const slotOf = [0, 1, 2, 3];
    for (let i = 0; i < 8; i++) slotOf[4 + i] = p[i];
    const c = countCross(R, slotOf);
    if (c.n === 0) {
      if (c.t > 0) touching++;
      else { free++; found = slotOf.slice(); }
    }
  });
  ok(total === 40320, "all 40,320 layouts counted");
  ok(free === 1, "exactly one layout has no crossing (" + free + ")");
  ok(touching === 0, "no layout only looks free because a plug sits on a cable (" + touching + ")");
  ok(!!found && found.join() === "0,1,2,3,4,5,6,7,8,9,10,11", "it is the one the game calls the goal");
  ok(PUZZLES.kabel.goal(1).join() === "0,1,2,3,4,5,6,7,8,9,10,11", "goal(1)");
  /* red on the left, green on the right: the heart */
  [4, 5, 6, 7].forEach((s) => ok(R.slots[s][0] < 70, "red plug " + s + " sits on the left"));
  [8, 9, 10, 11].forEach((s) => ok(R.slots[s][0] > 70, "green plug " + s + " sits on the right"));
  const st = PUZZLES.kabel.fresh(1);
  const so = []; st.at.forEach((plug, slot) => { so[plug] = slot; });
  ok(countCross(R, so).n === 11, "eleven crossings to start with");
  ok(PUZZLES.kabel.view(st).count === 11, "and the game counts the same");
  /* fewest swaps = plugs out of place minus cycles */
  const seen = {}; let cycles = 0, moved = 0;
  for (let s = 4; s < 12; s++) {
    if (st.at[s] === s) continue;
    moved++;
    if (seen[s]) continue;
    cycles++;
    let k = s; while (!seen[k]) { seen[k] = 1; k = st.at[k]; }
  }
  ok(moved - cycles === 5, "five swaps at the least (" + (moved - cycles) + ")");
});

check("KABELSALAT: help always leads out, saved boards are replayed", () => {
  const K = PUZZLES.kabel;
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let run = 0; run < 300; run++) {
    const st = K.fresh(1);
    const n = rnd(14);
    for (let i = 0; i < n; i++) K.act(st, { t: "swap", a: 4 + rnd(8), b: 4 + rnd(8) });
    let guard = 0, sw;
    while ((sw = K.nextSwap(st)) && guard++ < 12) K.act(st, { t: "swap", a: sw[0], b: sw[1] });
    ok(K.solved(st) && guard <= 7, "help solves a random position in 7 swaps at most (run " + run + ", " + guard + ")");
    const back = K.replay(1, K.moves(st));
    ok(!!back && back.at.join() === st.at.join(), "replaying the moves gives the same board");
  }
  ok(K.replay(1, [[0, 5]]) === null, "a fixed plug cannot be moved, also not by a saved file");
  ok(K.replay(1, [[4, 99]]) === null && K.replay(1, "x") === null && K.replay(7, []) === null, "nonsense does not load");
  const st = K.fresh(1);
  ok(!K.act(st, { t: "tap", slot: 0 }), "tapping a fixed plug does nothing");
  K.act(st, { t: "tap", slot: 5 }); K.act(st, { t: "tap", slot: 5 });
  ok(st.sel === null && st.hist.length === 0, "tapping the same plug twice puts it down again");
  K.act(st, { t: "tap", slot: 5 }); K.act(st, { t: "tap", slot: 9 });
  ok(st.hist.length === 1 && st.sel === null, "two taps are one swap");
  K.act(st, { t: "undo" });
  ok(st.at.join() === K.rounds[1].start.join(), "undo takes it back");
});

/* an evaluator of its own for the chart */
function chartRun(R, ja, subject) {
  let at = R.nodes[0].id, guard = 0;
  while (at.indexOf("leaf:") !== 0 && guard++ < 20) {
    const n = R.nodes.find((x) => x.id === at);
    const yes = !!subject.ans[n.key];
    const jaSide = ja[n.id], neinSide = jaSide === "L" ? "R" : "L";
    at = n[yes ? jaSide : neinSide];
  }
  return at.slice(5);
}

check("WER IST WER: 32 ways to hang the signs, exactly one is right", () => {
  [0, 1].forEach((round) => {
    const R = PUZZLES.baum.rounds[round];
    const ids = R.nodes.map((n) => n.id);
    let right = 0, rightJa = null;
    for (let m = 0; m < (1 << ids.length); m++) {
      const ja = {};
      ids.forEach((id, i) => { ja[id] = (m >> i) & 1 ? "R" : "L"; });
      if (R.subjects.every((s) => chartRun(R, ja, s) === s.is)) { right++; rightJa = ja; }
    }
    ok(right === 1, "round " + round + ": exactly one layout is right (" + right + " of " + (1 << ids.length) + ")");
    ids.forEach((id) => ok(rightJa[id] === R.nodes.find((n) => n.id === id).yes, "round " + round + ": the right side of " + id + " is the one marked"));
    /* every leaf and every question exists, every subject answers the questions on its own way */
    R.nodes.forEach((n) => ["L", "R"].forEach((side) => {
      const to = n[side];
      ok(to.indexOf("leaf:") === 0 ? !!STORY.boards.baum.leaves[to.slice(5)] : ids.indexOf(to) >= 0, "round " + round + ": " + n.id + "." + side + " leads somewhere");
    }));
    R.subjects.forEach((s) => {
      let at = R.nodes[0].id;
      while (at.indexOf("leaf:") !== 0) {
        const n = R.nodes.find((x) => x.id === at);
        ok(typeof s.ans[n.key] === "boolean", "round " + round + ": " + s.id + " has an answer to " + n.key);
        at = n[s.ans[n.key] ? rightJa[n.id] : (rightJa[n.id] === "L" ? "R" : "L")];
      }
    });
  });
  const B = PUZZLES.baum, st = B.fresh(1);
  const v = B.view(st);
  ok(v.wrong === 4, "at the start nobody arrives as themselves");
  ok(v.runs.filter((r) => r.leaf === "pflanze").length === 3 && v.runs.find((r) => r.subject === "pflanze").leaf === "sie",
     "at the start three are a plant and the plant is the examiner");
  let n = 0, f;
  while ((f = B.nextFlip(st)) && n++ < 9) B.act(st, { t: "flip", node: f });
  ok(B.solved(st) && n === 3, "three signs hang the wrong way round (" + n + ")");
  B.act(st, { t: "flip", node: "q2" }); B.act(st, { t: "flip", node: "q2" });
  ok(B.solved(st), "turning a sign twice changes nothing");
  ok(B.replay(1, ["q1", "nope"]) === null && B.replay(1, ["q1", "q3", "q5"]) !== null, "saved boards are replayed");
});

check("WER IST WER: every funny wrong result can really happen", () => {
  const R = PUZZLES.baum.rounds[1], R0 = PUZZLES.baum.rounds[0];
  const possible = {};
  const ids = R.nodes.map((n) => n.id);
  for (let m = 0; m < 32; m++) {
    const ja = {};
    ids.forEach((id, i) => { ja[id] = (m >> i) & 1 ? "R" : "L"; });
    R.subjects.forEach((s) => { const leaf = chartRun(R, ja, s); if (leaf !== s.is) possible[s.id + ">" + leaf] = 1; });
  }
  ["L", "R"].forEach((side) => R0.subjects.forEach((s) => { const leaf = chartRun(R0, { q0: side }, s); if (leaf !== s.is) possible[s.id + ">" + leaf] = 1; }));
  Object.keys(STORY.boards.baum.wrong).forEach((k) => ok(!!possible[k], "“" + k + "” can come up"));
  /* and the ones a player meets first are covered */
  ["sie>pflanze", "r3mi>pflanze", "vtgm>pflanze", "pflanze>sie", "r3mi>vtgm", "vtgm>r3mi"].forEach((k) => ok(!!STORY.boards.baum.wrong[k], "there is a line for " + k));
});

/* walks of the site plan, counted here */
function walks(R, onEnd) {
  const key = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
  const used = {};
  let dead = 0, total = 0;
  const go = (at, n, trail) => {
    if (n === R.edges.length) { total++; onEnd(at, trail); return; }
    let moved = false;
    R.edges.forEach(([a, b]) => {
      if (a !== at && b !== at) return;
      const k = key(a, b);
      if (used[k]) return;
      moved = true;
      used[k] = 1;
      go(a === at ? b : a, n + 1, trail.concat([a === at ? b : a]));
      delete used[k];
    });
    if (!moved) dead++;
  };
  go(R.start, 0, [R.start]);
  return { total: total, dead: dead };
}

check("DER GEMEINSAME WEG: every complete round ends at the same place", () => {
  const R = PUZZLES.weg.rounds[1];
  ok(R.nodes.length === 7 && R.edges.length === 11, "seven places, eleven paths");
  const deg = {};
  R.nodes.forEach((n) => { deg[n.id] = 0; });
  R.edges.forEach(([a, b]) => { deg[a]++; deg[b]++; });
  const odd = Object.keys(deg).filter((k) => deg[k] % 2 === 1).sort();
  ok(odd.join() === "punkt,tor", "only the gate and one other place have an odd number of paths (" + odd.join() + ")");
  const ends = {};
  const r = walks(R, (at) => { ends[at] = (ends[at] || 0) + 1; });
  ok(r.total === 132, "132 complete rounds (" + r.total + ")");
  ok(Object.keys(ends).join() === "punkt", "all of them end at the survey point");
  ok(r.dead > 0, "and there are dead ends, so going back has to be possible (" + r.dead + ")");
  /* the practice yard */
  const R0 = PUZZLES.weg.rounds[0];
  const e0 = {};
  const r0 = walks(R0, (at) => { e0[at] = 1; });
  ok(r0.total === 2 && Object.keys(e0).join() === "ende" && r0.dead === 1, "practice: two rounds, one dead end, both end at the end");
});

check("DER GEMEINSAME WEG: help never points into a dead end, and the LOG's sums are right", () => {
  const Wg = PUZZLES.weg, R = Wg.rounds[1];
  /* from every position a player can be in: if the round can still be finished, help shows a step that keeps it so */
  let positions = 0;
  const visit = (st) => {
    positions++;
    const can = Wg.canFinish(st);
    const step = Wg.nextStep(st);
    if (Wg.solved(st)) return;
    ok(can === (step !== null), "help knows whether there is a way on (after " + st.trail.join(">") + ")");
    if (step !== null) {
      const p = Wg.replay(1, Wg.moves(st).concat([step]));
      ok(!!p && Wg.canFinish(p), "the marked step keeps the round possible");
    }
    Wg.open(st).forEach((n) => { const nx = Wg.replay(1, Wg.moves(st).concat([n])); if (positions < 4000) visit(nx); });
  };
  visit(Wg.fresh(1));
  ok(positions > 500, "many positions tried (" + positions + ")");
  /* lengths */
  const pos = {}; R.nodes.forEach((n) => { pos[n.id] = n; });
  const len = (a, b) => Math.hypot(pos[a].x - pos[b].x, pos[a].y - pos[b].y) * R.scale;
  const total = Math.round(R.edges.reduce((s, [a, b]) => s + len(a, b), 0));
  const dist = {}; R.nodes.forEach((n) => { dist[n.id] = Infinity; }); dist[R.start] = 0;
  for (let i = 0; i < R.nodes.length; i++) R.edges.forEach(([a, b]) => { const l = len(a, b); if (dist[a] + l < dist[b]) dist[b] = dist[a] + l; if (dist[b] + l < dist[a]) dist[a] = dist[b] + l; });
  const shortest = Math.round(dist.punkt);
  const full = Wg.fresh(1); let n;
  while ((n = Wg.nextStep(full))) Wg.act(full, { t: "go", node: n });
  ok(Wg.solved(full) && Wg.length(full) === total, "a complete round is " + total + " metres whichever way it goes");
  const out = STORY.scenes["m3.outro"].lines.map((l) => l.text.de).join(" ");
  const num = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  ok(out.indexOf(num(shortest) + " METER") >= 0, "the LOG's shortest way is the shortest way");
  ok(out.indexOf(num(total) + " METER") >= 0, "the LOG's distance walked is the length of all paths");
  ok(out.indexOf(num(total - shortest) + " METER") >= 0, "and the detour is the difference");
  const outEn = STORY.scenes["m3.outro"].lines.map((l) => l.text.en).join(" ");
  const numEn = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  ok(outEn.indexOf(numEn(shortest) + " METRES") >= 0 && outEn.indexOf(numEn(total) + " METRES") >= 0 && outEn.indexOf(numEn(total - shortest) + " METRES") >= 0, "the same sums in English");
  ok(Wg.replay(1, ["turm"]) === null && Wg.replay(1, ["teich", "tor", "teich"]) === null, "a path cannot be walked twice, also not by a saved file");
});

check("the numbers people quote are the numbers on the boards", () => {
  const de = (k) => STORY.scenes[k].lines.map((l) => l.text.de).join(" ");
  const en = (k) => STORY.scenes[k].lines.map((l) => l.text.en).join(" ");
  ok(/11 KREUZUNGEN/.test(de("m1.intro")) && /11 CROSSINGS/.test(en("m1.intro")), "eleven crossings");
  ok(/VERTAUSCHT WAREN: 3 SCHILDER/.test(de("m2.outro")) && /SWAPPED WERE: 3 SIGNS/.test(en("m2.outro")), "three signs");
  ok(/ALLE VIER PRÜFLINGE/.test(de("m2.outro")) && PUZZLES.baum.rounds[1].subjects.length === 4, "four subjects");
  const T = STORY.boards;
  ok(/ZWÖLF STECKER/.test(T.kabel.rounds[1].title.de) && /TWELVE PLUGS/.test(T.kabel.rounds[1].title.en), "twelve plugs");
  ok(/VIER STECKER/.test(T.kabel.rounds[0].title.de) && PUZZLES.kabel.rounds[0].slots.length === 4, "four plugs");
  ok(/FÜNF FRAGEN, VIER PRÜFLINGE/.test(T.baum.rounds[1].title.de) && PUZZLES.baum.rounds[1].nodes.length === 5, "five questions");
  ok(/ELF WEGE/.test(T.weg.rounds[1].title.de) && /ELEVEN PATHS/.test(T.weg.rounds[1].title.en), "eleven paths");
  ok(/VIER WEGE/.test(T.weg.rounds[0].title.de) && PUZZLES.weg.rounds[0].edges.length === 4, "four paths in the yard");
  ok(/FÜNF FRAGEN, SECHS ERGEBNISSE/.test(STORY.objects.chart.s0.again[0].text.de) && Object.keys(T.baum.leaves).length === 6, "six results on the chart");
  ok(/SIEBEN ORTE, ELF WEGE/.test(STORY.objects.map.s0.again[0].text.de), "seven places, eleven paths on the plan");
  ok("VERLIEBEN".length === 9 && "VERBESSERN".length === 10, "nine letters where there were ten");
  ok(/NEUN ZEICHEN/.test(de("fin.result")) && /NINE CHARACTERS/.test(en("fin.result")), "the field holds nine");
  ok(/2\.316 EINTRÄGE/.test(de("pro.arrive")) && STORY.ui.de.bootLines.join(" ").indexOf("2316") >= 0 && /2\.317 EINTRÄGE/.test(STORY.objects.log.s4.first[0].text.de), "2,316 entries, and one more at the end");
  ok(/1\.207 MAL/.test(de("pro.red")) && /1\.206/.test(de("pro.red")) && LOGIC.RED_BASE === 1207, "the red button's count");
  ok(/3 METER/.test(de("pro.case")) && /2 METER/.test(de("m1.outro")) && /1 METER/.test(de("m2.outro")) && /0 METER/.test(de("m3.outro")), "three, two, one, none");
  /* board texts name everything the rules use */
  PUZZLES.baum.rounds.forEach((R) => {
    R.nodes.forEach((n) => LANGS.forEach((L) => ok(!!T.baum.questions[n.key][L] && !!T.baum.short[n.key][L], "question " + n.key + " (" + L + ")")));
    R.subjects.forEach((s) => LANGS.forEach((L) => ok(!!T.baum.subjects[s.id][L] && !!T.baum.leaves[s.is][L], "subject " + s.id + " (" + L + ")")));
  });
  PUZZLES.weg.rounds.forEach((R) => R.nodes.forEach((n) => LANGS.forEach((L) => ok(!!T.weg.places[n.id][L], "place " + n.id + " (" + L + ")"))));
  PUZZLES.ids.forEach((id) => {
    ok(T[id].rounds.length === 2, id + ": a practice round and the real one");
    T[id].rounds.forEach((r, i) => {
      ok(r.help.length === 3, id + " round " + i + ": three stages of help");
      ok(r.steps.length >= 3, id + " round " + i + ": numbered steps");
      LANGS.forEach((L) => { ok(!!r.goal[L] && !!r.title[L], id + " round " + i + ": goal and title (" + L + ")"); r.help.concat(r.steps).forEach((t) => ok(!!t[L], id + " round " + i + ": text in " + L)); });
      ok((r.solved || []).length >= 1, id + " round " + i + ": something is said when it is done");
    });
    ok(T[id].legend.length >= 3, id + ": a legend");
  });
});

/* ==================================================================
 * 3. The story, played
 * ================================================================== */
section("Story");

function solveBoard(st, opts, each) {
  const id = st.open;
  let guard = 0;
  if (opts && opts.greet) LOGIC.boardGreet(st);
  for (;;) {
    if (++guard > 300) throw new Error("board does not end: " + id);
    const b = LOGIC.board(st);
    if (b.done) {
      if (each) each(st);
      if (!LOGIC.boardNext(st)) throw new Error("cannot leave a solved board");
      if (st.open !== id) return;
      if (opts && opts.greet) LOGIC.boardGreet(st);
      continue;
    }
    if (opts && opts.help && b.help < 3) { LOGIC.boardHelp(st); if (each) each(st); continue; }
    let a;
    const hint = opts && opts.help ? BOARDS.hintFor(id, LOGIC.board(st)) : null;
    if (id === "kabel") { const s = hint || PUZZLES.kabel.nextSwap(b.state); a = opts && opts.taps ? [{ t: "tap", slot: s[0] }, { t: "tap", slot: s[1] }] : [{ t: "swap", a: s[0], b: s[1] }]; }
    else if (id === "baum") a = [{ t: "send", subject: b.view.round.subjects[guard % b.view.round.subjects.length].id }, { t: "flip", node: hint || PUZZLES.baum.nextFlip(b.state) }];
    else a = [{ t: "go", node: hint || PUZZLES.weg.nextStep(b.state) }];
    a.forEach((x) => { const r = LOGIC.boardAct(st, x); if (!r.changed) throw new Error("move refused: " + JSON.stringify(x)); if (each) each(st); });
  }
}

/**
 * A scripted player.
 *   pick    which option to take for each named choice
 *   look    also look at everything that is new, whenever the room is free
 *   opts    how to work the boards
 *   each    called after every single step with the story
 */
function play(pick, look, opts, each) {
  const save = PROGRESS.fresh("de");
  const st = save.story;
  const said = [];
  let n = 0, early = false;
  const step = () => { if (each) each(save); if (!st.finished && PROGRESS.finalDigits(save, GEO) !== null) early = true; };
  for (;;) {
    if (++n > 3000) throw new Error("the story does not end");
    const c = LOGIC.current(st);
    step();
    if (c.kind === "line") { said.push(c.line); LOGIC.advance(st); }
    else if (c.kind === "choice") {
      const ch = c.choice;
      const id = ch.choice ? pick[ch.choice] || ch.options[0].id : ch.options[n % ch.options.length].id;
      if (!LOGIC.choose(st, id)) throw new Error("cannot choose " + id);
    } else if (c.kind === "board") solveBoard(st, opts, each ? () => each(save) : null);
    else {
      if (c.free) break;
      if (look) {
        const f = LOGIC.hot(st).find((h) => !h.target && (h.fresh || (STORY.objects[h.id].choice && !st.seen["_" + h.id + st.beat])));
        if (f) { if (STORY.objects[f.id].choice) st.seen["_" + f.id + st.beat] = 1; if (!LOGIC.tap(st, f.id)) throw new Error("cannot look at " + f.id); continue; }
      }
      if (!c.target) throw new Error("the room offers no way on at beat " + st.beat);
      if (!LOGIC.tap(st, c.target)) throw new Error("cannot touch " + c.target);
    }
  }
  return { save: save, said: said, early: early, steps: n };
}

const KNOPF = ["gruen", "rot"], HALLO = ["formal", "zusammen", "kaffee"], SIGN = ["pruef", "zeuge", "trau"];
const ALL_KEYS = GEO.digits(["petra", "nando", "mysti"]);

check("all 18 routes reach the ending, with or without looking around", () => {
  ok(typeof ALL_KEYS === "string" && /^\d{10}$/.test(ALL_KEYS), "the decoder answers with ten digits when asked with all three keys");
  let routes = 0;
  KNOPF.forEach((k) => HALLO.forEach((h) => SIGN.forEach((s) => [false, true].forEach((look) => {
    routes++;
    const r = play({ knopf: k, hallo: h, sign: s }, look, { greet: true, taps: look, help: look });
    const st = r.save.story, name = [k, h, s, look ? "looking" : "straight"].join("/");
    ok(st.finished, name + ": finished");
    ok(!r.early, name + ": no coordinates before the ending");
    ok(st.records[1] && st.records[2] && st.records[3], name + ": three measurements filed");
    ok(st.dist === 0 && st.neon && !st.page && !st.photo, name + ": the two stand together, the heart is on");
    ok(PROGRESS.finalDigits(r.save, GEO) === ALL_KEYS, name + ": the ending opens the coordinates");
    ok(st.choices.knopf === k && st.choices.hallo === h && st.choices.sign === s, name + ": choices kept");
    ok(st.rec[0] === "start" && st.rec[st.rec.length - 1] === "end", name + ": the record runs from arrival to the end");
    ok(new Set(st.rec).size === st.rec.length, name + ": nothing is recorded twice");
    /* the callback to the first answer is the right one, and only that one */
    const back = STORY.scenes["fin.release"].lines.filter((l) => l.if);
    const heard = back.filter((l) => r.said.indexOf(l) >= 0);
    ok(heard.length === 1 && heard[0].if.hallo === h, name + ": exactly the addendum for “" + h + "” is read out");
    /* distance only ever shrinks by one metre at a time after the separation */
    if (look) ok(st.rec.length >= 20, name + ": looking around fills the record (" + st.rec.length + ")");
  }))));
  ok(routes === 36, "36 runs");
});

check("the distance goes 0 → 3 → 2 → 1 → 0, one measurement at a time", () => {
  const seen = [];
  play({ knopf: "rot", hallo: "zusammen", sign: "trau" }, false, {}, (save) => {
    const d = save.story.dist;
    if (seen[seen.length - 1] !== d) seen.push(d);
  });
  ok(seen.join() === "0,3,2,1,0", "distances in order (" + seen.join() + ")");
  const lights = [];
  play({}, false, {}, (save) => { const l = LOGIC.lightStage(save.story); if (lights[lights.length - 1] !== l) lights.push(l); });
  ok(lights.join() === "3,0,1,2,3,4", "the light follows, and ends with the heart (" + lights.join() + ")");
});

check("saving and reloading after every single step changes nothing", () => {
  [[{ knopf: "rot", hallo: "kaffee", sign: "zeuge" }, true, { greet: true, taps: true, help: true }],
   [{ knopf: "gruen", hallo: "zusammen", sign: "trau" }, false, { greet: true }]].forEach(([pick, look, opts], i) => {
    let steps = 0, bad = 0, first = null;
    play(pick, look, opts, (save) => {
      steps++;
      const back = PROGRESS.load(JSON.stringify(save), null, null, "en").save;
      const a = JSON.stringify(back), b = JSON.stringify(PROGRESS.normalize(clone(save), "en").save);
      const same = JSON.stringify(back.story) === JSON.stringify(save.story);
      const sameView = JSON.stringify(LOGIC.current(back.story)) === JSON.stringify(LOGIC.current(save.story));
      if (!same || !sameView || a !== b) { bad++; if (!first) first = "beat " + save.story.beat + " open " + save.story.open; }
    });
    ok(steps > 150, "run " + i + ": many steps (" + steps + ")");
    ok(bad === 0, "run " + i + ": every reload shows the same thing (" + bad + " differences, first at " + first + ")");
  });
});

check("nothing in the room is a trap: everything can be looked at, at every stage, again and again", () => {
  const stages = {};
  play({ knopf: "rot" }, false, {}, (save) => {
    const st = save.story, c = LOGIC.current(st);
    if (c.kind !== "room") return;
    const key = LOGIC.stage(st) + ":" + st.beat;
    if (stages[key]) return;
    stages[key] = 1;
    const hot = LOGIC.hot(st);
    ok(hot.length === Object.keys(STORY.objects).length, key + ": everything is there to touch (" + hot.length + ")");
    ok(c.free || hot.filter((h) => h.target).length === 1, key + ": exactly one thing moves the story on");
    hot.forEach((h) => {
      if (h.target) return;
      const probe = clone(st);
      for (let round = 0; round < 4; round++) {
        ok(LOGIC.tap(probe, h.id), key + ": " + h.id + " can be touched (" + round + ")");
        let guard = 0;
        for (;;) {
          const cc = LOGIC.current(probe);
          if (cc.kind === "room") break;
          if (++guard > 30) { ok(false, key + ": " + h.id + " never ends"); break; }
          if (cc.kind === "line") LOGIC.advance(probe);
          else if (cc.kind === "choice") LOGIC.choose(probe, cc.choice.options[round % cc.choice.options.length].id);
        }
        ok(probe.beat === st.beat && probe.finished === st.finished, key + ": looking at " + h.id + " does not move the story");
        ok(probe.dist === st.dist, key + ": looking at " + h.id + " moves nobody");
      }
    });
  });
  ok(Object.keys(stages).length >= 6, "the room was tried at every free moment (" + Object.keys(stages).length + ")");
});

check("after the ending the room is free and tells the rest", () => {
  const r = play({ sign: "trau" }, false, {});
  const st = r.save.story;
  const c = LOGIC.current(st);
  ok(c.kind === "room" && c.free && !c.target, "free room");
  ok(LOGIC.stage(st) === 4 && LOGIC.lightStage(st) === 4, "last stage");
  ["sign", "plant", "heart", "door", "log", "r3mi", "vtgm"].forEach((id) => {
    ok(!!STORY.objects[id].s4, id + " has something new to say at the end");
    ok(LOGIC.stageKey(id, st) === "s4", id + " says it");
  });
  ok(LOGIC.hot(st).filter((h) => h.fresh).length >= 7, "and it is marked as new");
  ok(LOGIC.goal(st) === STORY.goalAfter, "the goal line says the target data is open");
});

check("a board can be left and come back to, help counts to three and stays", () => {
  const save = PROGRESS.fresh("de"), st = save.story;
  for (;;) {
    const c = LOGIC.current(st);
    if (c.kind === "board") break;
    if (c.kind === "line") LOGIC.advance(st);
    else if (c.kind === "choice") LOGIC.choose(st, c.choice.options[0].id);
    else LOGIC.tap(st, c.target);
  }
  ok(st.open === "kabel" && LOGIC.board(st).round === 0, "the first board opens by itself after its introduction, with the practice round");
  LOGIC.boardAct(st, { t: "swap", a: 0, b: 1 });
  const at = LOGIC.board(st).state.at.join();
  ok(LOGIC.boardClose(st) && LOGIC.current(st).kind === "room", "closing leads back to the room");
  ok(LOGIC.current(st).target === "panel", "the goal points back at the board");
  LOGIC.tap(st, "line");
  while (LOGIC.current(st).kind === "line") LOGIC.advance(st);
  ok(LOGIC.tap(st, "panel") && st.open === "kabel" && LOGIC.board(st).state.at.join() === at, "coming back finds the plugs where they were");
  const levels = [1, 2, 3, 3].map(() => LOGIC.boardHelp(st).level);
  ok(levels.join() === "1,2,3,3" && LOGIC.board(st).help === 3, "help 1, 2, 3 and no further");
  ok(st.rec.indexOf("help.kabel") >= 0, "asking for help is recorded, once");
  const again = PROGRESS.load(JSON.stringify(save), null, null, "de").save.story;
  ok(LOGIC.board(again).help === 3, "the help read so far survives a reload");
  ok(Array.isArray(BOARDS.hintFor("kabel", LOGIC.board(st))), "stage three marks a swap");
  const r = LOGIC.boardAct(st, { t: "reset" });
  ok(r.changed && LOGIC.board(st).view.count === 1, "starting over");
  ok(!LOGIC.boardAct(st, { t: "undo" }).changed, "nothing left to take back");
  ok(!LOGIC.boardNext(st), "an unsolved board cannot be left as solved");
});

check("remarks on the boards are made once, and the examiner is briefly a potted plant", () => {
  const r = play({}, false, { greet: true, taps: true });
  const said = r.save.story.said;
  ok(said["baum.1.first"] && said["baum.wrong.sie>pflanze"], "the chart greets with its first wrong result");
  ok(r.save.story.rec.indexOf("plant.you") >= 0, "and the LOG writes it down");
  const st = PROGRESS.fresh("de").story;
  st.beat = STORY.beats.findIndex((b) => b.puzzle === "baum");
  st.open = "baum";
  const g1 = LOGIC.boardGreet(st), g2 = LOGIC.boardGreet(st);
  ok(g1.length === 2 && g2.length === 0, "the practice chart greets once (" + g1.length + ", " + g2.length + ")");
  ok(g1[0].who === "r3mi" && g1[1].who === "vtgm", "each of them says what they have become");
});

check("the red button keeps count", () => {
  const a = PROGRESS.fresh("de").story;
  a.choices.knopf = "rot";
  ok(LOGIC.redCount(a).n === 1207 && LOGIC.redCount(a).m === 1, "pressed red when asked for green: 1,207, one of them yours");
  const b = PROGRESS.fresh("de").story;
  b.choices.knopf = "gruen";
  ok(LOGIC.redCount(b).n === 1206 && LOGIC.redCount(b).m === 0, "pressed green: still 1,206, none of them yours");
  b.beat = 3;
  LOGIC.tap(b, "buttons");
  LOGIC.choose(b, "rot");
  ok(LOGIC.redCount(b).n === 1207 && LOGIC.redCount(b).m === 1 && b.rec.indexOf("red2") >= 0, "pressing it later counts too");
});

/* ==================================================================
 * 4. Saves
 * ================================================================== */
section("Saves");

function midBoard(id, round, actions) {
  const save = PROGRESS.fresh("de"), st = save.story;
  save.started = true;
  st.beat = STORY.beats.findIndex((b) => b.puzzle === id);
  st.dist = { kabel: 3, baum: 2, weg: 1 }[id];
  st.open = id;
  st.boards[id].round = round;
  st.boards[id].done[0] = round === 1;
  LOGIC.board(st);
  actions.forEach((a) => LOGIC.boardAct(st, a));
  return save;
}

check("a board in progress survives a reload, move for move", () => {
  const cases = [
    ["kabel", 1, [{ t: "swap", a: 4, b: 10 }, { t: "swap", a: 6, b: 8 }, { t: "tap", slot: 7 }]],
    ["baum", 1, [{ t: "flip", node: "q1" }, { t: "send", subject: "vtgm" }, { t: "flip", node: "q4" }]],
    ["weg", 1, [{ t: "go", node: "teich" }, { t: "go", node: "turm" }, { t: "go", node: "halt" }]],
    ["kabel", 0, [{ t: "tap", slot: 1 }]],
    ["weg", 0, [{ t: "go", node: "ende" }]]
  ];
  cases.forEach(([id, round, acts]) => {
    const save = midBoard(id, round, acts);
    const back = PROGRESS.load(JSON.stringify(save), null, null, "en").save;
    ok(JSON.stringify(back.story.boards[id]) === JSON.stringify(save.story.boards[id]), id + " round " + round + ": the same board comes back");
    ok(back.story.open === id && LOGIC.current(back.story).kind === "board", id + ": and it is still open");
    ok(back.lang === "de", id + ": language from the save, not the device");
  });
  const k = midBoard("kabel", 1, [{ t: "tap", slot: 7 }]);
  ok(PROGRESS.load(JSON.stringify(k), null, null, "de").save.story.boards.kabel.st.sel === 7, "the plug that was picked up is still picked up");
  const w = midBoard("weg", 0, [{ t: "go", node: "ende" }]);
  ok(LOGIC.board(w.story).view.stuck, "a dead end is a dead end after reloading, too");
});

check("a board that cannot be is not trusted", () => {
  const cheat = midBoard("kabel", 1, []);
  cheat.story.boards.kabel.st.at = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];       /* "solved", but no moves led there */
  cheat.story.boards.kabel.done = [true, true];
  const back = PROGRESS.load(JSON.stringify(cheat), null, null, "de").save.story;
  ok(!back.boards.kabel.done[1] && LOGIC.board(back).view.count === 11, "a solved board without moves is played again from its moves");
  ok(!back.records[1] && back.beat === cheat.story.beat, "and nothing was filed");

  const ahead = PROGRESS.fresh("de");
  ahead.story.records = { 1: true, 2: true, 3: true };
  ahead.story.finished = true;
  const b2 = PROGRESS.load(JSON.stringify(ahead), null, null, "de").save;
  ok(!b2.story.finished && !b2.story.records[1] && !PROGRESS.canReveal(b2), "claiming the ending at beat 0 opens nothing");

  const junk = midBoard("weg", 1, [{ t: "go", node: "teich" }]);
  junk.story.boards.weg.st = { r: 1, trail: ["tor", "punkt"], at: "punkt", used: {} };
  const b3 = PROGRESS.load(JSON.stringify(junk), null, null, "de").save.story;
  ok(LOGIC.board(b3).state.trail.join() === "tor", "an impossible walk starts over at the gate");

  ["play", "pend", "boards", "seen", "rec", "choices", "act"].forEach((k) => {
    const s = midBoard("baum", 1, [{ t: "flip", node: "q2" }]);
    s.story[k] = k === "rec" ? "x" : 7;
    const r = PROGRESS.load(JSON.stringify(s), null, null, "de");
    let fine = true;
    try { LOGIC.current(r.save.story); LOGIC.hot(r.save.story); LOGIC.board(r.save.story); } catch (_) { fine = false; }
    ok(fine, "a save with a broken “" + k + "” still loads");
  });
  const far = PROGRESS.fresh("de");
  far.story.beat = 999;
  const b4 = PROGRESS.load(JSON.stringify(far), null, null, "de").save;
  ok(b4.story.beat === STORY.beats.length && b4.story.finished, "a beat beyond the end is the end");
  far.story.beat = -5;
  ok(PROGRESS.load(JSON.stringify(far), null, null, "de").save.story.beat === 0, "a beat before the start is the start");
});

check("old saves: settings carry over, an earned final stays open, a run in progress restarts once", () => {
  const goldV3 = JSON.stringify({ lang: "en", sound: true, started: true, node: "hub", ranks: { petra: "gold", nando: "gold", mysti: "gold" }, dates: 7 });
  const r1 = PROGRESS.load(null, null, goldV3, "de");
  ok(r1.save.lang === "en" && r1.save.sound === true, "v3: settings carried over");
  ok(r1.save.legacy && r1.save.legacy.finalAccess && r1.save.legacy.from === "v3", "v3: final access honoured");
  ok(r1.notice === "legacy", "v3: told once");
  ok(PROGRESS.finalDigits(r1.save, GEO) === ALL_KEYS, "v3: the same digits via the adapter");
  ok(r1.save.story.beat === 0 && !r1.save.started, "v3: the new story still starts at the beginning");

  const partV3 = JSON.stringify({ lang: "de", sound: false, started: true, node: "na3", ranks: { petra: "gold", nando: "silver" }, dates: 3 });
  const r2 = PROGRESS.load(null, null, partV3, "en");
  ok(r2.notice === "fresh" && !r2.save.legacy && PROGRESS.finalDigits(r2.save, GEO) === null, "v3 in progress: notice, no access");
  ok(r2.save.lang === "de", "v3 in progress: language carried over");
  PROGRESS.dismissNotice(r2.save);
  ok(PROGRESS.load(JSON.stringify(r2.save), null, partV3, "en").notice === null, "the notice shows once");

  const doneV4 = JSON.stringify({ v: 4, lang: "en", sound: true, started: true, everFinished: true, story: { scene: "end", finished: true, records: { 1: true, 2: true, 3: true } }, archive: [{}] });
  const r3 = PROGRESS.load(null, doneV4, null, "de");
  ok(r3.save.legacy && r3.save.legacy.from === "v4" && r3.notice === "legacy" && r3.save.lang === "en" && r3.save.sound, "v4 finished: final stays open, settings carried over");
  ok(PROGRESS.finalDigits(r3.save, GEO) === ALL_KEYS, "v4 finished: digits");

  const midV4 = JSON.stringify({ v: 4, lang: "de", started: true, everFinished: false, story: { scene: "m2.intro", finished: false } });
  const r4 = PROGRESS.load(null, midV4, null, "en");
  ok(r4.notice === "fresh" && !PROGRESS.canReveal(r4.save), "v4 in progress: fresh-start notice, no access");

  const inherited = JSON.stringify({ v: 4, lang: "de", started: false, legacy: { finalAccess: true, from: "v3" }, story: {} });
  const r5 = PROGRESS.load(null, inherited, goldV3, "de");
  ok(r5.save.legacy && r5.save.legacy.from === "v3" && PROGRESS.canReveal(r5.save), "a final earned two versions ago is still earned");

  ok(PROGRESS.load(null, "{not json", "{neither", "de").notice === null, "broken old saves: quiet fresh start");
  ok(PROGRESS.load(null, null, JSON.stringify({ started: false, node: "pro1" }), "en").notice === null, "an old save that never started needs no notice");
  ok(PROGRESS.load(null, null, null, "en").save.lang === "en" && PROGRESS.load(null, null, null, "xx").save.lang === "de", "a new player gets the device language");
  ok(PROGRESS.KEYS.v5 !== PROGRESS.KEYS.v4 && PROGRESS.KEYS.v4 !== PROGRESS.KEYS.v3, "the new save has a key of its own");
});

check("a broken save is backed up, not dropped, and an earned final survives it", () => {
  const r = PROGRESS.load("{oops", null, null, "de");
  ok(r.notice === "corrupt" && r.backupCorrupt === "{oops", "unreadable: notice and backup");
  const goldV3 = JSON.stringify({ started: true, ranks: { petra: "gold", nando: "gold", mysti: "gold" } });
  const r2 = PROGRESS.load("[]", null, goldV3, "de");
  ok(r2.notice === "corrupt" && PROGRESS.canReveal(r2.save), "the old final is still honoured");
  const wrongV = PROGRESS.load(JSON.stringify({ v: 99, story: {} }), null, null, "de");
  ok(wrongV.notice === "corrupt" && wrongV.backupCorrupt, "a save from an unknown version is kept aside");
  const fine = PROGRESS.fresh("en");
  fine.motion = "sideways"; fine.sound = "yes"; fine.runs = -3; fine.legacy = { finalAccess: "maybe" };
  const n = PROGRESS.load(JSON.stringify(fine), null, null, "de").save;
  ok(n.motion === null && n.sound === true && n.runs === 0 && n.legacy === null, "odd settings are straightened");
});

check("playing again keeps the target data, erasing everything does not bring it back", () => {
  const r = play({ sign: "pruef" }, true, { greet: true });
  const save = r.save;
  PROGRESS.sync(save);
  ok(save.everFinished && PROGRESS.canReveal(save), "finished once");
  const size = JSON.stringify(save).length;
  ok(size < 6000, "a complete save stays small (" + size + " characters)");
  PROGRESS.replay(save);
  ok(!save.story.finished && save.story.beat === 0 && save.runs === 1, "the story starts over");
  ok(PROGRESS.canReveal(save) && PROGRESS.finalDigits(save, GEO) === ALL_KEYS, "the target data stays open");
  const goldV3 = JSON.stringify({ started: true, ranks: { petra: "gold", nando: "gold", mysti: "gold" } });
  save.line2 = "WALDFEE";
  PROGRESS.replay(save);
  ok(save.line2 === "WALDFEE", "what was written on line 2 is still there after playing again");
  ok(PROGRESS.load(JSON.stringify(save), null, null, "de").save.line2 === "WALDFEE", "and after a reload");
  const wiped = PROGRESS.resetAll(save);
  ok(!PROGRESS.canReveal(wiped) && wiped.importedOld && wiped.lang === save.lang, "erasing clears it, keeps the language");
  ok(wiped.line2 === "", "and leaves line 2 free again");
  [[42, ""], [null, ""], [["A"], ""], ["x".repeat(99), "x".repeat(20)], ["A\u0000B\nC", "ABC"]].forEach(([bad, want]) => {
    const odd = clone(save); odd.line2 = bad;
    ok(PROGRESS.load(JSON.stringify(odd), null, null, "de").save.line2 === want, "an odd line 2 in a save is straightened (" + JSON.stringify(bad).slice(0, 14) + ")");
  });
  ok(PROGRESS.load(null, null, goldV3, "de").save.line2 === "", "an imported old save starts with line 2 free");
  const again = PROGRESS.load(JSON.stringify(wiped), null, goldV3, "de").save;
  ok(!PROGRESS.canReveal(again), "and the old save is not imported a second time");
});

/* ==================================================================
 * 5. Coordinates
 * ================================================================== */
section("Coordinate adapter and owner setup");

check("measurements map onto the decoder's shard keys", () => {
  ok(JSON.stringify(PROGRESS.shardKeys({ 1: true, 2: false, 3: true })) === '["petra","mysti"]', "1 and 3");
  ok(JSON.stringify(PROGRESS.shardKeys({ 1: true, 2: true, 3: true })) === '["petra","nando","mysti"]', "all");
  ok(GEO.digits(PROGRESS.shardKeys({ 1: true, 2: true, 3: false })) === null, "the decoder stays shut with two measurements");
  ok(GEO.ROUTES.join() === "petra,nando,mysti", "decoder keys unchanged");
  ok(PROGRESS.finalDigits(PROGRESS.fresh("de"), GEO) === null && PROGRESS.finalDigits(null, GEO) === null, "nothing without a finished story");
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
  [["N 48° 01.002 E 009° 00.045", "0100200045", 48, 9],
   ["S 05° 00.500 W 001° 09.009", "0050009009", 5, 1],
   ["N48 07.005 E011 05.090", "0700505090", 48, 11],
   ["N 51 3.1 E 7 0.25", "0310000250", 51, 7]].forEach(([input, digits, latDeg, lonDeg]) => {
    const p = ctx.parseCoords(input);
    ok(!p.error, "parsed " + input);
    ok(p.digits === digits, input + " -> " + p.digits + " (want " + digits + ")");
    ok(p.latDeg === latDeg && p.lonDeg === lonDeg, input + ": degrees");
    ok(GEO.decode(GEO.encode(p.digits)) === digits, input + ": masked round trip");
  });
  const f = GEO.format("0100200045");
  ok(/ 01\.002$/.test(f.lat) && / 00\.045$/.test(f.lon), "format keeps leading zeros");
});

check("no file of the game spells the target data out", () => {
  const f = GEO.format(ALL_KEYS);
  const needles = [ALL_KEYS, f.lat, f.lon, f.pretty].filter((x) => typeof x === "string" && x.length >= 8);
  ok(needles.length >= 2, "there is something to look for");
  const files = ["index.html", "style.css", "README.md", "LISTING.md", "sw.js", "manifest.webmanifest", "tests/run.js", "tests/e2e.js"]
    .concat(fs.readdirSync(path.join(ROOT, "js")).filter((x) => x !== "coords.js").map((x) => "js/" + x));
  files.forEach((file) => {
    if (!fs.existsSync(path.join(ROOT, file))) return;
    const text = read(file);
    ok(needles.every((n) => text.indexOf(n) < 0), file + " does not contain the decoded coordinates");
  });
});

/* ==================================================================
 * 6. Pictures, without a browser
 * ================================================================== */
section("Room, boards and pictures");

check("the emblem is the emblem, and the photo at the end shows it", () => {
  const W0 = EMBLEM.W, grid = new Map();
  EMBLEM.pixels("a").forEach(([x, y, i]) => grid.set(y * W0 + x, i));
  EMBLEM.pixels("b").forEach(([x, y, i]) => grid.set(y * W0 + x, i));
  EMBLEM.pixels("spark").forEach(([x, y, i]) => grid.set(y * W0 + x, i));
  const full = EMBLEM.pixels("all");
  ok(full.length === grid.size, "both halves and the spark make the whole mark");
  full.forEach(([x, y, i]) => ok(grid.get(y * W0 + x) === i, "pixel " + x + "," + y));
  ok(EMBLEM.ROWS.simple.length === 47 && EMBLEM.ROWS.simple.every((r) => r.length === 47), "47 x 47");
  const ph = BOARDS.photo();
  const lit = EMBLEM.pixels("all", "lit");
  ok(lit.length > 1000, "the lit emblem has pixels");
  ok(lit.every(([x, y, i]) => ph.d[(7 + y) * ph.w + 7 + x] === i), "the photo carries every pixel of it, unchanged");
});

check("the room builds: everything that can be touched is in the picture", () => {
  const built = ROOM.build();
  const s = built.surf;
  ok(s.w > 250 && s.w < 320 && s.h > 180 && s.h < 240, "the picture is " + s.w + " x " + s.h);
  ROOM.HOT.forEach((h) => {
    const r = ROOM.screenRect(h.box);
    const x = r.x - s.ox, y = r.y - s.oy;
    ok(x >= -1 && y >= -1 && x + r.w <= s.w + 1 && y + r.h <= s.h + 1, h.id + " lies inside the picture");
    ok(r.w >= 3 && r.h >= 3, h.id + " has a size");
  });
  Object.keys(built.faces).forEach((k) => ok(built.faces[k].src.length > 200, "the face “" + k + "” is visible (" + built.faces[k].src.length + " pixels)"));
  ok(built.lampPx.length > 8 && built.heartPx.length > 20, "the beacon and the neon heart are there");
  [0, 1, 2, 3, 4].forEach((stage) => {
    const b = ROOM.bake(built, stage);
    ok(b.idx.length === s.w * s.h, "stage " + stage + " is lit");
    const heart = b.idx[built.heartPx[0]];
    ok(stage === 4 ? (heart === KA.C.WHITE || heart === KA.C.PINK_L) : heart === KA.C.S5, "stage " + stage + ": the heart is " + (stage === 4 ? "on" : "off"));
    ok(b.idx[built.lampPx[0]] === (stage < 3 ? KA.C.RED : KA.C.MINT), "stage " + stage + ": the beacon is " + (stage < 3 ? "red" : "mint"));
  });
  [3, 2, 1, 0].forEach((d) => {
    const a = ROOM.anchors(d);
    ok(a.vtgm.x - a.vtgm.y < a.r3mi.x - a.r3mi.y, d + " m: V-TGM stands on the left");
    ok(Math.abs((a.vtgm.x + a.vtgm.y) - (a.r3mi.x + a.r3mi.y)) < 0.01, d + " m: both stand on the line");
    [a.vtgm, a.r3mi].forEach((p) => ok(p.x > 8 && p.y > 8 && p.x < ROOM.L - 4 && p.y < ROOM.W - 4, d + " m: inside the room"));
  });
  const gap = (d) => { const a = ROOM.anchors(d); return Math.hypot(a.vtgm.x - a.r3mi.x, a.vtgm.y - a.r3mi.y); };
  ok(gap(3) > gap(2) && gap(2) > gap(1) && gap(1) > gap(0), "each metre less is nearer");
});

check("every board draws in every state, and what can be pressed lies on it", () => {
  const font = (t) => String(t).split("").every((ch) => ch === " " || ch === "?" || KA.glyphBits(ch) !== KA.glyphBits("\u2603"));
  LANGS.forEach((L) => {
    PUZZLES.ids.forEach((id) => [0, 1].forEach((round) => {
      const save = midBoard(id, round, []);
      const st = save.story;
      let guard = 0;
      for (;;) {
        const b = LOGIC.board(st);
        b.help = 3;
        const pic = BOARDS.draw(id, b, { lang: L, hint: BOARDS.hintFor(id, b) });
        ok(pic.d.length === pic.w * pic.h && pic.w <= 170 && pic.h <= 170, id + " " + round + ": a picture of " + pic.w + " x " + pic.h);
        const t = BOARDS.targets(id, b, L);
        ok(t.length >= 2, id + " " + round + ": something to press");
        t.forEach((x) => {
          ok(x.x - x.w / 2 >= -2 && x.y - x.h / 2 >= -2 && x.x + x.w / 2 <= pic.w + 2 && x.y + x.h / 2 <= pic.h + 2, id + " " + round + ": “" + x.key + "” lies on the board");
          ok(typeof x.label === "string" && x.label.length > 3, id + " " + round + ": “" + x.key + "” has a name");
          ok(x.w >= 16 && x.h >= 16, id + " " + round + ": “" + x.key + "” is big enough to hit");
        });
        const keys = t.map((x) => x.key);
        ok(new Set(keys).size === keys.length, id + " " + round + ": no two things share a key");
        const status = STORY.boards[id].status(L, b.view, STORY.boards[id]);
        ok(status.length >= 1 && status.every((x) => x.text && /^(good|bad|info)$/.test(x.tone)), id + " " + round + ": the status line says something");
        if (b.done || ++guard > 40) break;
        const a = id === "kabel" ? (() => { const s = PUZZLES.kabel.nextSwap(b.state); return { t: "swap", a: s[0], b: s[1] }; })()
          : id === "baum" ? { t: "flip", node: PUZZLES.baum.nextFlip(b.state) } : { t: "go", node: PUZZLES.weg.nextStep(b.state) };
        LOGIC.boardAct(st, a);
      }
      ok(LOGIC.board(st).done, id + " " + round + ": ends solved");
    }));
    Object.keys(STORY.boards.baum.short).forEach((k) => ok(font(STORY.boards.baum.short[k][L]) && STORY.boards.baum.short[k][L].length <= 11, "short question " + k + " (" + L + ") fits its plate"));
    Object.keys(STORY.boards.weg.places).forEach((k) => ok(font(STORY.boards.weg.places[k][L]), "place name " + k + " (" + L + ") can be written"));
  });
  Object.keys(STORY.crt).forEach((k) => STORY.crt[k].forEach((r) => ok(font(r), "screen text “" + r + "” can be written")));
  ["cross", "screw", "pick", "ok", "no", "swap", "here", "path", "done"].forEach((n) => ok(BOARDS.icon(n).d.some((v) => v !== 255), "legend sign " + n + " is drawn"));
  PUZZLES.ids.forEach((id) => STORY.boards[id].legend.forEach((g) => ok(BOARDS.icon(g.icon).d.some((v) => v !== 255), id + ": legend sign " + g.icon + " exists")));
  ok(BOARDS.page(true, true).d.some((v) => v === KA.C.PINK) && !BOARDS.page(false, false).d.some((v) => v === KA.C.PINK), "the page shows the free line only when it is free");
  {
    /* line 2 with an entry: the pencil writes letter by letter, and nothing leaves the page */
    const empty = BOARDS.page(true, false), ink = (b) => b.d.reduce((n, v, i) => n + (v !== empty.d[i] ? 1 : 0), 0);
    const pencilOnly = ink(BOARDS.page(true, false, "WALDFEE", 0));
    let last = -1, grows = true;
    for (let n = 0; n <= 7; n++) { const b = BOARDS.page(true, false, "WALDFEE", n); const c = b.d.filter((v) => v === KA.C.S5).length; if (c <= last) grows = false; last = c; }
    ok(grows, "every further letter adds ink");
    ok(pencilOnly > 0, "the pencil is on the page while it writes");
    const whole = BOARDS.page(true, false, "WALDFEE");
    ok(whole.d.join() === BOARDS.page(true, false, "WALDFEE", 7).d.join() && whole.d.join() === BOARDS.page(true, false, "WALDFEE", 99).d.join(), "no count means the whole entry");
    ["I", "WALDFEE", "MMMMMMMMMMWWWWWWWWWW", "ÄÖÜ ÄÖÜ ÄÖÜ ÄÖÜ ÄÖÜ", "R-3MI + V-TGM", "12345678901234567890"].forEach((name) => {
      const b = BOARDS.page(true, false, name);
      ok(b.w === empty.w && b.h === empty.h && b.d.length === empty.d.length, "“" + name + "”: the page keeps its size");
      let frame = true;
      for (let x = 0; x < b.w; x++) if (b.d[x] !== empty.d[x] || b.d[(b.h - 1) * b.w + x] !== empty.d[(b.h - 1) * b.w + x]) frame = false;
      for (let y = 0; y < b.h; y++) if (b.d[y * b.w] !== empty.d[y * b.w] || b.d[y * b.w + b.w - 1] !== empty.d[y * b.w + b.w - 1]) frame = false;
      ok(frame, "“" + name + "”: nothing is drawn over the frame");
      /* line 1 is not touched by anything written on line 2 */
      let line1 = true;
      for (let y = 0; y < 42; y++) for (let x = 0; x < b.w; x++) if (b.d[y * b.w + x] !== empty.d[y * b.w + x]) line1 = false;
      ok(line1, "“" + name + "”: line 1 stays as it is");
      ok(b.d.filter((v) => v === KA.C.S5).length > 4, "“" + name + "”: it is written in pencil grey");
    });
  }
  ok(BOARDS.logPortrait(true, true).d.length === 1024, "the LOG has a face of 32 x 32");
});

check("the page and its stored copy name the same files", () => {
  const html = read("index.html"), sw = read("sw.js"), game = read("js/game.js");
  const scripts = (html.match(/<script src="[^"]+"/g) || []).map((x) => x.slice(13, -1));
  const css = (html.match(/<link rel="stylesheet" href="[^"]+"/g) || []).map((x) => x.slice(29, -1));
  ok(scripts.length >= 15 && css.length === 1, "the page loads its scripts and one stylesheet");
  const marks = scripts.concat(css).map((u) => (u.split("?")[1] || ""));
  ok(marks.every((m) => /^v=\d+$/.test(m)) && new Set(marks).size === 1, "every file is asked for with the same marker, so an earlier stored release cannot answer for it (" + Array.from(new Set(marks)).join() + ")");
  const listed = (sw.match(/"\.\/[^"]*"/g) || []).map((x) => x.slice(3, -1));
  scripts.concat(css).forEach((u) => ok(listed.indexOf(u.split("?")[0]) >= 0, u.split("?")[0] + " is kept for offline use"));
  listed.filter((u) => /\.js$/.test(u)).forEach((u) => ok(scripts.some((sx) => sx.split("?")[0] === u), u + " is still loaded by the page"));
  ok(/ignoreSearch:\s*true/.test(sw), "the stored copy answers whatever marker the page adds");
  ok(/const CACHE = "liebe-auf-den-ersten-log-v\d+"/.test(sw), "the stored copy has a version number to raise");
  ok(/controllerchange/.test(game) && /location\.reload\(\)/.test(game), "a page that is open when a newer copy takes over loads itself again");
  scripts.forEach((u) => ok(fs.existsSync(path.join(ROOT, u.split("?")[0])), u.split("?")[0] + " exists"));
});

/* ================================================================== */
process.stdout.write("\n" + passed + " checks passed, " + failed + " failed\n");
if (failed) {
  const show = process.env.ALL ? failures.length : 40;
  process.stdout.write("\n" + failures.slice(0, show).map((f) => "  - " + f).join("\n") + "\n");
  if (failures.length > show) process.stdout.write("  … and " + (failures.length - show) + " more (ALL=1 shows them)\n");
  process.exit(1);
}
