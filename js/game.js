/* =====================================================================
 * game.js — the screen, the controls, and the save on this device.
 *
 * logic.js decides what happens, story.js says it, scenes.js draws it.
 * This file wires them to the page: the typewriter, the buttons that
 * mirror everything on the canvas, pointer and keyboard input, sound,
 * language, the file panel, the reward and the title screen.
 * ===================================================================== */
"use strict";

(function () {
  const $ = (id) => document.getElementById(id);
  const K = PROGRESS.KEYS;

  const REDUCED = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ------------------------------------------------------------------
   * Storage that never throws
   * ------------------------------------------------------------------ */
  let storageOk = true;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { storageOk = false; return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (_) { storageOk = false; return false; } }
  };

  const navLang = (navigator.language || "de").toLowerCase().indexOf("de") === 0 ? "de" : "en";
  const loaded = PROGRESS.load(store.get(K.v4), store.get(K.v3), navLang);
  let save = loaded.save;
  if (loaded.backupCorrupt) store.set(K.corrupt, loaded.backupCorrupt);

  function persist() {
    PROGRESS.sync(save);
    store.set(K.v4, JSON.stringify(save));
  }

  const ui = () => STORY.ui[save.lang];
  const tr = (pair) => (pair ? pair[save.lang] : "");
  const sfx = (name, arg) => AUDIO.play(name, arg);
  const st = () => save.story;

  /* ------------------------------------------------------------------
   * Canvas
   * ------------------------------------------------------------------ */
  const stage = $("stage");
  const sctx = stage.getContext("2d");
  const titleCanvas = $("titleCanvas");
  const tctx = titleCanvas.getContext("2d");
  const portrait = $("portrait");
  const pctx = portrait.getContext("2d");
  [sctx, tctx, pctx].forEach((c) => { c.imageSmoothingEnabled = false; });

  /* screen: title | game | reward | secret */
  let screen = "title";
  let rewardFrom = "game";
  let displayRoom = null;
  let curView = {}, curPoses = {}, curKind = null, curInteract = null, curSpeaker = null;
  let hover = null, focusObj = null, drag = null;
  let secretShown = 0, secretTimer = null;
  let lastKeyboard = false;
  /* True once the player's last key was a game key (a number, an arrow,
   * U, or Enter/Space acting on the dialogue). Then new buttons take the
   * focus even from a top-bar control, so the next Enter continues the
   * story instead of, say, flipping the language back. */
  let gameKey = false;

  /* Short animations, keyed by name: { start, dur }. A reload starts
   * with none, so everything shows its finished state. */
  const fx = {};
  let clock = 0;
  const FX_DUR = { print: 1.2, paper: 0.5, erase: 1.4, fold: 0.8, copies: 1.2, slide: 1.0, spark: 0.9,
                   card: 0.8, restore: 1.0, inspect: 1.4, secret: 2.0 };
  function startFx(name, extra) { if (!REDUCED) fx[name] = Object.assign({ start: clock, dur: FX_DUR[name] || 1 }, extra || {}); }
  function fxProgress() {
    const out = {};
    Object.keys(fx).forEach((k) => {
      const p = (clock - fx[k].start) / fx[k].dur;
      if (p >= 1) { delete fx[k]; return; }
      out[k] = k === "inspect" ? { id: fx[k].id, p: p } : p;
    });
    return out;
  }

  function trayState() {
    const s = st();
    if (s.finished) return "done";
    if (curView.tray) return curView.tray;
    return s.records[1] ? "blink" : "idle";
  }

  function buildVM() {
    return {
      room: screen === "secret" ? "secret" : (displayRoom || "archive"),
      t: clock,
      view: curView,
      story: st(),
      lang: save.lang,
      ui: ui(),
      poses: curPoses,
      speaker: curSpeaker,
      typing: typing,
      fx: fxProgress(),
      interact: curInteract,
      hover: hover,
      focusObj: focusObj,
      drag: drag,
      reduced: REDUCED,
      trayState: trayState(),
      secretShown: secretShown
    };
  }

  /* ------------------------------------------------------------------
   * Portrait
   * ------------------------------------------------------------------ */
  function drawPortrait(time) {
    const who = curSpeaker || "anlage";
    const c = STORY.cast[who] || STORY.cast.anlage;
    const w = portrait.width, h = portrait.height;
    pctx.clearRect(0, 0, w, h);
    const bg = c.host ? (c.host === "r3mi" ? "#123021" : "#33161a") : c.note ? "#f1e3c4" : "#102231";
    ART.rect(pctx, 0, 0, w, h, bg);
    if (c.host) {
      const pose = (curPoses[c.host] || "neutral/idle").split("/");
      HOSTS.set(c.host, pose[0], pose[1]);
      const sz = HOSTS.size(c.host);
      HOSTS.draw(pctx, c.host, Math.round((w - sz.w * 2) / 2) + 2, h - 2, 2, { t: time, talking: typing });
      return;
    }
    if (c.note) {
      ART.rect(pctx, 10, 14, 28, 40, "#fffaf0");
      for (let i = 0; i < 6; i++) ART.rect(pctx, 14, 20 + i * 5, 18 - (i % 3) * 4, 1, "#b9a98a");
      ART.rect(pctx, 28, 44, 7, 7, "#e0473f");
      return;
    }
    const cx = w / 2, cy = h / 2;
    for (let a = 0; a < 360; a += 6) {
      const r = a * Math.PI / 180;
      ART.rect(pctx, cx + Math.cos(r) * 15, cy + Math.sin(r) * 15, 1, 1, "#2a5a80");
    }
    const ang = -Math.PI / 2 + (REDUCED ? 0.3 : Math.sin(time * 1.1) * 0.9);
    for (let i = 0; i < 13; i++) ART.rect(pctx, cx + Math.cos(ang) * i, cy + Math.sin(ang) * i, 1, 1, "#69d6ff");
    ART.rect(pctx, cx - 2, cy - 2, 4, 4, "#9ae8ff");
  }

  /* ------------------------------------------------------------------
   * Loop
   * ------------------------------------------------------------------ */
  let lastTs = 0;
  let showingTitle = true, titlePhase = "boot", titleClock = 0;

  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    clock += dt;
    SCENES.update(dt);
    if (showingTitle) { titleClock += dt; renderTitle(); }
    else {
      SCENES.render(sctx, buildVM());
      drawPortrait(clock);
    }
    tickTypewriter(dt);
    requestAnimationFrame(loop);
  }

  function renderTitle() {
    const u = ui();
    if (titlePhase === "boot") {
      if (LOGO.boot(tctx, u.bootLines, titleClock)) { titlePhase = "logo"; titleClock = 0; sfx("boot"); }
      return;
    }
    SCENES.title(tctx, clock, REDUCED);
    const p = titlePhase === "logo" ? Math.min(1, titleClock / 1.1) : 1;
    LOGO.draw(tctx, ART.VIEW_W / 2, 46, clock, p, u);
    const reveal = titlePhase === "logo" ? Math.max(0, (titleClock - 0.7) / 0.8) : 1;
    if (reveal > 0) {
      tctx.save();
      tctx.globalAlpha = Math.min(1, reveal);
      const lift = Math.round((1 - Math.min(1, reveal)) * 14);
      HOSTS.set("r3mi", "happy", "idle");
      HOSTS.set("vtgm", "neutral", "idle");
      HOSTS.draw(tctx, "r3mi", 30, 182 + lift, 2, { t: clock });
      HOSTS.draw(tctx, "vtgm", 236, 182 + lift, 2, { t: clock });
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

  /* ------------------------------------------------------------------
   * Typewriter
   * ------------------------------------------------------------------ */
  let fullText = "", shown = 0, typing = false, onTypeDone = null, typeTick = 0, shownKey = null;

  function say(key, text, sub, done, instant) {
    const again = key === shownKey;
    shownKey = key;
    fullText = text;
    typing = !REDUCED && !again && !instant;
    shown = typing ? 0 : text.length;
    onTypeDone = done || null;
    $("dialogueText").textContent = typing ? "" : text;
    $("dialogueSub").textContent = sub || "";
    $("dialogueSub").hidden = !sub;
    $("srLive").textContent = ($("speaker").textContent || "") + ": " + text + (sub ? " — " + sub : "");
    $("skipBtn").hidden = !typing;
    if (!typing) finishTyping(true);
  }

  function tickTypewriter(dt) {
    if (!typing) return;
    const before = Math.floor(shown);
    shown = Math.min(fullText.length, shown + dt * 60);
    const now = Math.floor(shown);
    if (now !== before) {
      $("dialogueText").textContent = fullText.slice(0, now);
      typeTick += now - before;
      if (typeTick >= 3) { typeTick = 0; sfx("type"); }
    }
    if (shown >= fullText.length) finishTyping();
  }

  function finishTyping(force) {
    if (!typing && !force) return;
    typing = false;
    shown = fullText.length;
    $("dialogueText").textContent = fullText;
    $("skipBtn").hidden = true;
    if (onTypeDone) { const f = onTypeDone; onTypeDone = null; f(); }
  }

  /* ------------------------------------------------------------------
   * Buttons
   * ------------------------------------------------------------------ */
  /* Buttons only accept clicks a moment after they appear, so the tap
   * that finished a line can never also pick what comes next. */
  let guardUntil = 0;
  const box = () => $("choices");

  function clearChoices() { box().replaceChildren(); delete box().dataset.secret; $("prompt").hidden = true; $("status").textContent = ""; }

  function addChoice(label, sub, onClick, o) {
    const opts = o || {};
    const b = document.createElement("button");
    b.type = "button";
    b.className = "choice" + (opts.cls ? " " + opts.cls : "");
    if (opts.key != null) {
      b.dataset.key = String(opts.key);
      const k = document.createElement("span");
      k.className = "key";
      k.textContent = opts.keyLabel || opts.key;
      k.setAttribute("aria-hidden", "true");
      b.appendChild(k);
    }
    const body = document.createElement("span");
    body.className = "label";
    body.appendChild(document.createTextNode(label));
    if (sub) {
      const s = document.createElement("span");
      s.className = "sub";
      s.textContent = sub;
      body.appendChild(s);
    }
    b.appendChild(body);
    if (opts.aria) b.setAttribute("aria-label", opts.aria);
    if (opts.pressed != null) b.setAttribute("aria-pressed", String(!!opts.pressed));
    if (opts.primary) b.dataset.primary = "1";
    if (opts.disabled) b.disabled = true;
    b.addEventListener("click", (e) => {
      /* Only pointer clicks (detail > 0) can be the tail of the tap that
       * finished a line; keys are handled before they get here. */
      if (e.detail > 0 && performance.now() < guardUntil) { e.preventDefault(); return; }
      sfx("select");
      onClick();
    });
    (opts.into || box()).appendChild(b);
    return b;
  }

  function row(cls) {
    const d = document.createElement("div");
    d.className = "choice-row " + (cls || "");
    box().appendChild(d);
    return d;
  }

  /* `ctx` names what the buttons are for. The guard only re-arms when
   * that changes, so pressing keys quickly inside one interaction (pick
   * a stamp, then Enter) is never swallowed. */
  let armedFor = null;
  function armChoices(ctx) {
    if (ctx == null || ctx !== armedFor) guardUntil = performance.now() + 220;
    armedFor = ctx == null ? null : ctx;
    if (lastKeyboard) {
      const a = document.activeElement;
      if (box().contains(a)) return;
      if (!a || a === document.body || !document.contains(a) || !a.offsetParent || gameKey) {
        const p = box().querySelector("[data-primary]:not([disabled])") || box().querySelector("button:not([disabled])");
        if (p) p.focus({ preventScroll: true });
      }
    }
  }

  /* After a game shortcut key, Enter should act on the game's buttons,
   * not on whatever top-bar control happened to keep focus. */
  function focusPrimary() {
    if (box().contains(document.activeElement)) return;
    const p = box().querySelector("[data-primary]:not([disabled])") || box().querySelector("button:not([disabled])");
    /* No buttons yet (a line is typing): hold focus on the dialogue so
     * the next Enter finishes the line rather than pressing a top-bar
     * button; armChoices moves it on to the buttons when they appear. */
    (p || $("dialogueBox")).focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------
   * Rendering the story position
   * ------------------------------------------------------------------ */
  let lastCueKey = null;

  function lineKey(s) {
    return s.aside ? "A:" + s.scene + ":" + s.aside.key + ":" + s.aside.i : "L:" + s.scene + ":" + s.i;
  }

  function spoken(line) {
    const c = STORY.cast[line.who];
    if (c && c.speaks) {
      const main = line.text[c.speaks];
      const sub = save.lang !== c.speaks ? line.text[save.lang] : null;
      return { main: main, sub: sub };
    }
    return { main: line.text[save.lang], sub: null };
  }

  function cue(line, key) {
    if (key === lastCueKey) return;
    lastCueKey = key;
    if (line.view && line.view.slide) startFx("slide");
    if (line.view && line.view.paper && !curViewBefore.paper) startFx("paper");
    switch (line.cue) {
      case "printer": startFx("print"); sfx("printer"); break;
      case "paper": sfx("paper"); break;
      case "erase": startFx("erase"); sfx("erase"); break;
      case "fold": startFx("fold"); sfx("fold"); break;
      case "stamp": sfx("stamp"); break;
      case "relay": sfx("relay"); break;
      case "file": sfx("file"); break;
      case "card": startFx("card"); sfx("card"); break;
      case "copies": startFx("copies"); sfx("printer"); break;
      case "creak": sfx("creak"); break;
      case "drip": sfx("drip"); break;
      case "unlock": sfx("unlock"); SCENES.flash("#fff4cf", 0.4); break;
      case "spark": {
        startFx("spark"); sfx("spark");
        const s = st().stamps;
        if (s && s.a && !REDUCED) {
          SCENES.burst(SCENES.seamX(s.a.x), SCENES.contactY(s.a.y) - 1, 16, "#ffd5c2");
          SCENES.flash("#ffffff", 0.35);
        }
        break;
      }
    }
  }

  let curViewBefore = {};

  function setRoom(room) {
    if (displayRoom === room) return;
    if (displayRoom == null || REDUCED || screen !== "game") { displayRoom = room; return; }
    SCENES.beginTransition(() => { displayRoom = room; });
  }

  function render() {
    applyStaticText();
    if (screen === "reward") { renderReward(); return; }
    if (screen === "secret") { renderSecret(); return; }
    $("reward").hidden = true;
    $("dialogueBox").hidden = false;

    const s = st();
    const cur = LOGIC.current(s);
    const sc = STORY.scenes[s.scene];
    curViewBefore = curView;
    curView = LOGIC.viewAt(s);
    curPoses = LOGIC.posesAt(s);
    curKind = cur.kind;
    curInteract = cur.kind === "interact" ? cur.name : null;
    /* While stamps can be dragged, a finger on the stage must not scroll. */
    stage.classList.toggle("grab", curInteract === "stamps");
    setRoom(sc.room);
    AUDIO.music(sc.music);
    updateChapterTag(sc);
    updateFile();
    persist();

    if (cur.kind === "end") { screen = "reward"; rewardFrom = "game"; render(); return; }

    clearChoices();
    if (cur.kind === "line") {
      const line = cur.line;
      const c = STORY.cast[line.who];
      curSpeaker = line.who;
      $("speaker").textContent = tr(c.name);
      $("speaker").style.color = c.tint;
      $("dialogueBox").classList.toggle("is-note", !!c.note);
      const key = lineKey(s);
      cue(line, key);
      const t = spoken(line);
      $("hint").textContent = ui().hint;
      say(key, t.main, t.sub, () => {
        clearChoices();
        addChoice(ui().next, null, next, { key: "↵", primary: true, cls: "next" });
        armChoices(key);
      });
      return;
    }

    /* choices and interactions: no line on screen, the prompt speaks */
    curSpeaker = null;
    typing = false;
    $("skipBtn").hidden = true;
    if (cur.kind === "choice") renderChoice(cur.choice);
    else renderInteraction(cur.name);
    armChoices(cur.kind + ":" + s.scene + ":" + (cur.name || ""));
  }

  function promptText(text) {
    $("speaker").textContent = tr(STORY.cast.note.name);
    $("speaker").style.color = STORY.cast.note.tint;
    $("dialogueBox").classList.add("is-note");
    curSpeaker = "note";
    say("P:" + st().scene + ":" + text, text, null, null, true);
  }

  function next() {
    if (typing) { finishTyping(); return; }
    if (curKind !== "line") return;
    LOGIC.advance(st());
    render();
  }

  function renderChoice(choice) {
    promptText(tr(choice.prompt));
    choice.options.forEach((o, i) => addChoice(tr(o.label), o.sub ? tr(o.sub) : null, () => {
      LOGIC.choose(st(), o.id);
      render();
    }, { key: i + 1, primary: i === 0 }));
    $("hint").textContent = ui().hint;
  }

  function act(action) {
    const s = st();
    const changed = LOGIC.act(s, action);
    if (action.type === "inspect") startFx("inspect", { id: action.id });
    if (action.type === "camera" && changed) startFx("restore");
    if (action.type === "place" || action.type === "auto") sfx("stamp");
    if (action.type === "step" || action.type === "rewind" || action.type === "mode") sfx("relay");
    render();
  }

  function status(text) { $("status").textContent = text; }

  function renderInteraction(name) {
    const u = ui();
    const s = st();
    $("hint").textContent = u.hint;

    if (name === "inspect") {
      promptText(u.inspectPrompt);
      STORY.inspect.forEach((o, i) => addChoice(tr(o.label),
        s.inspected[o.id] ? "✓ " + u.inspectDone : null,
        () => act({ type: "inspect", id: o.id }), { key: i + 1, primary: !LOGIC.canContinue(s) && i === 0 }));
      if (LOGIC.canContinue(s)) addChoice(u.cont, null, () => act({ type: "continue" }), { key: "↵", primary: true, cls: "next" });
      return;
    }

    if (name === "camera") {
      promptText(u.cameraPrompt);
      [["his", u.camHis, u.camShowHis], ["hers", u.camHers, u.camShowHers]].forEach(([cam, restore, view], i) => {
        const done = s.cams[cam];
        addChoice(done ? view : restore, null, () => act({ type: "camera", cam: cam }),
                  { key: i + 1, pressed: done ? s.camView === cam : null, primary: !LOGIC.canContinue(s) && i === 0 });
      });
      if (LOGIC.canContinue(s)) addChoice(u.cont, null, () => act({ type: "continue" }), { key: "↵", primary: true, cls: "next" });
      return;
    }

    if (name === "playback") {
      const p = s.play;
      const M = STORY.moments[p.moment];
      promptText(u.playPrompt);
      status(u.momentOf(p.moment + 1, STORY.moments.length) + " · " + tr(p.mode === "room" ? M.room : M.trace));
      const r1 = row("transport");
      addChoice(u.rewind, null, () => act({ type: "rewind" }), { into: r1, disabled: p.moment === 0, cls: "small" });
      addChoice(u.stepBack, null, () => act({ type: "step", dir: -1 }), { into: r1, disabled: p.moment === 0, cls: "small", key: 1 });
      addChoice(u.stepFwd, null, () => act({ type: "step", dir: 1 }), { into: r1, disabled: p.moment === STORY.moments.length - 1, cls: "small", key: 2,
                                                                          primary: !p.found });
      addChoice(p.mode === "room" ? u.showTrace : u.showRoom, null, () => act({ type: "mode" }), { key: 3, pressed: p.mode === "room" });
      if (p.found) addChoice(u.cont, null, () => act({ type: "continue" }), { key: "↵", primary: true, cls: "next" });
      return;
    }

    if (name === "stamps") {
      const sp = s.stamps;
      promptText(u.stampPrompt);
      const subs = u.stampSubs[s.choices.sig] || u.stampSubs.fold;
      const where = (p) => (p ? u.position(p.x + 1, p.y + 1) : "—");
      status(sp.done ? "" : (sp.sel ? u.stampHeld(sp.sel === "a" ? "V-TGM" : "R-3MI") + " · " + where(sp.cur) : u.stampNone) +
             (sp.a ? " · V-TGM: " + where(sp.a) : "") + (sp.b ? " · R-3MI: " + where(sp.b) : ""));
      $("hint").textContent = u.stampKeys;
      if (!sp.done) {
        const r1 = row("pick");
        addChoice(u.stampA, subs.a, () => act({ type: "select", which: "a" }), { into: r1, key: 1, pressed: sp.sel === "a", cls: "pick-a",
                                                                                 primary: !sp.sel && !sp.a });
        addChoice(u.stampB, subs.b, () => act({ type: "select", which: "b" }), { into: r1, key: 2, pressed: sp.sel === "b", cls: "pick-b",
                                                                                 primary: !sp.sel && !!sp.a && !sp.b });
        const r2 = row("pad");
        const mv = (dx, dy) => () => act({ type: "move", dx: dx, dy: dy });
        addChoice(u.moveLeft, null, mv(-1, 0), { into: r2, aria: u.moveLeftL, disabled: !sp.sel, cls: "arrow" });
        addChoice(u.moveUp, null, mv(0, -1), { into: r2, aria: u.moveUpL, disabled: !sp.sel, cls: "arrow" });
        addChoice(u.moveDown, null, mv(0, 1), { into: r2, aria: u.moveDownL, disabled: !sp.sel, cls: "arrow" });
        addChoice(u.moveRight, null, mv(1, 0), { into: r2, aria: u.moveRightL, disabled: !sp.sel, cls: "arrow" });
        addChoice(u.place, null, () => act({ type: "place" }), { into: r2, disabled: !sp.sel, primary: !!sp.sel, cls: "place" });
        const r3 = row("tools");
        addChoice(u.undo, null, () => act({ type: "undo" }), { into: r3, disabled: !sp.hist.length, cls: "small" });
        addChoice(u.reset, null, () => act({ type: "reset" }), { into: r3, disabled: !sp.a && !sp.b, cls: "small" });
        addChoice(u.auto, null, () => act({ type: "auto" }), { into: r3, cls: "small" });
      } else {
        addChoice(u.cont, null, () => act({ type: "continue" }), { key: "↵", primary: true, cls: "next" });
      }
    }
  }

  function updateChapterTag(sc) {
    const u = ui();
    const n = sc.chapter;
    $("chapterTag").textContent = n >= 1 && n <= 3 ? u.recordN + " " + n + "/3 · " + u.records[n - 1] : u.fileTitle;
  }

  /* ------------------------------------------------------------------
   * The file panel: a compact record of every choice
   * ------------------------------------------------------------------ */
  function updateFile() {
    const u = ui(), s = st();
    $("fileTitle").textContent = u.fileTitle;
    $("fileSub").textContent = s.finished ? u.fileSubDone : u.fileSub;
    const list = $("fileRecords");
    list.replaceChildren();
    const item = (label, value, done) => {
      const li = document.createElement("li");
      li.className = done ? "done" : "";
      const b = document.createElement("b");
      b.textContent = label;
      const sp = document.createElement("span");
      sp.textContent = value;
      li.append(b, sp);
      list.appendChild(li);
    };
    item(u.opening, s.choices.sig ? u.sigNames[s.choices.sig] : u.open, !!s.choices.sig);
    [1, 2, 3].forEach((n) => {
      const detail = n === 1 ? (s.choices.first ? u.camNames[s.choices.first] : "")
                   : n === 2 ? (s.choices.note ? u.noteNames[s.choices.note] : "")
                   : (s.choices.souvenir ? u.souvenirNames[s.choices.souvenir] : "");
      item(u.recordN + " " + n + " · " + u.records[n - 1],
           (s.records[n] ? u.filed : u.open) + (detail ? " · " + detail : ""), s.records[n]);
    });
    const counter = s.finished ? 3 : (curView.counter || 0);
    $("fileCounter").textContent = u.counter + ": " + u.copiesN(counter);
    const ts = trayState();
    $("fileTray").textContent = u.tray + ": " + (ts === "done" ? u.trayDone : ts === "dest" ? u.trayDest : ts === "blink" ? u.trayBlink : u.trayIdle);

    const reveal = PROGRESS.canReveal(save);
    $("fileCoordsBtn").hidden = !reveal || screen === "reward";
    $("fileCoordsBtn").textContent = u.legacyOpen;

    const hist = save.archive || [];
    $("fileHistory").hidden = hist.length === 0;
    $("fileHistoryTitle").textContent = u.history + " (" + hist.length + ")";
    const ol = $("fileHistoryList");
    ol.replaceChildren();
    hist.slice().reverse().forEach((h) => {
      const li = document.createElement("li");
      li.textContent = [u.sigNames[h.sig], u.camNames[h.first], u.noteNames[h.note], u.souvenirNames[h.souvenir]]
        .filter(Boolean).join(" · ");
      ol.appendChild(li);
    });
  }

  /* ------------------------------------------------------------------
   * Reward
   * ------------------------------------------------------------------ */
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function renderReward() {
    const u = ui(), s = st();
    const digits = PROGRESS.finalDigits(save, GEO);
    if (!digits) { screen = "game"; render(); return; }
    if (rewardFrom === "game" && s.finished) { setRoom("archive"); AUDIO.music("final"); }
    curView = s.finished ? LOGIC.viewAt(s) : { counter: 0 };
    curPoses = { r3mi: "proud/cheer", vtgm: "happy/highfive" };
    curInteract = null;
    curSpeaker = "anlage";
    updateFile();
    persist();

    $("dialogueBox").hidden = true;
    const box2 = $("reward");
    box2.hidden = false;
    box2.replaceChildren();

    const coords = GEO.format(digits);
    const links = GEO.links(digits);
    const cfg = GEO.config;

    const head = el("h2", "reward-title", u.endingTitle + " · " + cfg.gcCode);
    box2.appendChild(head);
    if (!s.finished && save.legacy && save.legacy.finalAccess && !save.everFinished) {
      box2.appendChild(el("p", "reward-note", u.legacyNote));
    }
    box2.appendChild(el("p", "coords-label", u.coordsLabel));
    const c = el("p", "coords", coords.pretty);
    c.id = "coordsText";
    c.tabIndex = 0;
    box2.appendChild(c);

    const actions = el("div", "reward-actions");
    const copyBtn = el("button", "btn primary", u.copy);
    copyBtn.type = "button";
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
    box2.appendChild(actions);

    const meta = el("dl", "reward-meta");
    const add = (k, v) => { const d = el("div"); d.append(el("dt", null, k), el("dd", null, v)); meta.appendChild(d); };
    add(u.posted, cfg.postedCoords);
    add(u.checksum, String(GEO.checksum(digits)));
    if (cfg.distanceFromPostedMeters > 0) add(u.distance, (cfg.distanceFromPostedMeters / 1000).toFixed(2) + " km");
    box2.appendChild(meta);
    if (cfg.hintRot13) {
      const d = el("details", "reward-hint");
      d.appendChild(el("summary", null, u.hintLabel));
      const p = el("p", null, cfg.hintRot13);
      d.addEventListener("toggle", () => { p.textContent = d.open ? GEO.rot13(cfg.hintRot13) : cfg.hintRot13; });
      d.appendChild(p);
      box2.appendChild(d);
    }

    /* the completed file: what was decided, and the outgoing mail */
    if (s.finished) {
      const file = el("div", "reward-file");
      const ul = el("ul");
      [u.sigNames[s.choices.sig], u.camNames[s.choices.first], u.noteNames[s.choices.note],
       u.souvenirNames[s.choices.souvenir], u.counter + ": " + u.copiesN(3)].forEach((t) => ul.appendChild(el("li", null, t)));
      file.appendChild(ul);
      const trayBtn = el("button", "btn tray-btn", "✉ " + u.inspectTray);
      trayBtn.type = "button";
      trayBtn.id = "trayBtn";
      trayBtn.setAttribute("aria-label", u.trayAria);
      trayBtn.setAttribute("aria-expanded", "false");
      trayBtn.setAttribute("aria-controls", "trayList");
      const tl = el("ol", "tray-list");
      tl.id = "trayList";
      tl.hidden = true;
      [["R-3MI", false], ["V-TGM", false], [u.unknown, true]].forEach(([to, odd], i) => {
        const li = el("li", odd ? "odd" : "", u.receipt(i + 1, to));
        if (odd) {
          const b = el("button", "btn small", u.inspectReceipt);
          b.type = "button";
          b.id = "receipt3";
          b.addEventListener("click", openSecret);
          li.appendChild(b);
        }
        tl.appendChild(li);
      });
      trayBtn.addEventListener("click", () => {
        sfx("paper");
        tl.hidden = !tl.hidden;
        trayBtn.setAttribute("aria-expanded", String(!tl.hidden));
      });
      file.append(trayBtn, tl);
      box2.appendChild(file);
    }

    const nav = el("div", "reward-nav");
    if (!s.finished && save.started && rewardFrom === "game") {
      const back = el("button", "btn", u.backToFile);
      back.type = "button";
      back.addEventListener("click", () => { screen = "game"; render(); });
      nav.appendChild(back);
    }
    const replay = el("button", "btn", u.replay);
    replay.type = "button";
    replay.addEventListener("click", () => {
      const midRun = save.started && !s.finished && (s.scene !== STORY.entry || s.i > 0);
      if (midRun && !confirm(u.confirmReplay)) return;
      PROGRESS.replay(save);
      resetTransient();
      screen = "game";
      persist();
      render();
    });
    nav.appendChild(replay);
    const toTitle = el("button", "btn", u.backToTitle);
    toTitle.type = "button";
    toTitle.addEventListener("click", showTitle);
    nav.appendChild(toTitle);
    const wipe = el("button", "btn danger", u.resetAll);
    wipe.type = "button";
    wipe.addEventListener("click", resetEverything);
    nav.appendChild(wipe);
    box2.appendChild(nav);
  }

  function copy(text, btn) {
    const u = ui();
    const done = (okFlag) => {
      if (okFlag) sfx("paper");
      const old = btn.textContent;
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
      setTimeout(() => { btn.textContent = old; }, 1600);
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
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => done(true), fallback);
    } else fallback();
  }

  /* ------------------------------------------------------------------
   * The third receipt
   * ------------------------------------------------------------------ */
  function openSecret() {
    save.secretSeen = true;
    persist();
    screen = "secret";
    secretShown = REDUCED ? 1 : 0;
    AUDIO.stopMusic(0.04);
    sfx("motif");
    startFx("secret");
    delete box().dataset.secret;
    render();
    clearInterval(secretTimer);
    secretTimer = setInterval(() => {
      if (secretShown >= STORY.secret.length) { clearInterval(secretTimer); return; }
      secretShown++;
      sfx("relay");
      renderSecret();
    }, REDUCED ? 900 : 1300);
  }

  function renderSecret() {
    const u = ui();
    $("reward").hidden = true;
    $("dialogueBox").hidden = false;
    $("dialogueBox").classList.remove("is-note");
    curSpeaker = "anlage";
    curInteract = null;
    $("speaker").textContent = "▒▒▒▒";
    $("speaker").style.color = "#9fd8ff";
    const lines = STORY.secret.slice(0, secretShown).map((l) => l[save.lang]);
    fullText = lines.join("\n");
    typing = false;
    $("dialogueText").textContent = fullText;
    $("dialogueSub").hidden = true;
    $("srLive").textContent = lines.length ? lines[lines.length - 1] : "";
    $("skipBtn").hidden = true;
    /* Lines arrive on a timer; the buttons are only rebuilt when they
     * change, so focus and a finger on them are not disturbed. */
    const all = secretShown >= STORY.secret.length;
    const want = (all ? "all:" : "some:") + save.lang;
    if (box().dataset.secret !== want) {
      clearChoices();
      box().dataset.secret = want;
      if (!all) {
        addChoice(u.showAll, null, () => { secretShown = STORY.secret.length; clearInterval(secretTimer); renderSecret(); }, { cls: "small" });
      }
      addChoice(u.backToFile, null, closeSecret, { key: "↵", primary: all, cls: "next" });
      armChoices("secret");
    }
    $("hint").textContent = "";
  }

  function closeSecret() {
    clearInterval(secretTimer);
    screen = "reward";
    render();
    const t = $("trayBtn");
    if (t) t.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------
   * Static interface text
   * ------------------------------------------------------------------ */
  function applyStaticText() {
    const u = ui();
    document.documentElement.lang = save.lang;
    document.title = u.cacheName;
    $("brandTitle").textContent = u.cacheName;
    $("uiSubtitle").textContent = u.sector;
    ["langBtn", "btnTitleLang"].forEach((id) => {
      $(id).textContent = u.lang;
      $(id).setAttribute("aria-label", u.langName);
    });
    ["soundBtn", "btnTitleSound"].forEach((id) => {
      $(id).textContent = "♪ " + u.sound + ": " + (save.sound ? u.on : u.off);
      $(id).setAttribute("aria-pressed", String(save.sound));
    });
    $("restartBtn").textContent = u.restart;
    $("restartBtn").setAttribute("aria-label", u.restartLabel);
    $("restartBtn").title = u.restartLabel;
    $("saveNote").textContent = storageOk ? u.saved : u.noStorage;
    $("offlineNote").textContent = u.offlineReady;
    $("disclaimer").textContent = u.disclaimer;
    $("skipBtn").textContent = u.skip;
    stage.setAttribute("aria-label", u.stageLabel + " · " + (STORY.scenes[st().scene] ? u.chapterN : ""));
    $("fileCoordsBtn").textContent = u.legacyOpen;

    const h = $("titleHeading");
    h.replaceChildren(document.createTextNode(u.cacheNameLines[0]), document.createElement("br"),
                      document.createTextNode(u.cacheNameLines[1]));
    $("titleKicker").textContent = u.motto;
    $("titleSub").textContent = u.subtitle;
    $("titleNeed").textContent = u.titleNeed;
    $("titleNote").textContent = u.disclaimer;

    const s = st();
    const inProgress = save.started && !s.finished && (s.scene !== STORY.entry || s.i > 0 || s.choices.sig);
    const cont = $("btnContinue");
    cont.hidden = !(inProgress || s.finished);
    cont.textContent = s.finished ? u.openFile : u.resume;
    const startB = $("btnStart");
    startB.textContent = inProgress || s.finished ? u.replay : u.start;
    startB.classList.toggle("primary", !(inProgress || s.finished));
    $("btnLegacy").hidden = !(PROGRESS.canReveal(save) && !s.finished);
    $("btnLegacy").textContent = u.legacyOpen;
    $("btnResetAll").hidden = !(save.started || save.everFinished || save.legacy);
    $("btnResetAll").textContent = u.resetAll;

    const notice = PROGRESS.pendingNotice(save);
    const nb = $("titleNotice");
    if (notice) {
      nb.hidden = false;
      $("titleNoticeText").textContent = notice === "legacy" ? u.legacyNote : notice === "corrupt" ? u.corruptNotice : u.freshNotice;
      $("btnNoticeOk").textContent = u.ok;
    } else nb.hidden = true;
  }

  /* ------------------------------------------------------------------
   * Wiring
   * ------------------------------------------------------------------ */
  function resetTransient() {
    Object.keys(fx).forEach((k) => delete fx[k]);
    shownKey = null; lastCueKey = null; hover = null; drag = null; focusObj = null;
    SCENES.clearParticles();
  }

  function enterGame() {
    showingTitle = false;
    save.started = true;
    $("titleScreen").hidden = true;
    $("app").hidden = false;
    displayRoom = null;
    persist();
    render();
  }

  function showTitle() {
    clearInterval(secretTimer);
    screen = "title";
    showingTitle = true;
    skipTitleIntro();
    $("app").hidden = true;
    $("titleScreen").hidden = false;
    AUDIO.music("title");
    applyStaticText();
    const b = $("btnContinue").hidden ? $("btnStart") : $("btnContinue");
    b.focus({ preventScroll: true });
  }

  function resetEverything() {
    if (!confirm(ui().confirmReset)) return;
    save = PROGRESS.resetAll(save);
    resetTransient();
    persist();
    showTitle();
  }

  function toggleLang() {
    save.lang = save.lang === "de" ? "en" : "de";
    persist();
    sfx("blip");
    if (showingTitle) applyStaticText(); else render();
  }

  function toggleSound() {
    save.sound = !save.sound;
    persist();
    AUDIO.setEnabled(save.sound);
    if (save.sound) {
      sfx("select");
      if (showingTitle) AUDIO.music("title");
      else if (screen !== "secret") AUDIO.music(screen === "reward" ? "final" : STORY.scenes[st().scene].music);
    }
    applyStaticText();
  }

  $("btnStart").addEventListener("click", () => {
    sfx("select");
    const s = st();
    const inProgress = save.started && !s.finished && (s.scene !== STORY.entry || s.i > 0 || s.choices.sig);
    if (inProgress && !confirm(ui().confirmReplay)) return;
    if (save.started || s.finished) PROGRESS.replay(save);
    resetTransient();
    PROGRESS.dismissNotice(save);
    screen = "game";
    enterGame();
  });
  $("btnContinue").addEventListener("click", () => {
    sfx("select");
    PROGRESS.dismissNotice(save);
    screen = st().finished ? "reward" : "game";
    rewardFrom = "game";
    enterGame();
  });
  $("btnLegacy").addEventListener("click", () => {
    sfx("select");
    PROGRESS.dismissNotice(save);
    screen = "reward";
    rewardFrom = "title";
    enterGame();
  });
  $("btnNoticeOk").addEventListener("click", () => {
    PROGRESS.dismissNotice(save);
    persist();
    applyStaticText();
    $("btnStart").focus();
  });
  $("btnResetAll").addEventListener("click", resetEverything);
  $("btnTitleLang").addEventListener("click", toggleLang);
  $("langBtn").addEventListener("click", toggleLang);
  $("btnTitleSound").addEventListener("click", toggleSound);
  $("soundBtn").addEventListener("click", toggleSound);
  $("restartBtn").addEventListener("click", () => {
    if (!confirm(ui().confirmReplay)) return;
    PROGRESS.replay(save);
    resetTransient();
    screen = "game";
    persist();
    render();
  });
  $("fileCoordsBtn").addEventListener("click", () => {
    rewardFrom = "game";
    screen = "reward";
    render();
  });
  $("skipBtn").addEventListener("click", () => finishTyping());
  $("dialogueText").addEventListener("click", () => {
    if (screen !== "game") return;
    if (typing) finishTyping();
    else if (curKind === "line" && performance.now() >= guardUntil) next();
  });
  $("titleScreen").addEventListener("pointerdown", skipTitleIntro);

  /* ---------------- pointer on the stage ---------------- */
  function stagePoint(e) {
    const r = stage.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (SCENES.W / r.width), y: (e.clientY - r.top) * (SCENES.H / r.height) };
  }

  stage.addEventListener("pointermove", (e) => {
    lastKeyboard = false;
    const p = stagePoint(e);
    if (drag) { drag.x = p.x; drag.y = p.y; return; }
    hover = SCENES.hitTest(buildVM(), p.x, p.y);
    stage.style.cursor = hover ? "pointer" : "default";
  });
  stage.addEventListener("pointerleave", () => { hover = null; });
  stage.addEventListener("pointercancel", () => { if (drag) { drag = null; render(); } });
  stage.addEventListener("pointerdown", (e) => {
    lastKeyboard = false;
    if (screen !== "game") return;
    const p = stagePoint(e);
    const hit = SCENES.hitTest(buildVM(), p.x, p.y);
    if (curInteract === "stamps" && (hit === "pada" || hit === "padb")) {
      const which = hit === "pada" ? "a" : "b";
      LOGIC.act(st(), { type: "select", which: which });
      drag = { x: p.x, y: p.y, which: which, moved: false, sx: p.x, sy: p.y };
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
      sfx("blip");
      render();
      e.preventDefault();
    }
  });
  stage.addEventListener("pointerup", (e) => {
    if (screen !== "game") return;
    const p = stagePoint(e);
    if (drag) {
      const d = drag;
      drag = null;
      const moved = Math.abs(p.x - d.sx) + Math.abs(p.y - d.sy) > 6;
      if (moved && SCENES.hitTest(buildVM(), p.x, p.y) === "field") {
        act({ type: "place", which: d.which, at: SCENES.gridPoint(p.x, p.y) });
      } else render();
      return;
    }
    const hit = SCENES.hitTest(buildVM(), p.x, p.y);
    if (curInteract === "inspect" && hit && hit !== "field") { act({ type: "inspect", id: hit }); return; }
    if (curInteract === "stamps" && hit === "field") {
      const s = st().stamps;
      if (s.sel || (!s.a || !s.b)) act({ type: "place", at: SCENES.gridPoint(p.x, p.y) });
      return;
    }
    /* anywhere else on the stage during a line: same as tapping the text */
    if (curKind === "line" && !curInteract) {
      if (typing) finishTyping();
      else if (performance.now() >= guardUntil) next();
    }
  });

  /* ---------------- keyboard ---------------- */
  document.addEventListener("pointerdown", () => { lastKeyboard = false; }, true);
  document.addEventListener("keydown", (e) => {
    lastKeyboard = true;
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    const onControl = tag === "BUTTON" || tag === "A" || tag === "SUMMARY" || tag === "INPUT" || tag === "TEXTAREA";
    const inGame = box().contains(document.activeElement);
    if (e.key === "Tab") gameKey = false;
    else if (/^[1-9]$/.test(e.key) || /^Arrow/.test(e.key) || e.key === "u" || e.key === "U" ||
             ((e.key === "Enter" || e.key === " ") && (!onControl || inGame))) gameKey = true;
    else if (e.key === "Enter" || e.key === " ") gameKey = false;
    if (e.key === "Enter" || e.key === " ") {
      if (e.repeat) { e.preventDefault(); return; }
    }

    if (showingTitle) {
      if ((e.key === "Enter" || e.key === " ") && !onControl) {
        e.preventDefault();
        if (titlePhase !== "ready") skipTitleIntro();
        else ($("btnContinue").hidden ? $("btnStart") : $("btnContinue")).click();
      }
      return;
    }

    if (screen === "secret" && e.key === "Escape") { closeSecret(); return; }

    /* Enter on a focused top-bar control is that control's business. */
    if (typing && (e.key === "Enter" || e.key === " ") && (!onControl || inGame)) {
      e.preventDefault();
      finishTyping();
      return;
    }

    if (curInteract === "stamps" && screen === "game") {
      const s = st().stamps;
      const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (moves[e.key] && s && s.sel && !s.done) {
        e.preventDefault();
        act({ type: "move", dx: moves[e.key][0], dy: moves[e.key][1] });
        focusPrimary();
        return;
      }
      if ((e.key === "u" || e.key === "U") && tag !== "INPUT" && tag !== "TEXTAREA" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        act({ type: "undo" });
        focusPrimary();
        return;
      }
      if ((e.key === "Enter" || e.key === " ") && !onControl && s && s.sel) {
        e.preventDefault();
        act({ type: "place" });
        return;
      }
    }

    if (/^[1-9]$/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const b = box().querySelector('button[data-key="' + e.key + '"]:not([disabled])');
      if (b) { e.preventDefault(); b.click(); focusPrimary(); }
      return;
    }
    if ((e.key === "Enter" || e.key === " ") && !onControl) {
      const b = box().querySelector("button[data-primary]:not([disabled])");
      if (b) { e.preventDefault(); b.click(); }
    }
  });

  /* ------------------------------------------------------------------ */
  AUDIO.setEnabled(save.sound);
  applyStaticText();
  const s0 = st();
  if (REDUCED) skipTitleIntro();
  else if (save.started || save.legacy) { titlePhase = "logo"; titleClock = 0; }
  renderTitle();
  requestAnimationFrame(loop);
  AUDIO.music("title");

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) AUDIO.stopMusic(0.3);
    else if (save.sound && screen !== "secret") {
      AUDIO.music(showingTitle ? "title" : screen === "reward" ? "final" : STORY.scenes[s0.scene] ? STORY.scenes[st().scene].music : "archive");
    }
  });

  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
  }
})();
