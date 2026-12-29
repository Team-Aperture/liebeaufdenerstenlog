/* =====================================================================
 * game.js — the page: what is shown, what can be pressed, what is kept.
 *
 * logic.js decides what happens, story.js says it, stage.js and
 * boards.js draw it. This file wires them to the document: the
 * typewriter, the buttons, pointer and keyboard, sound, language, the
 * board panel, the menu, the target data and the title screen.
 *
 * Everything on screen follows from the save. `render()` can be called
 * at any time and shows the same thing again.
 * ===================================================================== */
"use strict";

(function () {
  const $ = (id) => document.getElementById(id);
  const K = PROGRESS.KEYS;
  const C = KA.C, PAL = KA.PALETTE_U32;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ------------------------------------------------------------------
   * Storage that never throws
   * ------------------------------------------------------------------ */
  let storageOk = true;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { storageOk = false; return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (_) { storageOk = false; return false; } }
  };

  /* one flag that only has to live until the page has loaded itself again */
  const RESUME = "liebe-auf-den-ersten-log/resume";
  const session = {
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) { /* the history entry carries it as well, see below */ } },
    take(k) { try { const v = sessionStorage.getItem(k); sessionStorage.removeItem(k); return v; } catch (_) { return null; } }
  };

  /* When the page loads itself again after an update, the game in progress goes along in
   * the history entry, which a reload keeps. Storage is not enough for that: some in-app
   * browsers have none, and a full one silently stops taking the save. What was carried is
   * taken out again at once, so nothing is left lying in the entry. */
  const CARRY = "liebe-auf-den-ersten-log/carry";
  const carried = (() => {
    try {
      const state = history.state, c = state && state[CARRY];
      if (!c) return null;
      history.replaceState(null, "");
      const o = JSON.parse(c.save);
      return o && o.v === 5 ? { save: c.save, resume: !!c.resume } : null;
    } catch (_) { return null; }
  })();
  function carryOverReload(inGame) {
    try { history.replaceState({ [CARRY]: { save: JSON.stringify(save), resume: !!inGame } }, ""); } catch (_) { /* then what is stored has to do */ }
  }
  const flagged = session.take(RESUME) === "1";
  const resumeAfterUpdate = flagged || !!(carried && carried.resume);

  const navLang = (navigator.language || "de").toLowerCase().indexOf("de") === 0 ? "de" : "en";
  /* what was carried is this page's own state at the moment it loaded itself again: never older than what is stored */
  const stored5 = store.get(K.v5);
  const loaded = PROGRESS.load(carried ? carried.save : stored5, store.get(K.v4), store.get(K.v3), navLang);
  let save = loaded.save;
  if (loaded.backupCorrupt) store.set(K.corrupt, loaded.backupCorrupt);
  save.line2 = BOARDS.cleanName(save.line2);          /* only what the page can show */

  function persist() {
    PROGRESS.sync(save);
    store.set(K.v5, JSON.stringify(save));
  }
  if (carried) persist();                             /* written down again, if it can be by now */

  const ui = () => STORY.ui[save.lang];
  const tr = (pair) => (pair ? pair[save.lang] : "");
  const st = () => save.story;
  const sfx = (name, arg) => AUDIO.play(name, arg);

  const SYS_REDUCED = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const reduced = () => save.motion === "less" || (save.motion == null && SYS_REDUCED);

  /* ------------------------------------------------------------------
   * State that is not saved
   * ------------------------------------------------------------------ */
  let screen = "title";            // title | game
  let modal = null;                // null | menu | protocol | reward
  let rewardFrom = "game";
  let stage = null;
  let cur = null;                  // LOGIC.current(st())
  let clock = 0;
  let showAll = false;
  let hoverId = null, focusId = null;
  let remarks = [];                // what was last said on the open board
  let lastKeyboard = false, gameKey = false;
  let stageCss = 1, stageCrop = { x: 0, y: 0 };

  /* ------------------------------------------------------------------
   * Pixel buffers on canvases
   * ------------------------------------------------------------------ */
  function blit(canvas, w, h, data, bg) {
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(w, h);
    const out = new Uint32Array(img.data.buffer);
    for (let i = 0; i < data.length; i++) out[i] = data[i] === 255 ? (bg == null ? 0 : PAL[bg]) : PAL[data[i]];
    ctx.putImageData(img, 0, 0);
  }

  /** Size a pixel canvas so that one of its pixels is a whole number of device pixels. */
  function fitCanvas(canvas, w, h, availW, availH, maxScale) {
    const dpr = window.devicePixelRatio || 1;
    let s = Math.floor(Math.min((availW * dpr) / w, (availH * dpr) / h));
    s = Math.max(1, Math.min(s, Math.round((maxScale || 8) * dpr)));
    const css = s / dpr;
    canvas.style.width = (w * css) + "px";
    canvas.style.height = (h * css) + "px";
    return css;
  }

  const sprites = { r3mi: null, vtgm: null };
  const sprite = (who) => sprites[who] || (sprites[who] = ACTORS[who]());

  function drawPortrait(canvas, who, mood) {
    let data, bg = C.S2;
    if (who === "r3mi" || who === "vtgm") {
      const S = sprite(who);
      data = S.portraits[mood] || S.portraits.neutral;
      bg = who === "r3mi" ? C.G0 : C.BR0;
    } else if (who === "log") {
      const lit = LOGIC.lightStage(st()) >= 3;
      data = BOARDS.logPortrait(lit, reduced() || Math.floor(clock * 2) % 2 === 0).d;
      bg = C.S1;
    } else {
      /* a stage direction: a sheet of paper */
      const b = BOARDS.buf(32, 32, 255);
      for (let y = 6; y < 27; y++) for (let x = 8; x < 24; x++) b.d[y * 32 + x] = C.WHITE;
      for (let i = 0; i < 5; i++) for (let x = 11; x < 21 - (i % 3) * 3; x++) b.d[(10 + i * 3) * 32 + x] = C.S8;
      data = b.d; bg = C.S2;
    }
    blit(canvas, 32, 32, data, bg);
  }

  /* ------------------------------------------------------------------
   * The stage
   * ------------------------------------------------------------------ */
  function ensureStage() {
    if (stage) return stage;
    stage = STAGE.create($("stage"));
    stage.prebake((fn) => setTimeout(fn, 180));
    return stage;
  }

  let faceCache = {}, faceCount = 0;
  function cached(key, make) {
    if (faceCache[key]) return faceCache[key];
    if (++faceCount > 240) { faceCache = {}; faceCount = 1; }
    return (faceCache[key] = make());
  }

  /** The small twins of the boards on the walls, as they are right now. */
  function faces() {
    const s = st(), F = stage.faces, out = {};
    const P = PUZZLES;
    /* the LOG's screen: live numbers while a measurement runs */
    let rows = (STORY.crt[s.crt] || STORY.crt.idle).slice();
    const live = (id) => { const b = s.boards[id]; return b.st && b.round === 1 ? P.get(id).view(b.st) : null; };
    if (s.crt === "m1") { const v = live("kabel"); if (v) rows[2] = String(v.count); }
    if (s.crt === "m3") { const v = live("weg"); if (v) rows[2] = String(v.left); }
    const talking = cur && cur.kind === "line" && cur.line.who === "log";
    const cursor = talking && (reduced() || Math.floor(clock * 3) % 2 === 0);
    out.crt = cached("crt:" + rows.join("|") + ":" + (cursor ? 1 : 0), () => BOARDS.crtFace(F.crt.w, F.crt.h, rows, cursor));

    const past = (id) => s.beat > STORY.beats.findIndex((x) => x.puzzle === id);
    /* patch panel */
    {
      const b = s.boards.kabel;
      const r = past("kabel") ? 1 : (b.st ? b.round : 1);
      const at = past("kabel") ? P.kabel.goal(1) : (b.st ? b.st.at : P.kabel.rounds[1].start);
      out.panel = cached("panel:" + r + ":" + at.join(","), () => BOARDS.panelFace(F.panel.w, F.panel.h, r, at));
    }
    /* chart */
    {
      const b = s.boards.baum;
      const R = P.baum.rounds[1];
      let ja = R.start, r = 1;
      if (past("baum")) { ja = {}; R.nodes.forEach((n) => { ja[n.id] = n.yes; }); }
      else if (b.st && b.round === 1) ja = b.st.ja;
      out.chart = cached("chart:" + r + ":" + Object.keys(ja).map((k) => ja[k]).join(""), () => BOARDS.chartFace(F.chart.w, F.chart.h, r, ja));
    }
    /* site plan */
    {
      const b = s.boards.weg;
      let trail = [];
      if (past("weg")) trail = fullWalk();
      else if (b.st && b.round === 1) trail = b.st.trail;
      out.map = cached("map:" + trail.join(">"), () => BOARDS.mapFace(F.map.w, F.map.h, 1, trail));
    }
    return out;
  }

  let walkCache = null;
  /** One complete round, for the plan on the wall once the measurement is done. */
  function fullWalk() {
    if (walkCache) return walkCache;
    const w = PUZZLES.weg, s = w.fresh(1);
    let n, guard = 0;
    while ((n = w.nextStep(s)) && guard++ < 40) w.act(s, { t: "go", node: n });
    return (walkCache = s.trail.slice());
  }

  function hotList() {
    if (!cur || cur.kind !== "room" || modal) return [];
    return LOGIC.hot(st());
  }

  function pushView() {
    if (!stage) return;
    const s = st();
    const line = cur && cur.kind === "line" ? cur.line : null;
    stage.set({
      light: LOGIC.lightStage(s), dist: s.dist, act: s.act,
      speaker: line ? line.who : null, talking: typing,
      faces: faces(), hot: hotList(), focus: focusId || hoverId, showAll: showAll,
      reduced: reduced(), tea: s.tea, room: !!cur && cur.kind === "room" && !modal
    });
  }

  /* ------------------------------------------------------------------
   * Layout: whole device pixels per game pixel, whatever the screen
   * ------------------------------------------------------------------ */
  function layout() {
    const wide = window.innerWidth >= 860 || window.innerWidth > window.innerHeight * 1.15;
    document.body.classList.toggle("wide", wide);
    if (screen === "title") {
      const card = document.querySelector(".title-card");
      const w = Math.min(card.clientWidth || window.innerWidth, wide ? Math.max(320, window.innerWidth * 0.5) : 720);
      fitCanvas($("titleCanvas"), 320, 180, w, wide ? window.innerHeight - 32 : window.innerHeight * 0.5, 4);
      return;
    }
    if (!stage) return;
    const play = $("play");
    const dpr = window.devicePixelRatio || 1;
    const goalH = $("goal").offsetHeight || 40;
    const availW = wide ? Math.max(200, play.clientWidth - Math.max(300, Math.min(460, play.clientWidth * 0.36))) : play.clientWidth;
    const availH = wide ? play.clientHeight - goalH - 8 : Math.max(170, play.clientHeight - goalH - 200);
    /* the outer few pixels of the room are wall edge: give them up if that buys a larger scale */
    let best = null;
    [[0, 0], [6, 0], [0, 4], [6, 4]].forEach(([cx, cy]) => {
      const vw = stage.w - 2 * cx, vh = stage.h - 2 * cy;
      const s = Math.floor(Math.min((availW * dpr) / vw, (availH * dpr) / vh));
      if (!best || s > best.s) best = { s: s, cx: cx, cy: cy, vw: vw, vh: vh };
    });
    const s = Math.max(1, best.s);
    stageCss = s / dpr;
    stageCrop = { x: best.cx, y: best.cy };
    const frame = $("stageFrame"), cv = $("stage");
    frame.style.width = (best.vw * stageCss) + "px";
    frame.style.height = (best.vh * stageCss) + "px";
    cv.style.width = (stage.w * stageCss) + "px";
    cv.style.height = (stage.h * stageCss) + "px";
    cv.style.left = (-best.cx * stageCss) + "px";
    cv.style.top = (-best.cy * stageCss) + "px";
    $("goal").style.maxWidth = wide ? (best.vw * stageCss) + "px" : "";
    placeHot();
    layoutCard();
    if (st().open) layoutBoard();
    if (modal === "reward") fitRewardPage();       /* not rebuilt: the keyboard coming up is a resize, too */
  }

  /* ------------------------------------------------------------------
   * Things in the room: real buttons over the picture
   * ------------------------------------------------------------------ */
  function nameOf(id) { return ui().names[id] || id; }

  function buildHot() {
    const layer = $("hotLayer");
    const list = hotList();
    const key = list.map((h) => h.id + (h.target ? "!" : "") + (h.fresh ? "*" : "")).join(",") + "|" + save.lang;
    layer.classList.toggle("show-all", showAll);
    if (layer.dataset.key === key) { placeHot(); return; }
    layer.dataset.key = key;
    layer.replaceChildren();
    /* the thing that moves the story on comes first for the keyboard */
    list.slice().sort((a, b) => (b.target ? 1 : 0) - (a.target ? 1 : 0)).forEach((h) => {
      const b = el("button", "hot" + (h.target ? " target" : "") + (h.fresh ? " fresh" : ""));
      b.type = "button";
      b.dataset.id = h.id;
      b.setAttribute("aria-label", nameOf(h.id) + (h.target ? " (" + ui().goal.toLowerCase() + ")" : ""));
      b.appendChild(el("span", "hot-label", nameOf(h.id)));
      b.addEventListener("click", () => tapThing(h.id));
      b.addEventListener("focus", () => { focusId = h.id; pushView(); placeHot(); });
      b.addEventListener("blur", () => { if (focusId === h.id) { focusId = null; pushView(); placeHot(); } });
      layer.appendChild(b);
    });
    placeHot();
  }

  function placeHot() {
    if (!stage) return;
    const layer = $("hotLayer");
    const fw = parseFloat($("stageFrame").style.width) || 0;
    Array.prototype.forEach.call(layer.children, (b) => {
      const r = stage.rect(b.dataset.id);
      if (!r) return;
      const x = (r.x - stageCrop.x) * stageCss, y = (r.y - stageCrop.y) * stageCss;
      b.style.left = x + "px"; b.style.top = y + "px";
      b.style.width = Math.max(8, r.w * stageCss) + "px"; b.style.height = Math.max(8, r.h * stageCss) + "px";
      b.classList.toggle("on", b.dataset.id === (focusId || hoverId));
      /* keep the name inside the picture */
      b.classList.toggle("flip", x + r.w * stageCss / 2 > fw * 0.68);
    });
  }

  function stagePoint(e) {
    const r = $("stage").getBoundingClientRect();
    return { x: (e.clientX - r.left) / stageCss, y: (e.clientY - r.top) / stageCss };
  }

  function tapThing(id) {
    if (!cur || cur.kind !== "room" || modal) return;
    const before = st().open;
    if (!LOGIC.tap(st(), id)) return;
    sfx("blip");
    hoverId = null;
    if (st().open && st().open !== before) openBoardFx();
    persist();
    render();
  }

  /* ------------------------------------------------------------------
   * Typewriter
   * ------------------------------------------------------------------ */
  let fullText = "", shown = 0, typing = false, typeTick = 0, shownKey = null, typeSpeed = 48;

  function say(key, text, sub, speed) {
    const again = key === shownKey;
    shownKey = key;
    fullText = text;
    typeSpeed = speed || 48;
    typing = !reduced() && !again;
    shown = typing ? 0 : text.length;
    $("lineText").textContent = typing ? "" : text;
    $("lineSub").textContent = sub || "";
    $("lineSub").hidden = !sub;
    if (!typing) finishTyping(true);
  }

  function tickTypewriter(dt) {
    if (!typing) return;
    const before = Math.floor(shown);
    shown = Math.min(fullText.length, shown + dt * typeSpeed);
    const now = Math.floor(shown);
    if (now !== before) {
      $("lineText").textContent = fullText.slice(0, now);
      typeTick += now - before;
      if (typeTick >= 3) { typeTick = 0; sfx("type"); }
    }
    if (shown >= fullText.length) finishTyping();
  }

  function finishTyping(force) {
    if (!typing && !force) return;
    typing = false;
    shown = fullText.length;
    $("lineText").textContent = fullText;
    const n = $("choices").querySelector("[data-primary]");
    if (n) n.classList.remove("waiting");
    pushView();
  }

  /* ------------------------------------------------------------------
   * Buttons under the text
   * ------------------------------------------------------------------ */
  /* Buttons only take pointer clicks a moment after they appear, so the
   * tap that finished a line can never also pick what comes next. */
  let guardUntil = 0, armedFor = null;
  const box = () => $("choices");

  function clearChoices() { box().replaceChildren(); $("prompt").hidden = true; $("things").hidden = true; $("things").replaceChildren(); }

  function addChoice(label, onClick, o) {
    const opts = o || {};
    const b = el("button", "choice" + (opts.cls ? " " + opts.cls : ""));
    b.type = "button";
    if (opts.key != null) {
      b.dataset.key = String(opts.key);
      const k = el("span", "key", String(opts.key));
      k.setAttribute("aria-hidden", "true");
      b.appendChild(k);
    }
    b.appendChild(el("span", "label", label));
    if (opts.primary) b.dataset.primary = "1";
    if (opts.pressed != null) b.setAttribute("aria-pressed", String(!!opts.pressed));
    b.addEventListener("click", (e) => {
      if (e.detail > 0 && performance.now() < guardUntil) { e.preventDefault(); return; }
      onClick();
    });
    box().appendChild(b);
    return b;
  }

  function armChoices(ctx) {
    if (ctx == null || ctx !== armedFor) guardUntil = performance.now() + 220;
    armedFor = ctx == null ? null : ctx;
    if (lastKeyboard && !modal && !st().open) {
      const a = document.activeElement;
      if (box().contains(a)) return;
      if (!a || a === document.body || !document.contains(a) || !a.offsetParent || gameKey) focusPrimary();
    }
  }

  function focusPrimary() {
    if (box().contains(document.activeElement)) return;
    const p = box().querySelector("[data-primary]:not([disabled])") || box().querySelector("button:not([disabled])");
    (p || $("dialogue")).focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------
   * What a line says, in which language
   * ------------------------------------------------------------------ */
  function fill(text) {
    const r = LOGIC.redCount(st());
    const n = (v) => (save.lang === "de" ? String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".") : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ","));
    return text.replace("{n}", n(r.n)).replace("{m}", n(r.m)).replace("{name}", () => save.line2 || "");
  }

  /** { main, sub, mainLang, subLang, plain }: the two units keep their own language. */
  function spoken(line) {
    const c = STORY.cast[line.who];
    const L = save.lang;
    if (c.speaks && c.speaks !== L) {
      return { main: fill(line.text[c.speaks]), sub: fill(line.text[L]), mainLang: c.speaks, subLang: L, plain: fill(line.text[L]) };
    }
    return { main: fill(line.text[c.speaks || L]), sub: null, mainLang: c.speaks || L, subLang: null, plain: fill(line.text[L]) };
  }

  const CUES = { boot: "boot", ok: "ok", nope: "nope", relay: "relay", slide: "slide", paper: "paper", unlock: "neon", stamp: "stamp",
    whoosh: "whoosh", spark: "spark", card: "card", final: "motif" };
  let lastFxKey = null;

  function lineEffects(line, key) {
    if (key === lastFxKey) return;
    lastFxKey = key;
    if (line.cue && CUES[line.cue]) sfx(CUES[line.cue]);
    if (line.fx === "tea" || line.fx === "spark") stage.fx(line.fx);
  }

  /* ------------------------------------------------------------------
   * Rendering
   * ------------------------------------------------------------------ */
  function setSpeaker(who, mood, label) {
    const c = STORY.cast[who] || STORY.cast.note;
    const name = label != null ? label : tr(c.name);
    $("speaker").textContent = name;
    $("speaker").style.color = c.tint;
    $("speaker").hidden = !name;
    $("portrait").dataset.who = who;
    $("portrait").dataset.mood = mood || "";
    drawPortrait($("portrait"), who, mood);
    $("dialogue").dataset.who = who;
  }

  function musicFor() {
    if (screen === "title") return "title";
    const s = st();
    if (s.finished) return "final";
    return LOGIC.chapter(s) >= 4 ? "form" : "archive";
  }

  function render() {
    const u = ui();
    applyStaticText();
    if (screen === "title") return;
    const s = st();
    cur = LOGIC.current(s);
    AUDIO.music(musicFor());

    const narrow = window.innerWidth < 560;
    $("hudStatus").textContent = s.finished ? (narrow ? u.statusFreeShort : u.statusFree) : (narrow ? u.statusShort(s.dist) : u.status(s.dist));
    $("coordsBtn").hidden = !PROGRESS.canReveal(save);
    $("chapterTag").textContent = u.chapter[LOGIC.chapter(s)] || "";

    /* the goal line */
    const g = LOGIC.goal(s);
    const showGoal = !!g && (cur.kind === "room" || cur.kind === "board");
    $("goalTag").textContent = u.goal;
    $("goalText").textContent = g ? tr(g) : "";
    $("goal").classList.toggle("quiet", !showGoal);

    clearChoices();
    $("hint").textContent = "";
    $("dialogue").classList.remove("room");
    $("stage").setAttribute("aria-label", u.stageLabel);

    if (cur.kind === "line") renderLine();
    else if (cur.kind === "choice") renderChoice();
    else renderRoom();

    renderCard();
    renderBoardPanel();
    renderModal();
    pushView();
    buildHot();
    const anyPanel = !!(modal || s.open);
    $("play").inert = anyPanel;
    document.querySelector(".hud").inert = anyPanel;
  }

  function renderLine() {
    const u = ui(), line = cur.line, key = cur.key + ":" + save.lang;
    const sp = spoken(line);
    setSpeaker(line.who, line.mood);
    $("lineText").lang = sp.mainLang;
    $("lineSub").lang = sp.subLang || save.lang;
    $("lineText").classList.toggle("caps", line.who === "log");
    $("lineText").classList.toggle("note", line.who === "note");
    say(key, sp.main, sp.sub, line.who === "log" ? 70 : 46);
    $("srLive").textContent = (tr(STORY.cast[line.who].name) ? tr(STORY.cast[line.who].name) + ": " : "") + sp.plain;
    lineEffects(line, cur.key);
    const b = addChoice(u.next, next, { primary: true, cls: "next" });
    if (typing) b.classList.add("waiting");
    $("hint").textContent = lastKeyboard ? u.hintKeys : u.hintTouch;
    armChoices("line");
  }

  function renderChoice() {
    const ch = cur.choice;
    shownKey = null;
    setSpeaker("note", null, ui().say);
    $("lineText").classList.remove("caps");
    $("lineText").classList.add("note");
    $("lineText").lang = save.lang;
    $("lineText").textContent = tr(ch.prompt);
    $("lineSub").hidden = true;
    typing = false;
    $("srLive").textContent = tr(ch.prompt);
    ch.options.forEach((o, i) => addChoice(tr(o.label), () => choose(o.id), { key: i + 1, primary: i === 0 }));
    armChoices("choice:" + ch.choice + ":" + st().beat);
  }

  function renderRoom() {
    const u = ui(), s = st();
    shownKey = null;
    typing = false;
    $("dialogue").classList.add("room");
    setSpeaker("log", null, u.roomTitle);
    $("lineText").classList.remove("caps", "note");
    $("lineText").lang = save.lang;
    $("lineText").textContent = cur.free ? u.roomFree : u.roomText;
    $("lineSub").hidden = true;
    $("srLive").textContent = (cur.goal ? tr(cur.goal) + " " : "") + u.roomText;
    if (cur.target) {
      const beat = STORY.beats[s.beat];
      const label = (beat.puzzle ? u.backTo : u.lookAt) + " " + nameOf(cur.target);
      addChoice(label, () => tapThing(cur.target), { key: 1, primary: true, cls: "go" });
    } else if (PROGRESS.canReveal(save)) {
      addChoice(u.openCoords, () => openReward("game"), { key: 1, primary: true, cls: "go" });
    }
    addChoice(showAll ? u.showAllOff : u.showAll, () => { showAll = !showAll; render(); }, { key: 2, pressed: showAll, cls: "quiet" });
    /* everything in the room by name: nothing has to be found by tapping around */
    if (showAll) {
      const things = $("things");
      things.hidden = false;
      things.setAttribute("aria-label", u.showAll);
      things.replaceChildren.apply(things, LOGIC.hot(s).slice().sort((a, b) => (b.target ? 1 : 0) - (a.target ? 1 : 0)).map((h) => {
        const b = el("button", "chip" + (h.target ? " target" : "") + (h.fresh ? " fresh" : ""), nameOf(h.id));
        b.type = "button";
        b.dataset.id = h.id;
        b.addEventListener("click", () => tapThing(h.id));
        b.addEventListener("focus", () => { focusId = h.id; pushView(); placeHot(); });
        b.addEventListener("blur", () => { if (focusId === h.id) { focusId = null; pushView(); placeHot(); } });
        return b;
      }));
    }
    $("hint").textContent = u.roomHint;
    armChoices("room:" + s.beat);
  }

  /* ---------------- story steps ---------------- */
  function next() {
    if (typing) { finishTyping(); return; }
    if (!cur || cur.kind !== "line") return;
    LOGIC.advance(st());
    sfx("blip");
    afterStep();
  }

  function choose(id) {
    if (!LOGIC.choose(st(), id)) return;
    sfx("select");
    afterStep();
  }

  function afterStep() {
    const s = st();
    if (s.finished && !save.everFinished) { persist(); render(); openReward("game"); return; }
    persist();
    render();
  }

  /* ------------------------------------------------------------------
   * The page from the tin, and the photo
   * ------------------------------------------------------------------ */
  let cardKind = null, cardBuf = null;

  function renderCard() {
    const s = st(), u = ui();
    const kind = s.photo ? "photo" : s.page ? "page" : null;
    const fig = $("card");
    fig.hidden = !kind || !!modal;
    if (!kind) { cardKind = null; return; }
    if (kind !== cardKind) {
      cardKind = kind;
      cardBuf = kind === "photo" ? BOARDS.photo() : BOARDS.page(false, false);
      BOARDS.toCanvas($("cardCanvas"), cardBuf);
    }
    $("cardCanvas").setAttribute("aria-label", kind === "photo" ? u.cardPhotoAlt : u.cardPageAlt);
    $("cardCaption").textContent = kind === "photo" ? u.cardPhoto : u.cardPage;
    layoutCard();
  }

  function layoutCard() {
    if (!cardBuf || $("card").hidden) return;
    const f = $("stageFrame");
    fitCanvas($("cardCanvas"), cardBuf.w, cardBuf.h, f.clientWidth * 0.86, f.clientHeight * 0.66, 5);
  }

  /* ------------------------------------------------------------------
   * A board
   * ------------------------------------------------------------------ */
  let boardKey = null;

  function openBoardFx() {
    remarks = LOGIC.boardGreet(st());
    boardKey = null;
  }

  function remarkRow(line) {
    const row = el("div", "remark");
    const c = STORY.cast[line.who];
    const cv = el("canvas", "remark-face");
    cv.width = 32; cv.height = 32;
    cv.setAttribute("aria-hidden", "true");
    drawPortrait(cv, line.who, line.mood);
    row.appendChild(cv);
    const body = el("div", "remark-body");
    const sp = spoken(line);
    const name = el("p", "remark-name", tr(c.name));
    name.style.color = c.tint;
    body.appendChild(name);
    const main = el("p", "remark-text" + (line.who === "log" ? " caps" : ""), sp.main);
    main.lang = sp.mainLang;
    body.appendChild(main);
    if (sp.sub) { const sub = el("p", "remark-sub", sp.sub); sub.lang = sp.subLang; body.appendChild(sub); }
    row.appendChild(body);
    return row;
  }

  function renderBoardPanel() {
    const s = st(), u = ui();
    const panel = $("boardPanel");
    const b = LOGIC.board(s);
    panel.hidden = !b || !!modal;
    if (!b) { boardKey = null; return; }
    const T = b.text, R = T.rounds[b.round], L = save.lang, v = b.view;
    const fresh = boardKey !== b.id + ":" + b.round;
    if (fresh) {
      boardKey = b.id + ":" + b.round;
      if (!remarks.length) remarks = LOGIC.boardGreet(s);
    }

    $("boardRound").textContent = b.round === 0 ? u.pPractice : u.pReal + " " + (LOGIC.BOARD_IDS.indexOf(b.id) + 1);
    $("boardRound").classList.toggle("practice", b.round === 0);
    $("boardTitle").textContent = tr(R.title);
    $("boardClose").textContent = u.pClose;
    $("bGoalH").textContent = u.pGoal;
    $("bGoal").textContent = tr(R.goal);
    $("bStepsH").textContent = u.pSteps;
    $("bSteps").replaceChildren.apply($("bSteps"), R.steps.map((t) => el("li", null, tr(t))));
    $("bLegendH").textContent = u.pLegend;
    $("bLegend").replaceChildren.apply($("bLegend"), T.legend.map((g) => {
      const li = el("li");
      const cv = el("canvas", "legend-icon");
      cv.setAttribute("aria-hidden", "true");
      BOARDS.toCanvas(cv, BOARDS.icon(g.icon));
      li.append(cv, el("span", null, tr(g.text)));
      return li;
    }));

    /* help: the stages read so far stay on screen */
    $("bHelpBox").hidden = b.help === 0;
    $("bHelpH").textContent = u.pHelpTitle + " " + u.pHelpOf(b.help);
    $("bHelp").replaceChildren.apply($("bHelp"), R.help.slice(0, b.help).map((t) => el("li", null, tr(t))));
    $("boardHelp").textContent = b.help >= 3 ? u.pHelpNone : u.pHelp + " · " + u.pHelpOf(b.help);
    $("boardHelp").disabled = b.help >= 3 || b.done;
    $("boardUndo").textContent = u.pUndo;
    $("boardUndo").disabled = !v.canUndo || b.done;
    $("boardReset").textContent = u.pReset;
    $("boardReset").disabled = !v.canUndo || b.done;
    $("boardNext").hidden = !b.done;
    $("boardNext").textContent = b.round === 0 ? u.pNext : u.pDone;

    /* what is right and what is wrong, right now */
    const lines = b.done ? [{ tone: "good", text: u.pSolved }].concat(T.status(L, v, T).filter((x) => x.tone === "good" && x.text !== u.pSolved))
                         : T.status(L, v, T);
    $("boardStatus").replaceChildren.apply($("boardStatus"), lines.map((x) => {
      const li = el("li", x.tone, x.text);
      if (x.tone !== "info") li.appendChild(el("span", "sr-only", " (" + (x.tone === "good" ? u.right2 : u.wrong2) + ")"));
      return li;
    }));

    /* the chart: every question in full, and the answers of whoever was sent */
    const extra = $("bExtraBox");
    extra.hidden = b.id !== "baum";
    if (b.id === "baum") {
      const run = v.sent ? v.runs.find((r) => r.subject === v.sent) : null;
      $("bExtraH").textContent = run ? u.pWayOf(T.subjects[run.subject][L]) : u.pQuestions;
      $("bExtra").replaceChildren.apply($("bExtra"), v.round.nodes.map((n) => {
        const li = el("li");
        li.appendChild(el("span", "q", T.questions[n.key][L]));
        const step = run && run.path.find((p) => p.node === n.id);
        if (step) {
          const a = el("span", "a " + (step.answer ? "yes" : "no"), (step.answer ? T.ja[L] : T.nein[L]) + " → " +
            (step.side === "L" ? u.left : u.right));
          li.appendChild(a);
        }
        return li;
      }));
      if (run) $("bExtra").appendChild(el("li", "end " + (run.ok ? "good" : "bad"),
        u.pArrives(T.subjects[run.subject][L], T.leaves[run.leaf][L]) + " (" + (run.ok ? u.right2 : u.wrong2) + ")"));
    }

    /* what was just said */
    const said = b.done ? R.solved : remarks;
    $("boardRemarks").replaceChildren.apply($("boardRemarks"), (said || []).map(remarkRow));

    /* the board itself */
    const hint = BOARDS.hintFor(b.id, b);
    const pic = BOARDS.draw(b.id, b, { lang: L, hint: hint });
    const cv = $("boardCanvas");
    BOARDS.toCanvas(cv, pic);
    cv.setAttribute("aria-label", tr(T.name) + ". " + lines.map((x) => x.text).join(" "));
    cv.dataset.w = pic.w; cv.dataset.h = pic.h;
    const layer = $("boardTargets");
    const keep = document.activeElement && layer.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    layer.replaceChildren.apply(layer, BOARDS.targets(b.id, b, L).map((t) => {
      const btn = el("button", "target" + (t.pressed ? " pressed" : "") + (t.current ? " current" : ""));
      btn.type = "button";
      btn.dataset.key = t.key;
      btn.setAttribute("aria-label", t.label);
      btn.title = t.label;
      if (t.pressed != null) btn.setAttribute("aria-pressed", String(!!t.pressed));
      if (t.disabled || b.done) btn.setAttribute("aria-disabled", "true");
      btn.style.left = ((t.x - t.w / 2) / pic.w * 100) + "%";
      btn.style.top = ((t.y - t.h / 2) / pic.h * 100) + "%";
      btn.style.width = (t.w / pic.w * 100) + "%";
      btn.style.height = (t.h / pic.h * 100) + "%";
      btn.addEventListener("click", () => { if (!t.disabled && !b.done) boardAct(t.action); });
      return btn;
    }));
    if (keep) { const again = layer.querySelector('[data-key="' + keep + '"]'); if (again) again.focus({ preventScroll: true }); }
    layoutBoard();
    if (fresh) {
      $("boardPanel").scrollTop = 0;
      if (lastKeyboard) { const f = layer.querySelector("button:not([aria-disabled])"); (f || $("boardClose")).focus({ preventScroll: true }); }
    }
  }

  function layoutBoard() {
    const cv = $("boardCanvas");
    const w = +cv.dataset.w, h = +cv.dataset.h;
    if (!w) return;
    const panel = $("boardPanel");
    const wide = document.body.classList.contains("wide");
    const availW = wide ? Math.max(240, panel.clientWidth * 0.56 - 32) : panel.clientWidth - 24;
    /* on a low, wide screen (a phone on its side) the board gets the whole height; the rest scrolls */
    const availH = wide ? Math.max(200, window.innerHeight - (window.innerHeight < 560 ? 96 : 210)) : Math.max(220, window.innerHeight * 0.62);
    const css = fitCanvas(cv, w, h, availW, availH, 5);
    const f = $("boardFrame");
    f.style.width = (w * css) + "px";
    f.style.height = (h * css) + "px";
  }

  const BOARD_SFX = { kabel: "plug", baum: "flip", weg: "step" };

  function boardAct(action) {
    const s = st(), id = s.open;
    if (!id) return;
    const r = LOGIC.boardAct(s, action);
    if (!r.changed) { sfx("deny"); return; }
    if (r.barks.length) remarks = r.barks;
    else if (action.t === "reset") remarks = [];
    sfx(r.solved ? "solved" : action.t === "undo" || action.t === "reset" ? "paper" : action.t === "send" ? "blip" : BOARD_SFX[id]);
    persist();
    render();
    if (r.solved) {
      /* the way on must not hide below the board */
      $("boardNext").scrollIntoView({ block: "nearest" });
      if (lastKeyboard) $("boardNext").focus({ preventScroll: true });
    }
  }

  function boardHelp() {
    const r = LOGIC.boardHelp(st());
    if (r.bark) remarks = [r.bark];
    sfx("page");
    persist();
    render();
  }

  function boardNext() {
    const s = st();
    const id = s.open;
    if (!LOGIC.boardNext(s)) return;
    remarks = [];
    boardKey = null;
    sfx("select");
    if (s.open === id) remarks = LOGIC.boardGreet(s);
    persist();
    render();
    if (!s.open) $("dialogue").focus({ preventScroll: true });
  }

  function boardClose() {
    if (!LOGIC.boardClose(st())) return;
    remarks = [];
    boardKey = null;
    sfx("paper");
    persist();
    render();
    focusPrimary();
  }

  /* ------------------------------------------------------------------
   * Panels over the game: menu, record, target data
   * ------------------------------------------------------------------ */
  function renderModal() {
    const u = ui();
    $("menu").hidden = modal !== "menu";
    $("protocol").hidden = modal !== "protocol";
    $("reward").hidden = modal !== "reward";
    if (modal === "menu") {
      $("menuTitle").textContent = u.menuTitle;
      $("menuContinue").textContent = u.menuContinue;
      $("menuProtocol").textContent = u.protocol;
      $("menuSound").textContent = u.sound + ": " + (save.sound ? u.on : u.off);
      $("menuSound").setAttribute("aria-pressed", String(save.sound));
      $("menuMotion").textContent = u.motion + ": " + (reduced() ? u.motionLess : u.motionFull);
      $("menuMotion").setAttribute("aria-pressed", String(reduced()));
      $("menuLang").textContent = u.langFull + " → " + u.lang;
      $("menuLang").setAttribute("aria-label", u.langName);
      $("menuReplay").textContent = u.replay;
      $("menuTitleBtn").textContent = u.toTitle;
      $("menuNote").textContent = (storageOk ? u.saved : u.noStorage) + " " + u.offlineReady;
    }
    if (modal === "protocol") {
      const s = st();
      $("protocolTitle").textContent = u.protocolTitle;
      $("protocolClose").textContent = u.close;
      $("protocolHint").textContent = u.protocolHint;
      const items = s.rec.map((k) => el("li", null, tr(STORY.record[k])));
      const r = LOGIC.redCount(s);
      if (r.m > 0) items.push(el("li", "red", fill(u.redLine)));
      $("protocolList").replaceChildren.apply($("protocolList"), items);
    }
    if (modal === "reward") renderReward();
  }

  function openModal(name) {
    modal = name;
    sfx("page");
    render();
    const p = $(name === "menu" ? "menuContinue" : name === "protocol" ? "protocolClose" : "reward");
    if (p) p.focus({ preventScroll: true });
  }

  function closeModal() {
    if (!modal) return;
    const was = modal;
    modal = was === "protocol" ? "menu" : null;
    sfx("paper");
    render();
    if (modal === "menu") $("menuProtocol").focus({ preventScroll: true });
    else if (was === "menu") $("menuBtn").focus({ preventScroll: true });
    else focusPrimary();
  }

  function openReward(from) {
    if (!PROGRESS.canReveal(save)) return;
    rewardFrom = from;
    line2Said = null;
    line2Anim = null;
    if (screen !== "game") enterGame(true);
    modal = "reward";
    sfx("card");
    render();
    const h = $("rewardTitle");
    if (h) h.focus({ preventScroll: true });
  }

  function renderReward() {
    const u = ui(), s = st();
    const digits = PROGRESS.finalDigits(save, GEO);
    const boxR = $("reward");
    if (!digits) { modal = null; boxR.hidden = true; return; }
    const coords = GEO.format(digits), links = GEO.links(digits), cfg = GEO.config;
    boxR.replaceChildren();

    const head = el("header", "panel-head");
    const h = el("h2", null, u.rewardTitle + " · " + cfg.gcCode);
    h.id = "rewardTitle";
    h.tabIndex = -1;
    head.appendChild(h);
    const x = el("button", "btn tiny", u.close);
    x.type = "button";
    x.id = "rewardClose";
    x.addEventListener("click", closeModal);
    head.appendChild(x);
    boxR.appendChild(head);

    const body = el("div", "reward-body");
    const left = el("div", "reward-left");
    const pic = el("canvas", "reward-page");
    pic.id = "rewardPage";
    pic.setAttribute("role", "img");
    left.appendChild(pic);

    /* line 2 is free: the player may sign it, in pencil */
    const form = el("form", "line2");
    form.id = "line2Form";
    form.noValidate = true;
    const lab = el("label", "line2-label", u.line2Label);
    lab.htmlFor = "line2Input";
    const inp = el("input", "line2-input");
    inp.id = "line2Input";
    inp.type = "text";
    inp.maxLength = BOARDS.NAME_MAX;
    inp.autocomplete = "off";
    inp.spellcheck = false;
    inp.setAttribute("autocapitalize", "characters");
    inp.setAttribute("autocorrect", "off");
    inp.setAttribute("enterkeyhint", "done");
    inp.placeholder = u.line2Placeholder;
    inp.value = save.line2 || "";
    const sign = el("button", "btn small primary", u.line2Write);
    sign.type = "submit";
    sign.id = "line2Write";
    form.append(lab, inp, sign);
    form.addEventListener("submit", (e) => { e.preventDefault(); signLine2(inp.value); });
    left.appendChild(form);
    const hint = el("p", "line2-hint", u.line2Hint);
    hint.id = "line2Hint";
    inp.setAttribute("aria-describedby", "line2Hint");
    left.appendChild(hint);
    const said = el("div", "remarks");
    said.id = "line2Said";
    said.setAttribute("aria-live", "polite");
    left.appendChild(said);
    body.appendChild(left);

    const col = el("div", "reward-col");
    col.appendChild(el("p", "reward-lead", s.finished || save.everFinished ? u.rewardLead : u.legacyLead));
    col.appendChild(el("p", "coords-label", u.coordsLabel));
    /* the two halves are kept whole: on a narrow screen the line breaks between north and east */
    const c = el("p", "coords");
    const halves = /^(\S.*?) ([EW] .*)$/.exec(coords.pretty);
    if (halves) c.append(el("span", "coords-half", halves[1]), " ", el("span", "coords-half", halves[2]));
    else c.textContent = coords.pretty;
    c.id = "coordsText";
    c.tabIndex = 0;
    col.appendChild(c);

    const actions = el("div", "reward-actions");
    const copyBtn = el("button", "btn primary", u.copy);
    copyBtn.type = "button";
    copyBtn.id = "copyBtn";
    copyBtn.addEventListener("click", () => copy(coords.pretty, copyBtn));
    actions.appendChild(copyBtn);
    const live = el("span", "sr-only");
    live.id = "copyLive";
    live.setAttribute("aria-live", "polite");
    actions.appendChild(live);
    [[u.openOsm, links.osm], [u.openGoogle, links.maps], [u.openGeo, links.geo]].forEach(([label, href]) => {
      const a = el("a", "btn", label);
      a.href = href;
      if (href.indexOf("http") === 0) { a.target = "_blank"; a.rel = "noopener"; }
      actions.appendChild(a);
    });
    if (cfg.checkerUrl) {
      const a = el("a", "btn", u.checker);
      a.href = cfg.checkerUrl; a.target = "_blank"; a.rel = "noopener";
      actions.appendChild(a);
    }
    col.appendChild(actions);

    const meta = el("dl", "reward-meta");
    const add = (k, v) => { const d = el("div"); d.append(el("dt", null, k), el("dd", null, v)); meta.appendChild(d); };
    add(u.posted, cfg.postedCoords);
    add(u.checksum, String(GEO.checksum(digits)));
    if (cfg.distanceFromPostedMeters > 0) add(u.distance, (cfg.distanceFromPostedMeters / 1000).toFixed(2) + " km");
    col.appendChild(meta);
    col.appendChild(el("p", "reward-note", u.rewardNote));
    if (cfg.hintRot13) {
      const d = el("details", "reward-hint");
      d.appendChild(el("summary", null, u.hintLabel));
      const p = el("p", null, cfg.hintRot13);
      d.addEventListener("toggle", () => { p.textContent = d.open ? GEO.rot13(cfg.hintRot13) : cfg.hintRot13; });
      d.appendChild(p);
      col.appendChild(d);
    }
    body.appendChild(col);
    boxR.appendChild(body);

    const nav = el("div", "reward-nav");
    const back = el("button", "btn", s.finished ? u.lookAround : u.back);
    back.type = "button";
    back.id = "rewardBack";
    back.addEventListener("click", () => { if (rewardFrom === "title") { modal = null; showTitle(); } else closeModal(); });
    nav.appendChild(back);
    const again = el("button", "btn", u.replay);
    again.type = "button";
    again.id = "rewardReplay";
    again.addEventListener("click", replay);
    nav.appendChild(again);
    boxR.appendChild(nav);
    boxR.appendChild(el("p", "menu-note", u.disclaimer));

    drawLine2();
    showLine2Said();
    fitRewardPage();
  }

  /* ---------------- line 2 of the logbook: the player's own entry, in pencil ---------------- */
  let line2Anim = null;            // { n, t } while the pencil is still writing
  let line2Said = null;            // which remark is on screen: a key of STORY.line2

  function fitRewardPage() {
    const pic = $("rewardPage"), boxR = $("reward");
    if (!pic || !pic.width) return;
    const wide = document.body.classList.contains("wide");
    const room = (boxR.clientWidth || 320) - 32;
    fitCanvas(pic, pic.width, pic.height, wide ? Math.min(room * 0.54, 440) : Math.min(room, 560), 280, 4);
    /* beside the coordinates, the column is as wide as the page; the field and the remarks line up with it */
    pic.parentNode.style.width = wide ? pic.style.width : "";
  }

  function drawLine2() {
    const pic = $("rewardPage");
    if (!pic) return;
    const u = ui(), name = save.line2 || "";
    const blink = reduced() || Math.floor(clock * 2) % 2 === 0;
    BOARDS.toCanvas(pic, BOARDS.page(true, blink, name, line2Anim ? line2Anim.n : null));
    pic.setAttribute("aria-label", u.cardPageAlt.replace(/\s*(Zeile 2 ist leer|Line 2 is empty)\.$/, "") + " " + (name ? u.line2Has(name) : u.line2Free));
  }

  function showLine2Said() {
    const box = $("line2Said");
    if (!box) return;
    const lines = line2Said && STORY.line2[line2Said];
    box.replaceChildren.apply(box, (lines || []).map(remarkRow));
  }

  /** Write `raw` on line 2. A new entry replaces the old one; an empty one leaves the line free again. */
  function signLine2(raw) {
    const name = BOARDS.cleanName(raw);
    const inp = $("line2Input");
    if (inp) inp.value = name;
    if (!name && !save.line2) { if (inp) inp.focus({ preventScroll: true }); return; }
    save.line2 = name;
    line2Said = LOGIC.line2Kind(name);
    line2Anim = name && !reduced() ? { n: 0, t: 0 } : null;
    if (name && st().finished) LOGIC.record(st(), "line2");
    if (name) sfx("paper");
    persist();
    drawLine2();
    showLine2Said();
    /* on a phone the keyboard goes away, so the pencil can be watched */
    const touch = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    if (name && inp && touch) inp.blur();
    const pic = $("rewardPage");
    if (pic && pic.scrollIntoView) pic.scrollIntoView({ block: "nearest" });
  }

  /** The pencil writes one letter after the other; the cursor on an empty line blinks. */
  function tickLine2(dt) {
    if (modal !== "reward") return;
    if (line2Anim) {
      line2Anim.t += dt;
      const n = Math.min((save.line2 || "").length, Math.floor(line2Anim.t / 0.085));
      if (n !== line2Anim.n) { line2Anim.n = n; sfx("pencil"); drawLine2(); }
      if (n >= (save.line2 || "").length) { line2Anim = null; drawLine2(); }
    } else if (!save.line2 && !reduced()) {
      const on = Math.floor(clock * 2) % 2;
      if (on !== tickLine2.last) { tickLine2.last = on; drawLine2(); }
    }
  }

  function copy(text, btn) {
    const u = ui();
    const done = (okFlag) => {
      if (okFlag) sfx("paper");
      const old = u.copy;
      btn.textContent = okFlag ? u.copied : u.copyFailed;
      const live = $("copyLive");
      if (live) live.textContent = btn.textContent;
      if (!okFlag) {
        const c = $("coordsText");
        if (c && window.getSelection) {
          const r = document.createRange(); r.selectNodeContents(c);
          const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
        }
      }
      setTimeout(() => { if (btn.isConnected) btn.textContent = old; }, 1600);
    };
    const fallback = () => {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let okFlag = false;
      try { okFlag = document.execCommand("copy"); } catch (_) { okFlag = false; }
      document.body.removeChild(ta);
      done(okFlag);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => done(true), fallback);
    else fallback();
  }

  /* ------------------------------------------------------------------
   * Title screen
   * ------------------------------------------------------------------ */
  const titleCanvas = $("titleCanvas");
  const tctx = titleCanvas.getContext("2d");
  tctx.imageSmoothingEnabled = false;
  let titlePhase = "boot", titleClock = 0;
  const frameCanvases = { r3mi: {}, vtgm: {} };

  function spriteCanvas(who, idx) {
    const cache = frameCanvases[who];
    if (cache[idx]) return cache[idx];
    const S = sprite(who);
    const cv = document.createElement("canvas");
    blit(cv, S.w, S.h, S.frames[idx]);
    return (cache[idx] = cv);
  }

  function drawTitleActor(who, x, yFeet, scale, t) {
    const S = sprite(who);
    const an = S.anims[who === "r3mi" ? "wave_sw" : "idle_se"];
    const i = reduced() ? 0 : Math.floor(t * an.fps) % an.frames.length;
    const cv = spriteCanvas(who, an.frames[i]);
    tctx.drawImage(cv, Math.round(x - S.ax * scale), Math.round(yFeet - S.ay * scale), S.w * scale, S.h * scale);
  }

  function renderTitle() {
    const u = ui();
    const W = ART.VIEW_W, H = ART.VIEW_H;
    if (titlePhase === "boot") {
      if (LOGO.boot(tctx, u.bootLines, titleClock)) { titlePhase = "logo"; titleClock = 0; sfx("boot"); }
      return;
    }
    /* the floor of a dark hall, a measuring line across it */
    tctx.fillStyle = KA.PALETTE_HEX[C.VOID]; tctx.fillRect(0, 0, W, H);
    tctx.fillStyle = KA.PALETTE_HEX[C.S1]; tctx.fillRect(0, 150, W, 30);
    tctx.fillStyle = KA.PALETTE_HEX[C.S3]; tctx.fillRect(0, 150, W, 1);
    tctx.fillStyle = KA.PALETTE_HEX[C.AMBER];
    for (let x = 14; x < W - 14; x += 8) tctx.fillRect(x, 166, 4, 1);
    tctx.fillStyle = KA.PALETTE_HEX[C.PINK_M]; tctx.fillRect(W / 2 - 1, 163, 3, 2); tctx.fillRect(W / 2 - 2, 162, 2, 2); tctx.fillRect(W / 2 + 1, 162, 2, 2); tctx.fillRect(W / 2, 165, 1, 1);
    const p = titlePhase === "logo" ? Math.min(1, titleClock / 1.1) : 1;
    LOGO.draw(tctx, W / 2, 46, clock, p, u);
    const reveal = titlePhase === "logo" ? Math.max(0, (titleClock - 0.7) / 0.8) : 1;
    if (reveal > 0) {
      tctx.save();
      tctx.globalAlpha = Math.min(1, reveal);
      drawTitleActor("vtgm", 26, 172, 2, clock);
      drawTitleActor("r3mi", W - 26, 172, 2, clock);
      tctx.restore();
    }
    if (titlePhase === "logo" && titleClock > 1.5) skipTitleIntro();
  }

  function skipTitleIntro() {
    if (titlePhase === "ready") return;
    titlePhase = "ready";
    titleClock = 3;
    $("titleScreen").classList.add("ready");
  }

  function applyStaticText() {
    const u = ui(), s = st();
    document.documentElement.lang = save.lang;
    document.title = u.cacheName;
    $("titleKicker").textContent = u.kicker;
    $("titleHeading").replaceChildren(document.createTextNode(u.cacheNameLines[0]), document.createElement("br"), document.createTextNode(u.cacheNameLines[1]));
    $("titleSub").textContent = u.subtitle;
    $("titleNeed").textContent = u.titleNeed;
    $("btnContinue").hidden = !save.started;
    $("btnContinue").textContent = s.finished ? u.lookAround : u.resume;
    $("btnStart").textContent = save.started ? u.replay : u.start;
    $("btnStart").classList.toggle("primary", !save.started);
    $("btnCoords").hidden = !PROGRESS.canReveal(save);
    $("btnCoords").textContent = u.openCoords;
    $("btnResetAll").hidden = !(save.started || save.everFinished || save.legacy);
    $("btnResetAll").textContent = u.resetAll;
    [["btnTitleLang", "langBtn"]].forEach((ids) => ids.forEach((id) => { $(id).textContent = u.lang; $(id).setAttribute("aria-label", u.langName); }));
    $("btnTitleSound").textContent = u.sound + ": " + (save.sound ? u.on : u.off);
    $("btnTitleSound").setAttribute("aria-pressed", String(save.sound));
    $("btnTitleMotion").textContent = u.motion + ": " + (reduced() ? u.motionLess : u.motionFull);
    $("btnTitleMotion").setAttribute("aria-pressed", String(reduced()));
    $("titleNote").textContent = (storageOk ? u.saved : u.noStorage) + " " + u.offlineReady;
    $("disclaimer").textContent = u.disclaimer;
    $("menuBtn").textContent = u.menu;
    $("coordsBtn").textContent = "◇ " + u.coordsShort;
    $("coordsBtn").setAttribute("aria-label", u.openCoords);
    const notice = PROGRESS.pendingNotice(save);
    $("titleNotice").hidden = !notice;
    if (notice) {
      $("titleNoticeText").textContent = notice === "legacy" ? u.legacyNote : notice === "corrupt" ? u.corruptNotice : u.freshNotice;
      $("btnNoticeOk").textContent = u.ok;
    }
  }

  function showTitle() {
    screen = "title";
    modal = null;
    skipTitleIntro();
    $("app").hidden = true;
    $("titleScreen").hidden = false;
    AUDIO.music("title");
    applyStaticText();
    layout();
    ($("btnContinue").hidden ? $("btnStart") : $("btnContinue")).focus({ preventScroll: true });
  }

  function enterGame(quiet) {
    screen = "game";
    save.started = true;
    $("titleScreen").hidden = true;
    $("app").hidden = false;
    ensureStage();
    remarks = [];
    boardKey = null;
    shownKey = null;
    lastFxKey = st().play ? LOGIC.lineKey(st()) : null;      /* a reload does not replay the effect of the line it lands on */
    persist();
    layout();
    if (!quiet) { render(); layout(); focusPrimary(); }
  }

  /* A question in the page itself: browser pop-ups are often switched off inside other apps. */
  let asking = null;
  function ask(text, yesLabel, onYes) {
    const back = document.activeElement;
    asking = { onYes: onYes, back: back };
    $("confirmText").textContent = text;
    $("confirmYes").textContent = yesLabel;
    $("confirmNo").textContent = ui().no;
    $("confirm").hidden = false;
    $("app").inert = true;
    $("titleScreen").inert = true;
    $("confirmNo").focus({ preventScroll: true });
  }
  function answer(yes) {
    if (!asking) return;
    const a = asking;
    asking = null;
    $("confirm").hidden = true;
    $("app").inert = false;
    $("titleScreen").inert = false;
    if (yes) a.onYes();
    else if (a.back && a.back.isConnected) a.back.focus({ preventScroll: true });
  }

  function replay() {
    const s = st();
    const midRun = save.started && !s.finished && (s.beat > 0 || (s.play && s.play.i > 0));
    if (midRun) ask(ui().confirmReplay, ui().yesReplay, doReplay); else doReplay();
  }

  function doReplay() {
    PROGRESS.replay(save);
    modal = null;
    showAll = false;
    persist();
    if (screen !== "game") enterGame(); else { lastFxKey = null; shownKey = null; render(); layout(); focusPrimary(); }
  }

  function resetEverything() {
    ask(ui().confirmReset, ui().yesReset, () => {
      save = PROGRESS.resetAll(save);
      persist();
      showTitle();
    });
  }

  function toggleLang() {
    const byPointer = !lastKeyboard;
    save.lang = save.lang === "de" ? "en" : "de";
    persist();
    sfx("blip");
    if (screen === "title") { applyStaticText(); return; }
    render();
    layout();
    /* after a click on the language button, Enter should carry on with the story,
     * not switch the language back */
    if (byPointer && !modal && !st().open) focusPrimary();
    if (modal === "menu") $("menuLang").focus({ preventScroll: true });
  }

  function toggleSound() {
    save.sound = !save.sound;
    persist();
    AUDIO.setEnabled(save.sound);
    if (save.sound) { sfx("select"); AUDIO.music(musicFor()); }
    if (screen === "title") applyStaticText(); else render();
  }

  function toggleMotion() {
    save.motion = reduced() ? "full" : "less";
    persist();
    sfx("blip");
    if (screen === "title") applyStaticText(); else render();
  }

  /* ------------------------------------------------------------------
   * Loop
   * ------------------------------------------------------------------ */
  let lastTs = 0, slow = 0, wasBusy = false, frameDue = 1;

  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    clock += dt;
    if (screen === "title") { titleClock += dt; renderTitle(); }
    else if (stage) {
      tickTypewriter(dt);
      tickLine2(dt);
      slow += dt;
      if (slow > 0.33) {                       /* things that only blink */
        slow = 0;
        if (cur && cur.kind !== "choice" && $("portrait").dataset.who === "log") drawPortrait($("portrait"), "log");
        pushView();
      }
      stage.tick(dt * 1000);
      frameDue += dt;
      const covered = !!modal || !!st().open;
      if (!covered && frameDue >= 1 / 24) {
        frameDue = 0;
        stage.draw();
        const busy = stage.busy();
        if (busy || wasBusy) placeHot();
        wasBusy = busy;
      }
    }
    requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------
   * Input
   * ------------------------------------------------------------------ */
  $("btnStart").addEventListener("click", () => {
    sfx("select");
    PROGRESS.dismissNotice(save);
    if (save.started) { replay(); return; }
    enterGame();
  });
  $("btnContinue").addEventListener("click", () => {
    sfx("select");
    PROGRESS.dismissNotice(save);
    enterGame();
  });
  $("btnCoords").addEventListener("click", () => {
    sfx("select");
    PROGRESS.dismissNotice(save);
    openReward("title");
  });
  $("btnNoticeOk").addEventListener("click", () => {
    PROGRESS.dismissNotice(save);
    persist();
    applyStaticText();
    ($("btnContinue").hidden ? $("btnStart") : $("btnContinue")).focus();
  });
  $("btnResetAll").addEventListener("click", resetEverything);
  $("btnTitleLang").addEventListener("click", toggleLang);
  $("langBtn").addEventListener("click", toggleLang);
  $("btnTitleSound").addEventListener("click", toggleSound);
  $("btnTitleMotion").addEventListener("click", toggleMotion);
  $("menuBtn").addEventListener("click", () => openModal("menu"));
  $("coordsBtn").addEventListener("click", () => openReward("game"));
  $("menuContinue").addEventListener("click", closeModal);
  $("menuProtocol").addEventListener("click", () => openModal("protocol"));
  $("protocolClose").addEventListener("click", closeModal);
  $("menuSound").addEventListener("click", toggleSound);
  $("menuMotion").addEventListener("click", toggleMotion);
  $("menuReplay").addEventListener("click", replay);
  $("menuLang").addEventListener("click", toggleLang);
  $("confirmYes").addEventListener("click", () => answer(true));
  $("confirmNo").addEventListener("click", () => answer(false));
  $("menuTitleBtn").addEventListener("click", showTitle);
  $("boardClose").addEventListener("click", boardClose);
  $("boardUndo").addEventListener("click", () => boardAct({ t: "undo" }));
  $("boardReset").addEventListener("click", () => boardAct({ t: "reset" }));
  $("boardHelp").addEventListener("click", boardHelp);
  $("boardNext").addEventListener("click", boardNext);
  $("titleScreen").addEventListener("pointerdown", skipTitleIntro);

  /* the text itself can be tapped to go on */
  ["lineText", "lineSub"].forEach((id) => $(id).addEventListener("click", () => {
    if (screen !== "game" || !cur || cur.kind !== "line") return;
    if (typing) finishTyping();
    else if (performance.now() >= guardUntil) next();
  }));

  /* ---------------- pointer on the stage ---------------- */
  const frameEl = $("stageFrame");
  frameEl.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || !stage || !cur || cur.kind !== "room") return;
    const p = stagePoint(e);
    const id = stage.pick(p.x, p.y, 5);
    if (id !== hoverId) { hoverId = id; pushView(); placeHot(); }
    frameEl.style.cursor = id ? "pointer" : "default";
  });
  frameEl.addEventListener("pointerleave", () => { if (hoverId) { hoverId = null; pushView(); placeHot(); } });
  frameEl.addEventListener("click", (e) => {
    if (screen !== "game" || !stage || !cur) return;
    if (cur.kind === "room") {
      const p = stagePoint(e);
      const reach = Math.max(6, 22 / stageCss);           /* about a fingertip */
      const id = stage.pick(p.x, p.y, reach);
      if (id) tapThing(id);
      return;
    }
    if (cur.kind === "line") {
      if (typing) finishTyping();
      else if (performance.now() >= guardUntil) next();
    }
  });

  /* ---------------- keyboard ---------------- */
  document.addEventListener("pointerdown", () => { lastKeyboard = false; }, true);
  document.addEventListener("keydown", (e) => {
    lastKeyboard = true;
    const a = document.activeElement;
    const tag = (a && a.tagName) || "";
    const onControl = tag === "BUTTON" || tag === "A" || tag === "SUMMARY" || tag === "INPUT" || tag === "TEXTAREA";
    const inGame = box().contains(a);
    const enter = e.key === "Enter" || e.key === " ";
    if (e.key === "Tab") gameKey = false;
    else if (/^[1-9]$/.test(e.key) || (enter && (!onControl || inGame))) gameKey = true;
    else if (enter) gameKey = false;
    if (enter && e.repeat) { e.preventDefault(); return; }

    if (asking) { if (e.key === "Escape") { e.preventDefault(); answer(false); } return; }
    if (screen === "title") {
      if (enter && !onControl) {
        e.preventDefault();
        if (titlePhase !== "ready") skipTitleIntro();
        else ($("btnContinue").hidden ? $("btnStart") : $("btnContinue")).click();
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      if (modal) closeModal();
      else if (st().open) boardClose();
      else openModal("menu");
      return;
    }
    if (modal) return;

    if (st().open) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "u") { boardAct({ t: "undo" }); return; }
      if (k === "h") { if (!$("boardHelp").disabled) boardHelp(); return; }
      if (enter && !onControl && !$("boardNext").hidden) { e.preventDefault(); boardNext(); }
      return;
    }

    if (typing && enter && (!onControl || inGame)) { e.preventDefault(); finishTyping(); return; }

    if (/^[1-9]$/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const b = box().querySelector('button[data-key="' + e.key + '"]:not([disabled])');
      if (b) { e.preventDefault(); b.click(); focusPrimary(); }
      return;
    }
    if (enter && !onControl) {
      const b = box().querySelector("button[data-primary]:not([disabled])");
      if (b) { e.preventDefault(); b.click(); }
    }
  });

  window.addEventListener("resize", layout);
  window.addEventListener("orientationchange", layout);

  /* ------------------------------------------------------------------ */
  AUDIO.setEnabled(save.sound);
  applyStaticText();
  layout();
  if (reduced()) skipTitleIntro();
  else if (save.started || save.legacy) { titlePhase = "logo"; titleClock = 0; }
  renderTitle();
  requestAnimationFrame(loop);
  AUDIO.music("title");
  /* the room takes a moment to build: do it while the title is up */
  setTimeout(() => { try { ensureStage(); } catch (_) { /* built again, and reported, when the game starts */ } }, 120);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) AUDIO.stopMusic(0.3);
    else if (save.sound) AUDIO.music(musicFor());
  });

  /* a page that loaded itself again because of an update goes straight back to where it was */
  if (resumeAfterUpdate && save.started) { skipTitleIntro(); enterGame(); }

  /* ---------------- the stored copy, and updates to it ----------------
   * The service worker hands out the files it has stored, all from one
   * release. When a newer release has arrived and takes over, what is on
   * screen may be older than what is stored: the owner may just have
   * changed the coordinates. So the page loads itself again, once.
   * Nothing is lost: the save is written after every step, and the game
   * in progress is carried over the reload as well, for browsers that
   * could not write it. */
  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    const hadWorker = !!navigator.serviceWorker.controller;
    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadWorker || reloading) return;          /* on a first visit nothing older is on screen */
      reloading = true;
      const inGame = screen === "game";
      if (inGame) session.set(RESUME, "1");
      persist();
      carryOverReload(inGame);
      location.reload();
    });
    window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
  }
})();
