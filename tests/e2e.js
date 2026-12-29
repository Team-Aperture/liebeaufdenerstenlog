/* =====================================================================
 * tests/e2e.js — plays the real page in a headless browser.
 *
 *   node tests/e2e.js            (needs Playwright + Chromium installed)
 *   SHOTS=/some/dir node tests/e2e.js   also saves screenshots there
 *
 * Starts its own static server (also under a sub-path, the way GitHub
 * Pages hosts a project), then plays two contrasting routes start to
 * finish: one keyboard-only on a desktop in German with the typewriter
 * running, one touch-only on a phone in English with reduced motion,
 * looking at everything on the way. It also reloads and switches
 * language in the middle of lines, choices and boards, measures the
 * layout on six screens, loads old, broken and blocked saves, and comes
 * back as a visitor whose browser still has an earlier release stored.
 *
 * It never prints the coordinates: it only checks that the page shows
 * exactly what the decoder in the page produces. Screenshots blank the
 * coordinate box. The owner-setup test uses made-up coordinates.
 * ===================================================================== */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const cp = require("child_process");

let chromium;
try { ({ chromium } = require("playwright")); }
catch (_) {
  console.log("Playwright is not installed here; skipping the browser tests.");
  process.exit(0);
}

const ROOT = path.resolve(__dirname, "..");
const SHOTS = process.env.SHOTS || null;
const KEY = "liebe-auf-den-ersten-log/";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
                ".webmanifest": "application/manifest+json", ".json": "application/json", ".png": "image/png" };

function serve() {
  const srv = http.createServer((req, res) => {
    let u = decodeURIComponent(req.url.split("?")[0]);
    if (u.indexOf("/sub/") === 0) u = u.slice(4);          /* sub-path hosting */
    if (u.endsWith("/")) u += "index.html";
    const f = path.join(ROOT, path.normalize(u));
    if (f.indexOf(ROOT) !== 0 || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv)));
}

/* ------------------------------------------------------------------ */
let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.log("  ✗ " + msg); }
}
function section(t) { console.log("\n" + t); }

const MASK = ".coords{color:transparent!important;position:relative}.coords::after{content:'▒▒ ▒▒ ▒▒▒  ▒▒▒ ▒▒ ▒▒▒';color:#2c5a49;position:absolute;left:12px;top:8px}" +
             ".reward-meta dd{color:transparent!important}";

async function shot(page, name) {
  if (!SHOTS) return;
  await page.addStyleTag({ content: MASK });
  await page.screenshot({ path: path.join(SHOTS, name + ".png") });
}

function watch(page, label) {
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(label + " console: " + m.text()); });
  page.on("pageerror", (e) => errors.push(label + " pageerror: " + e.message));
  return errors;
}

/** What the page shows right now, read from the document and from the save it keeps. */
async function probe(page) {
  return page.evaluate((KEYP) => {
    const $ = (id) => document.getElementById(id);
    const vis = (id) => { const e = $(id); return !!e && !e.hidden; };
    const raw = localStorage.getItem(KEYP + "v5");
    const save = raw ? JSON.parse(raw) : null;
    const s = save && save.story;
    const next = document.querySelector("#choices .next");
    const title = !$("titleScreen").hidden;
    let kind = "none";
    if (title) kind = "title";
    else if (vis("reward")) kind = "reward";
    else if (vis("menu")) kind = "menu";
    else if (vis("protocol")) kind = "protocol";
    else if (vis("boardPanel")) kind = "board";
    else if ($("dialogue").classList.contains("room")) kind = "room";
    else if (next) kind = "line";
    else if (document.querySelector("#choices button[data-key]")) kind = "choice";
    return {
      kind: kind,
      typing: !!next && next.classList.contains("waiting"),
      speaker: $("speaker").textContent,
      text: $("lineText").textContent,
      textLang: $("lineText").lang,
      sub: $("lineSub").hidden ? null : $("lineSub").textContent,
      goal: $("goal").classList.contains("quiet") ? null : $("goalText").textContent,
      hud: $("hudStatus").textContent,
      keys: Array.from(document.querySelectorAll("#choices button[data-key]")).map((b) => b.dataset.key),
      go: !!document.querySelector("#choices .go"),
      hot: Array.from(document.querySelectorAll("#hotLayer .hot")).map((b) => ({ id: b.dataset.id, fresh: b.classList.contains("fresh"), target: b.classList.contains("target") })),
      boardDone: vis("boardNext"),
      boardTitle: $("boardTitle").textContent,
      status: Array.from(document.querySelectorAll("#boardStatus li")).map((li) => li.firstChild.textContent),
      helpShown: document.querySelectorAll("#bHelp li").length,
      remarks: document.querySelectorAll("#boardRemarks .remark").length,
      lang: document.documentElement.lang,
      beat: s ? s.beat : -1, open: s ? s.open : null, dist: s ? s.dist : -1, finished: !!(s && s.finished),
      rec: s ? s.rec.length : 0, records: s ? s.records : null, choices: s ? s.choices : null,
      coordsBtn: vis("coordsBtn")
    };
  }, KEY);
}

/** The move that help would mark, from the rules the page itself carries. */
async function nextMove(page) {
  return page.evaluate((KEYP) => {
    const st = JSON.parse(localStorage.getItem(KEYP + "v5")).story;
    const id = st.open, b = st.boards[id], P = PUZZLES.get(id);
    const live = P.replay(b.round, P.moves(b.st));
    if (id === "kabel") { const sw = P.nextSwap(live); return ["s" + sw[0], "s" + sw[1]]; }
    if (id === "baum") return [P.nextFlip(live)];
    return [P.nextStep(live)];
  }, KEY);
}

const wait = (page, ms) => page.waitForTimeout(ms);

/** Does the page show exactly what the decoder in it produces? (Compared inside the page; nothing is printed.) */
async function coordsMatch(page) {
  return page.evaluate(() => {
    const shown = (document.getElementById("coordsText") || {}).textContent || "";
    const want = GEO.format(GEO.digits(["petra", "nando", "mysti"])).pretty;
    return shown.length > 10 && shown === want;
  });
}

/* ==================================================================
 * A whole game, by keyboard or by touch
 * ================================================================== */
async function playThrough(page, R) {
  const log = { lines: 0, looked: 0, boards: 0, dists: [], speakersWithSub: {}, bad: [] };
  const touch = R.input === "touch";
  const press = async (sel) => { if (touch) await page.tap(sel); else { await page.focus(sel); await page.keyboard.press("Enter"); } };
  let guard = 0, lastBeat = -1;
  const lookedAt = {};
  for (;;) {
    if (++guard > 2500) { log.bad.push("the game does not end"); break; }
    const p = await probe(page);
    if (log.dists[log.dists.length - 1] !== p.dist) log.dists.push(p.dist);
    if (p.kind === "reward") break;
    if (R.onBeat && p.beat !== lastBeat) { lastBeat = p.beat; await R.onBeat(p, page); continue; }

    if (p.kind === "line") {
      if (p.typing) { if (touch) await page.tap("#lineText"); else await page.keyboard.press("Enter"); await wait(page, 30); continue; }
      log.lines++;
      /* who needs a subtitle in this language, and who must not have one */
      if (p.speaker === "R-3MI") { if ((p.sub !== null) !== (p.lang === "en")) log.bad.push("R-3MI subtitle in " + p.lang + ": " + p.text.slice(0, 40)); if (p.textLang !== "de") log.bad.push("R-3MI speaks German"); }
      if (p.speaker === "V-TGM") { if ((p.sub !== null) !== (p.lang === "de")) log.bad.push("V-TGM subtitle in " + p.lang + ": " + p.text.slice(0, 40)); if (p.textLang !== "en") log.bad.push("V-TGM speaks English"); }
      if (p.speaker === "LOG 7C" && p.sub !== null) log.bad.push("the LOG needs no subtitle");
      if (/\{[nm]\}/.test(p.text)) log.bad.push("unfilled number in: " + p.text);
      if (touch) await page.tap(log.lines % 3 === 0 ? "#lineText" : "#choices .next"); else await page.keyboard.press(log.lines % 2 ? "Enter" : "Space");
      await wait(page, touch ? 20 : 30);
      continue;
    }
    if (p.kind === "choice") {
      const k = R.pick(p) || p.keys[0];
      await wait(page, 240);
      if (touch) await page.tap('#choices button[data-key="' + k + '"]'); else await page.keyboard.press(k);
      await wait(page, 60);
      continue;
    }
    if (p.kind === "room") {
      if (!p.go) { log.bad.push("the room offers no way on at beat " + p.beat); break; }
      if (!p.goal) log.bad.push("no goal line in the room at beat " + p.beat);
      if (R.look) {
        const f = p.hot.find((h) => h.fresh && !h.target && !lookedAt[h.id + "@" + p.beat]);
        if (f) {
          lookedAt[f.id + "@" + p.beat] = 1;
          log.looked++;
          /* tap the thing itself, in the picture */
          const pt = await page.evaluate((id) => {
            const b = document.querySelector('#hotLayer .hot[data-id="' + id + '"]').getBoundingClientRect();
            return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
          }, f.id);
          await wait(page, 240);
          if (touch) await page.touchscreen.tap(pt.x, pt.y); else await page.mouse.click(pt.x, pt.y);
          await wait(page, 80);
          const after = await probe(page);
          if (after.kind === "room" && after.hot.find((h) => h.id === f.id && h.fresh)) {
            /* something nearer answered the tap: use the name list instead, as a player would */
            if (!(await page.locator("#things").isVisible())) { await press('#choices button[data-key="2"]'); await wait(page, 260); }
            await press('#things .chip[data-id="' + f.id + '"]');
            await wait(page, 80);
          }
          continue;
        }
      }
      await wait(page, 240);
      if (touch) await page.tap("#choices .go"); else await page.keyboard.press("Enter");
      await wait(page, 120);
      continue;
    }
    if (p.kind === "board") {
      if (p.boardDone) {
        log.boards++;
        if (touch) await page.tap("#boardNext"); else await page.keyboard.press("Enter");
        await wait(page, 80);
        continue;
      }
      if (R.onBoard) { const done = await R.onBoard(p, page, log); if (done) continue; }
      const keys = await nextMove(page);
      for (const k of keys) { await press('#boardTargets [data-key="' + k + '"]'); await wait(page, 25); }
      continue;
    }
    await wait(page, 60);
  }
  return log;
}

/* ================================================================== */
async function main() {
  const srv = await serve();
  const base = "http://127.0.0.1:" + srv.address().port;
  const browser = await chromium.launch();
  const allErrors = [];

  /* ---------------- Route A ---------------- */
  section("Route A · keyboard only · desktop 1280×800 · Deutsch · typewriter on");
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "de-DE" });
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "A"));
    await page.goto(base + "/index.html");
    await page.waitForSelector(".title.ready");
    ok(await page.evaluate(() => document.documentElement.lang) === "de", "German device: German game");
    ok(await page.locator("#btnStart").isVisible() && !(await page.locator("#btnContinue").isVisible()), "a new player sees one way in");
    ok(!(await page.locator("#btnCoords").isVisible()), "no target data offered before playing");
    await shot(page, "a00-title");
    await page.click("#btnTitleSound"); await wait(page, 100);
    ok(/Ton: an/.test(await page.locator("#btnTitleSound").textContent()) && await page.evaluate(() => AUDIO.isEnabled()), "sound can be switched on, and the whole route is played with it on");
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press("Enter");
    await wait(page, 500);
    let p = await probe(page);
    ok(p.kind === "line" && p.speaker === "LOG 7C", "Enter on the title starts the game with the LOG");
    ok(!p.coordsBtn, "no target data button at the start");
    await shot(page, "a01-first-line");

    let helped = false, closedOnce = false, undone = false, shots = {};
    const log = await playThrough(page, {
      input: "keys", look: false,
      pick: (q) => (q.beat <= 2 && q.keys.length === 2 ? "2" : q.keys.length === 3 && q.beat <= 3 ? "2" : "3"),
      onBoard: async (q, pg) => {
        if (SHOTS && !shots[q.boardTitle]) { shots[q.boardTitle] = 1; await shot(pg, "a-board-" + Object.keys(shots).length); }
        if (q.open === "kabel" && /ZWÖLF/.test(q.boardTitle)) {
          if (!helped) {
            helped = true;
            ok(q.status.some((t) => /11 Kreuzungen/.test(t)), "the real panel starts with eleven crossings");
            await pg.keyboard.press("h"); await wait(pg, 60);
            await pg.keyboard.press("h"); await wait(pg, 60);
            const h2 = await probe(pg);
            ok(h2.helpShown === 2 && h2.remarks >= 1, "H asks for help: two stages on screen, the LOG remarks on it");
            return true;
          }
          if (!undone) {
            undone = true;
            const keys = await nextMove(pg);
            for (const k of keys) { await pg.focus('#boardTargets [data-key="' + k + '"]'); await pg.keyboard.press("Enter"); await wait(pg, 30); }
            const a = await probe(pg);
            await pg.keyboard.press("u"); await wait(pg, 60);
            const b = await probe(pg);
            ok(a.status[0] !== b.status[0] && /11 Kreuzungen/.test(b.status[0]), "U takes the swap back");
            return true;
          }
          if (!closedOnce) {
            closedOnce = true;
            await pg.keyboard.press("Escape"); await wait(pg, 200);
            const r = await probe(pg);
            ok(r.kind === "room" && /Steckfeld/.test(r.goal || ""), "Escape leaves the board; the goal line points back at it");
            await shot(pg, "a02-room-with-goal");
            await pg.keyboard.press("Enter"); await wait(pg, 200);
            const again = await probe(pg);
            ok(again.kind === "board" && again.helpShown === 2, "Enter goes back; the help read so far is still there");
            return true;
          }
        }
        return false;
      }
    });
    ok(log.bad.length === 0, "nothing odd on the way (" + log.bad.slice(0, 3).join(" | ") + ")");
    ok(log.lines >= 105 && log.lines <= 130, "about 115 lines on the main path (" + log.lines + ")");
    ok(log.boards === 6, "six rounds on three boards (" + log.boards + ")");
    ok(log.dists.join() === "0,3,2,1,0", "the distance goes 0, 3, 2, 1, 0 (" + log.dists.join() + ")");
    p = await probe(page);
    ok(p.kind === "reward" && p.finished, "the ending opens the target data by itself");
    ok(p.choices.knopf === "rot" && p.choices.hallo === "zusammen" && p.choices.sign === "trau", "choices as pressed");
    ok(await coordsMatch(page), "the coordinates shown are the decoder's");
    ok(await page.evaluate(() => document.querySelectorAll(".reward-actions a[href]").length >= 3), "map links are there");
    await page.focus("#copyBtn"); await page.keyboard.press("Enter"); await wait(page, 150);
    ok(await page.evaluate(async () => (await navigator.clipboard.readText()) === document.getElementById("coordsText").textContent), "copy puts exactly the shown coordinates on the clipboard");
    ok(/Kopiert/.test(await page.locator("#copyBtn").textContent()), "and says so");
    await shot(page, "a03-reward");
    await page.keyboard.press("Escape"); await wait(page, 200);
    p = await probe(page);
    ok(p.kind === "room" && p.coordsBtn && /freigegeben/.test(p.goal || ""), "Escape closes it; the room is free and the button stays");
    ok(p.hot.filter((h) => h.fresh).length >= 7, "the room has new things to say after the ending");
    await shot(page, "a04-free-room");
    /* the epilogue: the sign */
    await page.keyboard.press("2"); await wait(page, 300);
    await page.focus('#things .chip[data-id="sign"]'); await page.keyboard.press("Enter"); await wait(page, 200);
    p = await probe(page);
    ok(p.kind === "line" && /NEUE AMTLICHE FASSUNG/.test(p.text + (await page.evaluate(() => document.getElementById("srLive").textContent))), "the motto has been approved");
    for (let i = 0; i < 12 && (await probe(page)).kind === "line"; i++) { await page.keyboard.press("Enter"); await wait(page, 50); }
    /* menu and record */
    await page.keyboard.press("Escape"); await wait(page, 150);
    ok((await probe(page)).kind === "menu", "Escape opens the menu");
    ok(await page.evaluate(() => document.getElementById("play").inert && document.activeElement.id === "menuContinue"), "the game behind it is inert and focus is in the menu");
    await page.focus("#menuProtocol"); await page.keyboard.press("Enter"); await wait(page, 150);
    const rec = await page.evaluate(() => Array.from(document.querySelectorAll("#protocolList li")).map((li) => li.textContent));
    ok(rec.length >= 10 && /BEFÖRDERT/.test(rec[0]) && rec.some((t) => /TRAUZEUGENPERSON/.test(t)) && rec.some((t) => /ROTER KNOPF: 1\.207/.test(t)), "the record lists what was done (" + rec.length + " lines)");
    await shot(page, "a05-record");
    await page.keyboard.press("Escape"); await wait(page, 100);
    await page.keyboard.press("Escape"); await wait(page, 100);
    ok((await probe(page)).kind === "room", "Escape, Escape: back in the room");
    /* reload at the end, then play again */
    await page.reload(); await page.waitForSelector(".title.ready");
    ok(await page.locator("#btnContinue").isVisible() && await page.locator("#btnCoords").isVisible(), "after a reload the title offers to look around and the target data");
    await page.click("#btnCoords"); await wait(page, 250);
    ok(await coordsMatch(page), "target data straight from the title");
    await page.click("#rewardBack"); await wait(page, 200);
    ok(await page.locator("#titleScreen").isVisible(), "and back to the title");
    await page.click("#btnStart"); await wait(page, 400);
    p = await probe(page);
    ok(p.beat === 0 && p.kind === "line" && p.coordsBtn, "playing again starts over and keeps the target data open");
    /* a run in progress asks first, in the page itself */
    for (let i = 0; i < 3; i++) { await page.keyboard.press("Enter"); await wait(page, 40); await page.keyboard.press("Enter"); await wait(page, 60); }
    await page.keyboard.press("Escape"); await wait(page, 120);
    await page.click("#menuReplay"); await wait(page, 120);
    ok(await page.locator("#confirm").isVisible() && await page.evaluate(() => document.activeElement.id === "confirmNo" && document.getElementById("app").inert), "starting over in the middle of a run asks first; the safe answer has the focus");
    await page.keyboard.press("Escape"); await wait(page, 120);
    ok(!(await page.locator("#confirm").isVisible()) && (await probe(page)).kind === "menu" && (await probe(page)).rec >= 1, "Escape says no and changes nothing");
    await page.click("#menuLang"); await wait(page, 120);
    ok((await probe(page)).lang === "en" && /Language: English/.test(await page.locator("#menuLang").textContent()), "the menu switches language too");
    await page.click("#menuLang"); await wait(page, 120);
    await page.click("#menuReplay"); await wait(page, 120);
    await page.click("#confirmYes"); await wait(page, 300);
    p = await probe(page);
    ok(p.beat === 0 && p.kind === "line" && /^LOG 7C\. JÄHRLICHER/.test(p.text) && p.coordsBtn, "yes starts over");
    await ctx.close();
  }

  /* ---------------- Route B ---------------- */
  section("Route B · touch only · phone 390×844 · English · reduced motion · looking at everything");
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true,
      locale: "en-GB", reducedMotion: "reduce" });
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "B"));
    await page.goto(base + "/index.html");
    await page.waitForSelector(".title.ready");
    ok(await page.evaluate(() => document.documentElement.lang) === "en", "English device: English game");
    await page.tap("#btnStart"); await wait(page, 400);
    let p = await probe(page);
    ok(p.kind === "line" && !p.typing && p.text.length > 40, "reduced motion: the line is there at once");
    let switched = false, reloaded = false, sent = false;
    const log = await playThrough(page, {
      input: "touch", look: true,
      pick: (q) => q.keys[(q.beat + q.rec) % q.keys.length],
      onBoard: async (q, pg, lg) => {
        if (q.open === "baum" && /FIVE/.test(q.boardTitle)) {
          if (!sent) {
            sent = true;
            ok(q.remarks >= 2, "the chart greets: R-3MI likes his sorting, the LOG finds a potted plant (" + q.remarks + ")");
            ok(q.status.filter((t) => /POTTED PLANT/.test(t)).length === 3, "three of four are a plant to begin with");
            await pg.tap('#boardTargets [data-key="sub:vtgm"]'); await wait(pg, 60);
            const way = await pg.evaluate(() => Array.from(document.querySelectorAll("#bExtra li")).map((li) => li.textContent));
            ok(way.length === 6 && /DOES IT HAVE ROOTS\?/.test(way[0]) && /NEIN/.test(way[0]) && /V-TGM arrives at/.test(way[5]), "tapping a subject shows the way and the answers");
            await shot(pg, "b01-chart");
            return true;
          }
          if (!switched) {
            switched = true;
            const before = await probe(pg);
            await pg.evaluate(() => document.getElementById("langBtn").click()); await wait(pg, 120);
            const de = await probe(pg);
            ok(de.lang === "de" && de.kind === "board" && de.boardTitle !== before.boardTitle && de.status.length === before.status.length, "switching language on a board keeps the board");
            await pg.evaluate(() => document.getElementById("langBtn").click()); await wait(pg, 120);
            ok((await probe(pg)).boardTitle === before.boardTitle, "and switching back brings the same words back");
            return true;
          }
          if (!reloaded) {
            reloaded = true;
            const keys = await nextMove(pg);
            await pg.tap('#boardTargets [data-key="' + keys[0] + '"]'); await wait(pg, 60);
            const before = await probe(pg);
            await pg.reload(); await pg.waitForSelector(".title.ready");
            await pg.tap("#btnContinue"); await wait(pg, 400);
            const after = await probe(pg);
            ok(after.kind === "board" && after.status.join("|") === before.status.join("|"), "reloading in the middle of a board changes nothing on it");
            ok(after.beat === before.beat && after.rec === before.rec, "nor anywhere else");
            return true;
          }
        }
        return false;
      }
    });
    ok(log.bad.length === 0, "nothing odd on the way (" + log.bad.slice(0, 3).join(" | ") + ")");
    ok(log.looked >= 22, "everything new was looked at (" + log.looked + " looks)");
    ok(log.boards === 6, "six rounds on three boards");
    p = await probe(page);
    ok(p.kind === "reward" && p.finished && p.rec >= 22, "ending reached, the record is full (" + p.rec + ")");
    ok(await coordsMatch(page), "the coordinates shown are the decoder's");
    ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth), "nothing sticks out sideways on the target data");
    await shot(page, "b02-reward");
    await ctx.close();
  }

  /* ---------------- reloads and language in the middle of things ---------------- */
  section("In the middle of things");
  {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, locale: "de-DE", reducedMotion: "reduce" });
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "MID"));
    await page.goto(base + "/index.html");
    await page.waitForSelector(".title.ready");
    await page.click("#btnStart"); await wait(page, 300);
    for (let i = 0; i < 4; i++) { await page.keyboard.press("Enter"); await wait(page, 40); }
    const a = await probe(page);
    await page.reload(); await page.waitForSelector(".title.ready");
    ok(await page.locator("#btnContinue").isVisible(), "a started game offers Continue");
    await page.click("#btnContinue"); await wait(page, 300);
    const b = await probe(page);
    ok(b.kind === "line" && b.text === a.text && b.speaker === a.speaker, "a reload in the middle of a scene shows the same line");
    await page.click("#langBtn"); await wait(page, 120);
    const c = await probe(page);
    ok(c.lang === "en" && c.speaker === "R-3MI" && c.text === b.text && c.sub && c.sub.length > 20, "English: R-3MI keeps speaking German and gets a subtitle");
    ok(await page.evaluate(() => document.title) === "Love On The First Log", "the page title follows");
    await page.keyboard.press("Enter"); await wait(page, 80);
    const d = await probe(page);
    ok(d.speaker === "V-TGM" && d.sub === null, "English: V-TGM needs no subtitle");
    await page.keyboard.press("Enter"); await wait(page, 60);
    ok((await probe(page)).speaker !== "V-TGM", "after switching language with the button, Enter still continues the story");
    await page.click("#langBtn"); await wait(page, 120);
    /* to the first choice */
    for (let i = 0; i < 6 && (await probe(page)).kind === "line"; i++) { await page.keyboard.press("Enter"); await wait(page, 50); }
    let p = await probe(page);
    ok(p.kind === "room" && /Knöpfe/.test(p.goal), "the room, with a goal line that says what to press");
    ok(p.hot.length === 16 && p.hot.filter((h) => h.target).length === 1 && p.hot.find((h) => h.target).id === "buttons", "sixteen things, one of them the way on");
    /* a click right on the buttons in the picture */
    const pt = await page.evaluate(() => { const e = document.querySelector('#hotLayer .hot[data-id="buttons"]'); if (!e) return { x: 5, y: 5 }; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.move(pt.x, pt.y); await wait(page, 80);
    ok(await page.evaluate(() => { const e = document.querySelector('#hotLayer .hot[data-id="buttons"]'); return !!e && e.classList.contains("on"); }), "pointing at a thing names it");
    await page.mouse.click(pt.x, pt.y); await wait(page, 250);
    p = await probe(page);
    ok(p.kind === "choice" && p.keys.length === 2, "clicking the buttons in the picture asks green or red");
    await page.reload(); await page.waitForSelector(".title.ready");
    await page.click("#btnContinue"); await wait(page, 300);
    p = await probe(page);
    ok(p.kind === "choice" && p.keys.length === 2, "a reload in the middle of a choice shows the choice again");
    await page.keyboard.press("1"); await wait(page, 150);
    p = await probe(page);
    ok(p.kind === "line" && /^GRÜN/.test(p.text), "1 presses green");
    await ctx.close();
  }

  /* ---------------- layout ---------------- */
  section("Layout on six screens");
  {
    const screens = [
      ["phone 360×640", 360, 640, 3, true], ["phone 390×844", 390, 844, 3, true], ["phone on its side 844×390", 844, 390, 3, true],
      ["tablet 768×1024", 768, 1024, 2, true], ["laptop 1280×720", 1280, 720, 1, false], ["desktop 1920×1080", 1920, 1080, 1, false]
    ];
    /* the longest thing anybody says, in the language that needs a subtitle for it */
    const story = (beat, extra) => Object.assign({ beat: beat, dist: 3, choices: { knopf: "rot", hallo: "zusammen" } }, extra || {});
    for (const [name, w, h, dpr, touch] of screens) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, locale: "en-GB", reducedMotion: "reduce" });
      const page = await ctx.newPage();
      allErrors.push(...watch(page, name));
      await page.goto(base + "/index.html");
      const load = async (st) => {
        await page.evaluate(([k, s]) => localStorage.setItem(k + "v5", JSON.stringify({ v: 5, lang: "en", started: true, story: s })), [KEY, st]);
        await page.reload(); await page.waitForSelector(".title.ready");
        const t = await page.evaluate(() => { const c = document.getElementById("titleCanvas").getBoundingClientRect(); return { w: c.width, right: c.right, sw: document.scrollingElement.scrollWidth }; });
        ok(Math.abs((t.w * dpr / 320) - Math.round(t.w * dpr / 320)) < 0.02 && t.right <= w + 1, name + ": the title badge is drawn in whole device pixels and fits");
        await (touch ? page.tap("#btnContinue") : page.click("#btnContinue")); await wait(page, 350);
      };
      /* a long line with a subtitle: R-3MI's longest in the finale */
      await load({ beat: 12, dist: 0, play: { key: "fin.result", i: 3 }, crt: "ergebnis", choices: { knopf: "rot", hallo: "zusammen" } });
      const m = await page.evaluate(() => {
        const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
        const nx = document.querySelector("#choices .next").getBoundingClientRect();
        return { frame: r("stageFrame"), canvas: r("stage"), dlg: r("dialogue"), next: { t: nx.top, b: nx.bottom, l: nx.left, r: nx.right }, sw: document.scrollingElement.scrollWidth,
                 iw: window.innerWidth, ih: window.innerHeight, cw: document.getElementById("stage").width, sub: !document.getElementById("lineSub").hidden,
                 text: document.getElementById("lineText").textContent.length };
      });
      const scale = m.canvas.w * dpr / m.cw;
      ok(Math.abs(scale - Math.round(scale)) < 0.02 && scale >= 2, name + ": one room pixel is " + scale.toFixed(2) + " device pixels, a whole number");
      ok(m.sw <= m.iw, name + ": nothing sticks out sideways");
      ok(m.frame.l >= -1 && m.frame.r <= m.iw + 1 && m.frame.t >= 0 && m.frame.b <= m.ih + 1, name + ": the whole room is on screen");
      ok(m.frame.w >= Math.min(m.iw, 270) * 0.72, name + ": the room uses the width it has (" + Math.round(m.frame.w) + " of " + m.iw + ")");
      ok(m.sub && m.text > 150, name + ": a long line with its subtitle is showing");
      ok(m.next.b <= m.ih + 1 && m.next.t >= m.frame.t && m.next.r <= m.iw + 1, name + ": the way on is on screen even under the longest line");
      ok(m.next.b - m.next.t >= 40, name + ": and big enough for a thumb");
      if (name === "phone 360×640" || name === "laptop 1280×720") await shot(page, "l-line-" + w);
      /* the room with everything in it */
      await load(story(6, { dist: 2, crt: "m1ok" }));
      const hot = await page.evaluate(() => {
        const f = document.getElementById("stageFrame").getBoundingClientRect();
        return Array.from(document.querySelectorAll("#hotLayer .hot")).map((b) => { const r = b.getBoundingClientRect(); return { id: b.dataset.id, inX: r.left >= f.left - 2 && r.right <= f.right + 2, inY: r.top >= f.top - 2 && r.bottom <= f.bottom + 2, w: r.width, h: r.height }; });
      });
      ok(hot.length === 16 && hot.every((x) => x.inX && x.inY && x.w >= 8 && x.h >= 8), name + ": all sixteen things lie inside the picture (" + hot.filter((x) => !(x.inX && x.inY)).map((x) => x.id).join() + ")");
      const go = await page.evaluate(() => { const b = document.querySelector("#choices .go").getBoundingClientRect(); return b.bottom <= window.innerHeight + 1 && b.height >= 40; });
      ok(go, name + ": the button that moves the story on is on screen in the room");
      /* each board */
      for (const [id, beat] of [["kabel", 4], ["baum", 7], ["weg", 10]]) {
        const boards = {}; boards[id] = { round: 1 };
        await load(story(beat, { open: id, dist: 3, boards: boards }));
        const bm = await page.evaluate(() => {
          const cv = document.getElementById("boardCanvas"), c = cv.getBoundingClientRect(), pn = document.getElementById("boardPanel");
          const ts = Array.from(document.querySelectorAll("#boardTargets .target")).map((t) => { const r = t.getBoundingClientRect(); return { w: r.width, h: r.height, l: r.left, r: r.right }; });
          return { w: c.width, l: c.left, r: c.right, t: c.top, cw: cv.width, iw: window.innerWidth, sw: pn.scrollWidth, pw: pn.clientWidth, ts: ts,
                   goalTop: document.getElementById("bGoal").getBoundingClientRect().top, hasSteps: document.querySelectorAll("#bSteps li").length, legend: document.querySelectorAll("#bLegend li").length };
        });
        const bs = bm.w * dpr / bm.cw;
        ok(Math.abs(bs - Math.round(bs)) < 0.02 && bs / dpr >= 1.6, name + ": " + id + " is drawn at " + bs.toFixed(2) + " device pixels per pixel (" + (bs / dpr).toFixed(2) + " on screen)");
        ok(bm.l >= 0 && bm.r <= bm.iw + 1 && bm.sw <= bm.pw + 1, name + ": " + id + " fits the width");
        ok(bm.ts.length >= 5 && bm.ts.every((t) => Math.min(t.w, t.h) >= 30), name + ": " + id + ": everything that can be pressed is at least 30 px (" + Math.round(Math.min.apply(null, bm.ts.map((t) => Math.min(t.w, t.h)))) + ")");
        ok(bm.goalTop < 400 && bm.hasSteps >= 3 && bm.legend >= 3, name + ": " + id + ": goal, steps and legend are there, the goal near the top");
        if (name === "phone 360×640" || name === "laptop 1280×720") await shot(page, "l-" + id + "-" + w);
      }
      await ctx.close();
    }
  }

  /* ---------------- names, roles, focus ---------------- */
  section("Names and focus");
  {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, locale: "de-DE", reducedMotion: "reduce" });
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "A11Y"));
    await page.goto(base + "/index.html");
    const nameless = () => page.evaluate(() => Array.from(document.querySelectorAll("button, a[href], summary")).filter((e) => e.offsetParent !== null || e.classList.contains("hot"))
      .filter((e) => !((e.textContent || "").trim() || e.getAttribute("aria-label"))).map((e) => e.id || e.className));
    ok((await nameless()).length === 0, "title: every control has a name");
    await page.evaluate((k) => localStorage.setItem(k + "v5", JSON.stringify({ v: 5, lang: "de", started: true, story: { beat: 6, dist: 2, crt: "m1ok", choices: { knopf: "gruen", hallo: "formal" } } })), KEY);
    await page.reload(); await page.waitForSelector(".title.ready");
    await page.click("#btnContinue"); await wait(page, 300);
    ok((await nameless()).length === 0, "room: every control has a name (" + (await nameless()).join() + ")");
    ok(await page.evaluate(() => document.getElementById("stage").getAttribute("role") === "img" && !!document.getElementById("stage").getAttribute("aria-label")), "the picture of the room is described");
    /* Tab reaches the things in the room; the way on comes first */
    await page.focus("#langBtn");
    await page.keyboard.press("Tab");
    const first = await page.evaluate(() => ({ cls: document.activeElement.className, id: document.activeElement.dataset.id }));
    ok(/\bhot\b/.test(first.cls) && first.id === "chart", "Tab from the top bar lands on the thing that moves the story on (" + first.id + ")");
    await page.keyboard.press("Enter"); await wait(page, 250);
    let p = await probe(page);
    ok(p.kind === "line" && /^MESSUNG 2/.test(p.text), "Enter on it starts the measurement");
    for (let i = 0; i < 12 && (await probe(page)).kind === "line"; i++) { await page.keyboard.press("Enter"); await wait(page, 50); }
    p = await probe(page);
    ok(p.kind === "board", "the board opens by itself after its introduction");
    ok(await page.evaluate(() => { const d = document.getElementById("boardPanel"); return d.getAttribute("role") === "dialog" && d.getAttribute("aria-modal") === "true" && !!document.getElementById(d.getAttribute("aria-labelledby")).textContent; }), "the board is a labelled dialog");
    ok(await page.evaluate(() => document.getElementById("play").inert && document.querySelector(".hud").inert), "what lies behind it cannot be reached");
    ok(await page.evaluate(() => document.getElementById("boardTargets").contains(document.activeElement)), "focus is on the board");
    ok((await nameless()).length === 0, "board: every control has a name");
    const label = await page.evaluate(() => document.querySelector('#boardTargets [data-key="q0"]').getAttribute("aria-label"));
    ok(/LEUCHTET DAS AUGE ROT\?/.test(label) && /JA hängt links/.test(label), "a question says in words how its signs hang");
    ok(await page.evaluate(() => /R-3MI/.test(document.getElementById("boardCanvas").getAttribute("aria-label"))), "the picture of the board is described by its status");
    await page.focus('#boardTargets [data-key="q0"]');
    await page.keyboard.press("Enter"); await wait(page, 120);
    p = await probe(page);
    ok(p.boardDone && await page.evaluate(() => document.activeElement.id === "boardNext"), "solving it by keyboard moves focus to the way on");
    await page.keyboard.press("Enter"); await wait(page, 150);
    p = await probe(page);
    ok(p.kind === "board" && /FÜNF/.test(p.boardTitle) && !p.boardDone, "Enter goes on to the real round");
    await ctx.close();
  }

  /* ---------------- line 2 of the logbook ---------------- */
  section("Line 2 of the logbook · desktop with keyboard, then a small phone by touch");
  {
    const END = { v: 5, lang: "de", started: true, story: { beat: 15, dist: 0, crt: "frei", tea: true, neon: true, finished: true, choices: { knopf: "rot", hallo: "zusammen", sign: "trau" } } };
    const seed = async (page, save) => {
      await page.goto(base + "/index.html");
      await page.evaluate(([k, s]) => { localStorage.clear(); localStorage.setItem(k + "v5", JSON.stringify(s)); }, [KEY, save]);
      await page.reload(); await page.waitForSelector(".title.ready");
    };
    const line2 = (page) => page.evaluate((KEYP) => {
      const $ = (id) => document.getElementById(id);
      const pic = $("rewardPage"), save = JSON.parse(localStorage.getItem(KEYP + "v5"));
      return {
        label: pic ? pic.getAttribute("aria-label") : "", role: pic ? pic.getAttribute("role") : "",
        value: $("line2Input") ? $("line2Input").value : null,
        named: !!document.querySelector('label[for="line2Input"]') && document.querySelector('label[for="line2Input"]').textContent.trim().length > 3,
        hint: $("line2Hint") ? $("line2Hint").textContent : "",
        said: Array.from(document.querySelectorAll("#line2Said .remark")).map((r) => ({ who: r.querySelector(".remark-name").textContent, text: r.querySelector(".remark-text").textContent })),
        markup: document.querySelectorAll("#line2Said .remark-text *, #line2Said b, #line2Said img").length,
        saved: save.line2, rec: save.story.rec || [],
        pic: pic ? pic.toDataURL() : "",
        wide: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    }, KEY);

    /* --- desktop, motion on: the pencil really writes --- */
    let ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "de-DE" });
    let page = await ctx.newPage();
    allErrors.push(...watch(page, "LINE2"));
    await seed(page, END);
    await page.click("#btnCoords"); await wait(page, 350);
    let s = await line2(page);
    ok(s.role === "img" && /Zeile 2 ist frei\.$/.test(s.label) && !/Zeile 2 ist leer/.test(s.label), "the page is described, and says line 2 is free");
    ok(s.value === "" && s.named && /Bleistift/.test(s.hint) && /nur in diesem Browser/.test(s.hint), "there is a labelled field for line 2, and it says where the entry stays");
    ok(s.said.length === 0 && s.saved === "", "nothing is written and nobody comments yet");
    const lay = () => page.evaluate(() => {
      const r = (e) => e.getBoundingClientRect(), $ = (id) => document.getElementById(id);
      const h = Array.from(document.querySelectorAll("#coordsText .coords-half")).map(r), box = r($("coordsText")), pic = r($("rewardPage")), left = r(document.querySelector(".reward-left")), col = r(document.querySelector(".reward-col"));
      return { halves: h.length, whole: h.every((x) => x.height < box.height && x.left >= box.left - 0.5 && x.right <= box.right + 0.5), oneLineEach: h.every((x) => x.height <= 1.6 * parseFloat(getComputedStyle($("coordsText")).fontSize)),
               pageInColumn: pic.left >= left.left - 0.5 && pic.right <= left.right + 0.5, gap: col.left - pic.right, side: Math.abs(col.top - left.top) < 40 };
    });
    let L = await lay();
    ok(L.halves === 2 && L.whole && L.oneLineEach, "the coordinates break between north and east at most, never inside a number");
    ok(L.side && L.pageInColumn && L.gap >= 16, "desktop: the page keeps to its own column beside the coordinates (gap " + Math.round(L.gap) + "px)");
    const blinkA = s.pic; await wait(page, 600);
    ok((await line2(page)).pic !== blinkA, "the free line has a blinking cursor");
    await page.focus("#line2Input");
    await page.keyboard.type("Waldläufer 77");
    await page.keyboard.press("Enter"); await wait(page, 130);
    const early = await line2(page);
    await wait(page, 2200);
    s = await line2(page);
    ok(s.value === "WALDLÄUFER 77" && s.saved === "WALDLÄUFER 77", "Enter writes it: in capitals, saved in this browser");
    ok(early.pic !== s.pic, "the pencil writes letter by letter");
    const still = s.pic; await wait(page, 700);
    ok((await line2(page)).pic === still, "and then the page is still");
    ok(/WALDLÄUFER 77\.$/.test(s.label) && /Bleistift/.test(s.label), "the description of the page names the entry");
    ok(s.said.length === 3 && s.said[0].who === "LOG 7C" && /»WALDLÄUFER 77«/.test(s.said[0].text) && /PROBE/.test(s.said[0].text), "the LOG reads the entry back and calls it a rehearsal");
    ok(s.said[1].who === "R-3MI" && s.said[2].who === "V-TGM", "and both units have something to say");
    ok(s.rec.indexOf("line2") >= 0, "the record notes it");
    ok(await coordsMatch(page), "the coordinates are untouched by all this");
    await shot(page, "l01-line2-desktop");
    /* a name that is not the examiner's own */
    await page.fill("#line2Input", "v-tgm"); await page.click("#line2Write"); await wait(page, 1300);
    s = await line2(page);
    ok(s.saved === "V-TGM" && s.said.length === 3 && /STEHT BEREITS IN ZEILE 1/.test(s.said[0].text) && s.said[1].who === "V-TGM", "writing V-TGM gets an answer from V-TGM");
    await page.fill("#line2Input", "Prüfperson"); await page.keyboard.press("Enter"); await wait(page, 1500);
    s = await line2(page);
    ok(s.saved === "PRÜFPERSON" && /»PRÜFPERSON« IST EINE FUNKTION, KEIN NAME/.test(s.said[0].text), "a function is not a name");
    /* markup stays text */
    await page.fill("#line2Input", "<b>x</b>"); await page.keyboard.press("Enter"); await wait(page, 1200);
    s = await line2(page);
    ok(s.saved === "<B>X</B>" && s.markup === 0 && /»<B>X<\/B>«/.test(s.said[0].text), "what is typed is shown as text, never as markup");
    /* what cannot be written is not written */
    await page.fill("#line2Input", "☃☃ 🙂"); await page.keyboard.press("Enter"); await wait(page, 300);
    s = await line2(page);
    ok(s.saved === "" && s.value === "" && s.said.length === 0 && /Zeile 2 ist frei\.$/.test(s.label), "an entry of nothing leaves the line free, without comment");
    await page.keyboard.press("Enter"); await wait(page, 200);
    ok((await line2(page)).saved === "" && (await probe(page)).kind === "reward", "Enter on an empty field does nothing");
    /* it survives a reload, closing, another language and playing again */
    await page.fill("#line2Input", "Waldfee"); await page.keyboard.press("Enter"); await wait(page, 1300);
    const written = (await line2(page)).pic;
    await page.reload(); await page.waitForSelector(".title.ready");
    await page.click("#btnCoords"); await wait(page, 350);
    s = await line2(page);
    ok(s.value === "WALDFEE" && s.pic === written && s.said.length === 0, "after a reload the entry is on the page again, already written, and nobody repeats themselves");
    await page.click("#rewardBack"); await wait(page, 200);
    await page.click("#btnTitleLang"); await wait(page, 150);
    await page.click("#btnCoords"); await wait(page, 350);
    s = await line2(page);
    ok(s.value === "WALDFEE" && /Line 2 says, in pencil: WALDFEE\.$/.test(s.label) && /only in this browser/.test(s.hint), "in English the same entry, described in English");
    await page.fill("#line2Input", "R-3MI"); await page.keyboard.press("Enter"); await wait(page, 1200);
    s = await line2(page);
    ok(s.said[0].who === "LOG 7C" && /ALREADY ON LINE 1/.test(s.said[0].text) && s.said[1].who === "R-3MI" && s.said[2].who === "V-TGM", "English: writing R-3MI gets an answer from R-3MI first");
    ok(await page.evaluate(() => { const r = document.querySelectorAll("#line2Said .remark")[1]; const sub = r.querySelector(".remark-sub"); return !!sub && sub.lang === "en" && r.querySelector(".remark-text").lang === "de"; }), "R-3MI answers in German with an English subtitle, as everywhere");
    await page.click("#rewardReplay"); await wait(page, 400);
    ok((await probe(page)).beat === 0 && await page.evaluate((k) => JSON.parse(localStorage.getItem(k + "v5")).line2, KEY) === "R-3MI", "playing again keeps what is on line 2");
    await ctx.close();

    /* --- a small phone, by touch, reduced motion --- */
    ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: "de-DE", reducedMotion: "reduce" });
    page = await ctx.newPage();
    allErrors.push(...watch(page, "LINE2-PHONE"));
    await seed(page, END);
    await page.tap("#btnCoords"); await wait(page, 350);
    s = await line2(page);
    ok(!s.wide, "phone: nothing sticks out sideways");
    const LP = await page.evaluate(() => {
      const r = (e) => e.getBoundingClientRect(), box = r(document.getElementById("coordsText")), h = Array.from(document.querySelectorAll("#coordsText .coords-half")).map(r);
      return { n: h.length, inside: h.every((x) => x.left >= box.left - 0.5 && x.right <= box.right + 0.5), lines: h.length === 2 ? (Math.abs(h[0].top - h[1].top) < 2 ? 1 : 2) : 0, lineH: h.every((x) => x.height <= 1.6 * parseFloat(getComputedStyle(document.getElementById("coordsText")).fontSize)) };
    });
    ok(LP.n === 2 && LP.inside && LP.lineH, "phone: north and east each stay whole on their own line (" + LP.lines + " lines)");
    const box = await page.evaluate(() => { const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return { l: b.left, r: b.right, h: b.height, t: b.top }; };
      return { inp: r("line2Input"), btn: r("line2Write"), pic: r("rewardPage"), font: parseFloat(getComputedStyle(document.getElementById("line2Input")).fontSize), vw: innerWidth }; });
    ok(box.inp.l >= 0 && box.btn.r <= box.vw + 0.5 && box.inp.r <= box.btn.l + 0.5, "phone: the field and its button share one row inside the screen");
    ok(box.inp.h >= 40 && box.btn.h >= 40 && box.font >= 16, "phone: both are big enough for a thumb, and the field does not make the page zoom (" + box.font + "px)");
    ok(box.inp.r - box.inp.l >= 150, "phone: the field is wide enough to read a name (" + Math.round(box.inp.r - box.inp.l) + "px)");
    await page.tap("#line2Input");
    await page.keyboard.type("Dosenfischer");
    const before = (await line2(page)).pic;
    await page.tap("#line2Write"); await wait(page, 250);
    s = await line2(page);
    ok(s.saved === "DOSENFISCHER" && s.said.length === 3 && s.pic !== before, "phone: tapping the button writes it at once (reduced motion: no animation)");
    const settled = s.pic; await wait(page, 500);
    ok((await line2(page)).pic === settled, "phone: nothing moves afterwards");
    ok(await page.evaluate(() => document.activeElement.id !== "line2Input"), "phone: the keyboard goes away so the page can be seen");
    ok(await page.evaluate(() => { const b = document.getElementById("rewardPage").getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }), "phone: the page with the entry is in view");
    ok(!(await line2(page)).wide, "phone: still nothing sticks out sideways");
    await shot(page, "l02-line2-phone");
    await page.tap("#rewardClose"); await wait(page, 250);
    ok((await probe(page)).kind === "room", "phone: closing leads back to the room");
    await ctx.close();

    /* --- an earned final from an old version: the line can be signed there, too --- */
    ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, locale: "de-DE", reducedMotion: "reduce" });
    page = await ctx.newPage();
    allErrors.push(...watch(page, "LINE2-OLD"));
    await page.goto(base + "/index.html");
    await page.evaluate((k) => { localStorage.clear(); localStorage.setItem(k + "v3", JSON.stringify({ started: true, ranks: { petra: "gold", nando: "gold", mysti: "gold" } })); }, KEY);
    await page.reload(); await page.waitForSelector(".title.ready");
    if (await page.locator("#btnCoords").isVisible()) {
      await page.click("#btnCoords"); await wait(page, 300);
      await page.fill("#line2Input", "Altlast"); await page.keyboard.press("Enter"); await wait(page, 250);
      s = await line2(page);
      ok(s.saved === "ALTLAST" && s.said.length === 3 && s.rec.indexOf("line2") < 0, "with a final from an old version the line can be signed; the record of a story not yet played stays empty");
      ok(await coordsMatch(page), "and the coordinates are the decoder's");
    } else ok(false, "an old gold save offers the target data");
    await ctx.close();
  }

  /* ---------------- old saves ---------------- */
  section("Old saves");
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, locale: "de-DE", reducedMotion: "reduce" });
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "OLD"));
    await page.goto(base + "/index.html");
    const set = async (items) => { await page.evaluate(([k, it]) => { localStorage.clear(); Object.keys(it).forEach((n) => localStorage.setItem(k + n, typeof it[n] === "string" ? it[n] : JSON.stringify(it[n]))); }, [KEY, items]); await page.reload(); await page.waitForSelector(".title.ready"); };
    const gold = { started: true, lang: "en", sound: false, ranks: { petra: "gold", nando: "gold", mysti: "gold" }, dates: 6 };
    await set({ v3: gold, findings: { tree: 1 } });
    ok(await page.locator("#titleNotice").isVisible() && await page.locator("#btnCoords").isVisible(), "dating-sim save with all three gold: told once, target data offered");
    ok(await page.evaluate(() => document.documentElement.lang) === "en", "its language carries over");
    await page.click("#btnCoords"); await wait(page, 300);
    ok(await coordsMatch(page), "and the target data is the same as ever");
    const kept = await page.evaluate((k) => ({ v3: localStorage.getItem(k + "v3") !== null, f: localStorage.getItem(k + "findings") !== null, v5: localStorage.getItem(k + "v5") !== null }), KEY);
    ok(kept.v3 && kept.f && kept.v5, "the old data stays where it was, next to the new save");
    await page.reload(); await page.waitForSelector(".title.ready");
    ok(!(await page.locator("#titleNotice").isVisible()) && await page.locator("#btnCoords").isVisible(), "the notice shows once, the target data stays");

    await set({ v4: { v: 4, lang: "de", sound: false, started: true, everFinished: true, story: { scene: "end", finished: true } } });
    ok(await page.locator("#titleNotice").isVisible() && await page.locator("#btnCoords").isVisible(), "archive-story save that was finished: the same");
    ok(/früheren Fassung/.test(await page.locator("#titleNoticeText").textContent()), "and the notice says why");

    await set({ v4: { v: 4, lang: "de", started: true, story: { scene: "m2.intro" } } });
    ok(await page.locator("#titleNotice").isVisible() && !(await page.locator("#btnCoords").isVisible()), "archive-story save in progress: told that the story is new, no target data");
    await page.click("#btnNoticeOk"); await wait(page, 100);
    ok(!(await page.locator("#titleNotice").isVisible()) && await page.evaluate(() => document.activeElement.id === "btnStart"), "OK puts the notice away and focus on Start");

    await set({ v5: "{not json" });
    const c = await page.evaluate((k) => ({ backup: localStorage.getItem(k + "v5-corrupt"), notice: !document.getElementById("titleNotice").hidden }), KEY);
    ok(c.backup === "{not json" && c.notice, "an unreadable save is put aside, not deleted, and the player is told");

    await set({ v5: { v: 5, lang: "de", started: true, story: { beat: 4, open: "kabel", boards: { kabel: { round: 1, done: [true, true], st: { r: 1, at: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], hist: [] } } }, records: { 1: true, 2: true, 3: true }, finished: true } } });
    ok(!(await page.locator("#btnCoords").isVisible()), "a save edited to look finished opens nothing");
    await page.click("#btnContinue"); await wait(page, 300);
    const p = await probe(page);
    ok(p.kind === "board" && p.status.some((t) => /11 Kreuzungen/.test(t)), "and its “solved” board is simply the board again");
    await ctx.close();
  }

  /* ---------------- storage blocked ---------------- */
  section("Storage unavailable");
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, reducedMotion: "reduce" });
    await ctx.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } }); });
    const page = await ctx.newPage();
    const errs = watch(page, "NS");
    await page.goto(base + "/index.html");
    await page.waitForSelector(".title.ready");
    ok(/speichert nichts|stores nothing/.test(await page.locator("#titleNote").textContent()), "no storage: the title says so");
    await page.click("#btnStart"); await wait(page, 300);
    for (let i = 0; i < 3; i++) { await page.keyboard.press("Enter"); await wait(page, 40); }
    ok(await page.locator("#choices button").count() > 0 && (await page.locator("#lineText").textContent()).length > 20, "no storage: the game still runs");
    ok(errs.length === 0, "no storage: no errors (" + errs.join("; ") + ")");
    await ctx.close();
  }

  /* ---------------- offline ---------------- */
  section("Offline (service worker), hosted under a sub-path");
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "SW"));
    await page.goto(base + "/sub/index.html");
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await wait(page, 900);
    const listed = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8").match(/"\.\/js\/[a-z]+\.js"/g).map((x) => x.slice(6, -1)).sort();
    const used = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").match(/src="js\/[a-z]+\.js[^"]*"/g).map((x) => x.slice(8, -1).split("?")[0]).sort();
    ok(used.length >= 15 && listed.join() === used.join(), "the offline list names exactly the scripts the page loads");
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForSelector(".title.ready");
    ok(await page.evaluate(() => [typeof LOGIC, typeof STAGE, typeof BOARDS, typeof ROOM, typeof ACTORS, typeof PUZZLES, typeof EMBLEM, typeof GEO].every((t) => t === "object")), "offline reload still loads every script");
    await page.click("#btnStart"); await wait(page, 400);
    ok((await probe(page)).kind === "line" && await page.evaluate(() => document.getElementById("stage").width > 250), "and the game starts without a network");
    await ctx.setOffline(false);
    await ctx.close();
  }

  /* ---------------- file:// ---------------- */
  section("Opened as a file");
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const errs = watch(page, "FILE");
    await page.goto("file://" + path.join(ROOT, "index.html"));
    await page.waitForSelector(".title.ready");
    await page.click("#btnStart"); await wait(page, 300);
    ok(await page.locator("#choices button").count() > 0, "file://: the game runs");
    ok(errs.length === 0, "file://: no errors (" + errs.join("; ") + ")");
    await ctx.close();
  }

  /* ---------------- a browser that still has an earlier release stored ---------------- */
  section("Coming back with an earlier release stored");
  {
    /* The release before this story (its service worker called itself v9), straight from git.
     * Without git, or in a shallow clone that does not reach back that far, this part is skipped. */
    const REV = "bcf035e";
    let haveOld = true;
    try { cp.execFileSync("git", ["-C", ROOT, "cat-file", "-e", REV + "^{commit}"], { stdio: "ignore" }); } catch (_) { haveOld = false; }
    if (!haveOld) console.log("  (skipped: the earlier release " + REV + " is not in this clone)");
    else {
      let mode = "old";
      const coordsNow = fs.readFileSync(path.join(ROOT, "js/coords.js"), "utf8");
      const coordsNext = coordsNow.replace(/gcCode:\s*"[^"]*"/, 'gcCode: "GCTEST1"');
      ok(coordsNext !== coordsNow, "the stand-in for an owner's update differs from what is there");
      const srv2 = http.createServer((req, res) => {
        let u = decodeURIComponent(req.url.split("?")[0]);
        if (u.endsWith("/")) u += "index.html";
        const rel = u.replace(/^\/+/, "");
        let body = null;
        if (mode === "old") { try { body = cp.execFileSync("git", ["-C", ROOT, "show", REV + ":" + rel], { stdio: ["ignore", "pipe", "ignore"] }); } catch (_) { body = null; } }
        else {
          const f = path.join(ROOT, path.normalize(rel));
          if (f.indexOf(ROOT) === 0 && fs.existsSync(f) && fs.statSync(f).isFile()) body = fs.readFileSync(f);
          /* "next": the owner has put in other coordinates and raised the number in sw.js */
          if (mode === "next" && rel === "js/coords.js") body = Buffer.from(coordsNext);
          if (mode === "next" && rel === "sw.js") body = Buffer.from(String(body).replace(/(liebe-auf-den-ersten-log-v)(\d+)/, (m, a, n) => a + (+n + 1)));
        }
        if (body == null) { res.writeHead(404); res.end(); return; }
        const send = () => { res.writeHead(200, { "content-type": TYPES[path.extname(rel)] || "application/octet-stream", "cache-control": "no-cache" }); res.end(body); };
        /* the owner's update reaches the browser a moment after the page is up, as it does on a real connection */
        if (mode === "next" && rel === "sw.js") setTimeout(send, 1500); else send();
      });
      await new Promise((r) => srv2.listen(0, "127.0.0.1", r));
      const base2 = "http://127.0.0.1:" + srv2.address().port;
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, locale: "de-DE", reducedMotion: "reduce" });
      const page = await ctx.newPage();
      const errs = watch(page, "UPGRADE");
      let loads = 0;
      page.on("domcontentloaded", () => { loads++; });          /* real loads only: writing to the history entry is not one */
      const stored = () => page.evaluate(() => caches.keys()).catch(() => []);
      const settle = async (want) => {                    /* wait until the page has loaded itself again and only one copy is stored */
        for (let i = 0; i < 60; i++) {
          const k = await stored();
          if (loads >= want && k.length === 1 && await page.locator(".title.ready, #app:not([hidden])").count().catch(() => 0)) return k;
          await wait(page, 250);
        }
        return stored();
      };

      await page.goto(base2 + "/index.html");
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await wait(page, 1200);
      const before = await stored();
      ok(before.length === 1 && await page.evaluate(() => !!navigator.serviceWorker.controller && typeof SCENES === "object"), "the earlier release is installed and in charge (" + before.join() + ")");

      /* the new release is published; the visitor comes back */
      mode = "new"; errs.length = 0; loads = 0;
      await page.goto(base2 + "/index.html");
      await wait(page, 600);
      ok(await page.evaluate(() => typeof STORY === "object" && Array.isArray(STORY.beats) && typeof STAGE === "object" && !!document.getElementById("btnStart").textContent),
         "the very first load after the update already runs the new game, not a mix of old and new files");
      ok(errs.length === 0, "and without an error (" + errs.slice(0, 2).join(" | ") + ")");
      const after = await settle(2);
      ok(after.length === 1 && after[0] !== before[0], "the stored copy has been replaced (" + after.join() + ")");
      ok(loads === 2, "the page loaded itself again exactly once when the new copy took over (" + loads + ")");
      await page.waitForSelector(".title.ready");
      await page.click("#btnStart"); await wait(page, 400);
      for (let i = 0; i < 3; i++) { await page.keyboard.press("Enter"); await wait(page, 50); }
      const mid = await probe(page);
      ok(mid.kind === "line" && mid.beat === 0, "and the game plays");
      ok(await page.evaluate(() => GEO.config.gcCode !== "GCTEST1"), "(still with the coordinates as published)");

      /* the owner changes the coordinates and raises the number in sw.js; the player is in the middle of the game */
      mode = "next"; errs.length = 0; loads = 0;
      await page.reload();
      await page.waitForSelector(".title.ready");
      await page.click("#btnContinue"); await wait(page, 200);
      ok((await probe(page)).text === mid.text, "the player carries on with the game while the update is still on its way");
      const later = await settle(2);
      ok(later.length === 1 && later[0] !== after[0], "an owner's update replaces the stored copy again (" + later.join() + ")");
      for (let i = 0; i < 40 && !(await page.evaluate(() => typeof GEO === "object" && GEO.config.gcCode === "GCTEST1").catch(() => false)); i++) await wait(page, 250);
      ok(await page.evaluate(() => GEO.config.gcCode === "GCTEST1"), "after it, the page shows the owner's new data without anybody reloading by hand");
      const back = await probe(page);
      ok(back.kind === "line" && back.text === mid.text, "and the player is back on the same line, not on the title screen");
      ok(errs.length === 0, "no errors on the way (" + errs.slice(0, 2).join(" | ") + ")");
      await wait(page, 1500);
      ok(loads <= 2, "it does not keep reloading (" + loads + ")");
      await ctx.close();
      srv2.close();
    }
  }

  /* ---------------- the first release of this story, then this one ---------------- */
  section("Coming back with the first release of this story stored, in the middle of a game");
  {
    /* What was published first (service worker v11: the find was still a tin, line 2 could not be written on).
     * A player who is part-way through, or done, gets this release on top of it. */
    const REV = "e5a9784";
    let have = true;
    try { cp.execFileSync("git", ["-C", ROOT, "cat-file", "-e", REV + "^{commit}"], { stdio: "ignore" }); } catch (_) { have = false; }
    if (!have) console.log("  (skipped: the release " + REV + " is not in this clone)");
    else {
      let mode = "old";
      const srv3 = http.createServer((req, res) => {
        let u = decodeURIComponent(req.url.split("?")[0]);
        if (u.endsWith("/")) u += "index.html";
        const rel = u.replace(/^\/+/, "");
        let body = null;
        if (mode === "old") { try { body = cp.execFileSync("git", ["-C", ROOT, "show", REV + ":" + rel], { stdio: ["ignore", "pipe", "ignore"] }); } catch (_) { body = null; } }
        else { const f = path.join(ROOT, path.normalize(rel)); if (f.indexOf(ROOT) === 0 && fs.existsSync(f) && fs.statSync(f).isFile()) body = fs.readFileSync(f); }
        if (body == null) { res.writeHead(404); res.end(); return; }
        const send = () => { res.writeHead(200, { "content-type": TYPES[path.extname(rel)] || "application/octet-stream", "cache-control": "no-cache" }); res.end(body); };
        if (mode === "new" && rel === "sw.js") setTimeout(send, 1200); else send();
      });
      await new Promise((r) => srv3.listen(0, "127.0.0.1", r));
      const base3 = "http://127.0.0.1:" + srv3.address().port;
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, locale: "de-DE", reducedMotion: "reduce" });
      const page = await ctx.newPage();
      const errs = watch(page, "UPGRADE-11");
      let loads = 0;
      page.on("domcontentloaded", () => { loads++; });          /* real loads only: writing to the history entry is not one */
      const stored = () => page.evaluate(() => caches.keys()).catch(() => []);

      await page.goto(base3 + "/index.html");
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await wait(page, 1200);
      const before = await stored();
      ok(before.length === 1 && /-v11$/.test(before[0]) && await page.evaluate(() => !!navigator.serviceWorker.controller && typeof STORY === "object" && !STORY.line2), "the first release is installed and in charge (" + before.join() + ")");
      await page.reload(); await page.waitForSelector(".title.ready");
      await page.click("#btnStart"); await wait(page, 300);
      for (let i = 0; i < 9; i++) { await page.keyboard.press("Enter"); await wait(page, 50); }
      await page.keyboard.press("1"); await wait(page, 150);                     /* green */
      for (let i = 0; i < 4; i++) { await page.keyboard.press("Enter"); await wait(page, 50); }
      const mid = await probe(page);
      ok(mid.kind === "line" && mid.beat >= 1, "a game is under way in it (" + mid.speaker + ")");

      /* this release is published; the player comes back and carries on, and the update arrives a moment later */
      mode = "new"; errs.length = 0; loads = 0;
      await page.reload();
      await page.waitForSelector(".title.ready");
      await page.click("#btnContinue"); await wait(page, 200);
      ok((await probe(page)).text === mid.text, "the player carries on with the game while the update is still on its way");
      for (let i = 0; i < 60; i++) {
        const k = await stored();
        if (loads >= 2 && k.length === 1 && k[0] !== before[0] && await page.evaluate(() => typeof STORY === "object" && !!STORY.line2).catch(() => false)) break;
        await wait(page, 250);
      }
      const after = await stored();
      ok(after.length === 1 && after[0] !== before[0], "the stored copy has been replaced (" + after.join() + ")");
      ok(loads === 2, "the page loaded itself again exactly once (" + loads + ")");
      ok(await page.evaluate(() => typeof STORY === "object" && !!STORY.line2 && typeof BOARDS.cleanName === "function"), "and now runs this release");
      const back = await probe(page);
      ok(back.kind === "line" && back.beat === mid.beat && back.speaker === mid.speaker, "the player is back in the game at the same place, not on the title screen (" + back.speaker + ")");
      ok(back.choices && back.choices.knopf === "gruen", "with the choices made before");
      ok(errs.length === 0, "no errors on the way (" + errs.slice(0, 2).join(" | ") + ")");
      /* the story they continue is the new one (they are a line or two into the scene that tells it) */
      let seen = "";
      for (let i = 0; i < 6; i++) { const q = await probe(page); if (q.kind !== "line") break; seen += " " + q.text; await page.keyboard.press("Enter"); await wait(page, 60); }
      ok(/Messpunkt/i.test(seen) && !/ERSTFUND|\bDose\b/i.test(seen), "the matter they hear about is the survey point");
      ok(await page.evaluate((k) => JSON.parse(localStorage.getItem(k + "v5")).line2 === "", KEY), "the save from the first release has gained an empty line 2");
      await ctx.close();
      srv3.close();
    }
  }

  /* ---------------- an update where nothing can be stored ---------------- */
  section("An update arrives in the middle of a game, in a browser that cannot store it");
  {
    /* When a newer release takes over, the page loads itself again once. The game in progress has to
     * survive that also where the save could not be written: an in-app browser without storage, or a
     * full one. It is carried in the history entry. (No git needed: "next" is this release with other
     * coordinates and the number in sw.js raised, as an owner's update would be.) */
    let mode = "now";
    const srv4 = http.createServer((req, res) => {
      let u = decodeURIComponent(req.url.split("?")[0]);
      if (u.endsWith("/")) u += "index.html";
      const rel = u.replace(/^\/+/, "");
      const f = path.join(ROOT, path.normalize(rel));
      if (f.indexOf(ROOT) !== 0 || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
      let body = fs.readFileSync(f);
      if (mode === "next" && rel === "js/coords.js") body = Buffer.from(String(body).replace(/gcCode:\s*"[^"]*"/, 'gcCode: "GCTEST2"'));
      if (mode === "next" && rel === "sw.js") body = Buffer.from(String(body).replace(/(liebe-auf-den-ersten-log-v)(\d+)/, (m, a, n) => a + (+n + 1)));
      res.writeHead(200, { "content-type": TYPES[path.extname(rel)] || "application/octet-stream", "cache-control": "no-cache" }); res.end(body);
    });
    await new Promise((r) => srv4.listen(0, "127.0.0.1", r));
    const base4 = "http://127.0.0.1:" + srv4.address().port;
    /* what the page shows, read without touching any storage */
    const dom = (page) => page.evaluate(() => {
      const $ = (id) => document.getElementById(id);
      return { title: !$("titleScreen").hidden, speaker: $("speaker").textContent, text: $("lineText").textContent, line: !!document.querySelector("#choices .next"),
               keys: Array.from(document.querySelectorAll("#choices button[data-key]")).map((b) => b.dataset.key), gc: typeof GEO === "object" ? GEO.config.gcCode : "",
               note: ($("menuNote") || {}).textContent || "" };
    });
    const controlled = async (page) => {                  /* the first visit installs the stored copy; the next load is under its control */
      await page.goto(base4 + "/index.html");
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await wait(page, 800);
      await page.reload(); await page.waitForSelector(".title.ready");
      return page.evaluate(() => !!navigator.serviceWorker.controller);
    };
    const update = async (page, count) => {               /* the owner publishes; the browser notices while the page is open */
      mode = "next";
      await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update())).catch(() => {});
      for (let i = 0; i < 60; i++) {
        if (count.loads >= 1 && await page.evaluate(() => typeof GEO === "object" && GEO.config.gcCode === "GCTEST2" && !!document.querySelector("#choices button, #btnStart")).catch(() => false)) break;
        await wait(page, 250);
      }
      await wait(page, 400);
    };

    /* --- nothing can be stored at all --- */
    {
      mode = "now";
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, locale: "de-DE", reducedMotion: "reduce" });
      await ctx.addInitScript(() => { ["localStorage", "sessionStorage"].forEach((n) => Object.defineProperty(window, n, { get() { throw new Error("blocked"); } })); });
      const page = await ctx.newPage();
      const errs = watch(page, "NOSTORE-UPDATE");
      const count = { loads: 0 };
      ok(await controlled(page), "no storage: the stored copy of the game is in charge all the same");
      await page.click("#btnStart"); await wait(page, 300);
      for (let i = 0; i < 8; i++) { await page.keyboard.press("Enter"); await wait(page, 50); }
      if ((await dom(page)).keys.length) { await page.keyboard.press("2"); await wait(page, 200); }           /* red */
      for (let i = 0; i < 6; i++) { await page.keyboard.press("Enter"); await wait(page, 50); }
      const before = await dom(page);
      ok(before.line && !before.title && before.text.length > 10, "no storage: a game is under way, kept in memory only (" + before.speaker + ")");
      page.on("domcontentloaded", () => { count.loads++; });
      await update(page, count);
      const after = await dom(page);
      ok(count.loads === 1 && after.gc === "GCTEST2", "no storage: the update arrives and the page loads itself again once (" + count.loads + ")");
      ok(!after.title && after.line && after.text === before.text && after.speaker === before.speaker, "no storage: the player is still on the same line, not back on the title screen" + (after.title ? " [title screen]" : ""));
      await page.keyboard.press("Enter"); await wait(page, 120);
      const on = await dom(page);
      ok(!on.title && on.text !== after.text, "no storage: and the game goes on from there");
      await page.keyboard.press("Escape"); await wait(page, 150);
      ok(/speichert nichts/.test((await dom(page)).note), "no storage: the menu still says that this browser stores nothing");
      ok(await page.evaluate(() => history.state === null), "no storage: what was carried over the reload is taken out of the history entry again");
      ok(errs.length === 0, "no storage: no errors (" + errs.slice(0, 2).join(" | ") + ")");
      await ctx.close();
    }

    /* --- the storage is full from some point on --- */
    {
      mode = "now";
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, locale: "de-DE", reducedMotion: "reduce" });
      await ctx.addInitScript(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (window.__full && this === window.localStorage) throw new DOMException("full", "QuotaExceededError"); return real.call(this, k, v); }; });
      const page = await ctx.newPage();
      const errs = watch(page, "FULL-UPDATE");
      const count = { loads: 0 };
      ok(await controlled(page), "full storage: the stored copy of the game is in charge");
      await page.click("#btnStart"); await wait(page, 300);
      for (let i = 0; i < 4; i++) { await page.keyboard.press("Enter"); await wait(page, 50); }
      const written = await dom(page);
      await page.evaluate(() => { window.__full = true; });
      for (let i = 0; i < 3; i++) { await page.keyboard.press("Enter"); await wait(page, 50); }
      const before = await dom(page);
      const stale = await page.evaluate((k) => localStorage.getItem(k + "v5"), KEY);
      ok(before.text !== written.text, "full storage: three more lines are played that could not be written");
      page.on("domcontentloaded", () => { count.loads++; });
      await update(page, count);
      const after = await dom(page);
      ok(count.loads === 1 && after.gc === "GCTEST2", "full storage: the update arrives and the page loads itself again once (" + count.loads + ")");
      ok(!after.title && after.text === before.text, "full storage: the player is on the line they had reached, not on the last one that was written");
      const fresh = await page.evaluate((k) => localStorage.getItem(k + "v5"), KEY);
      const at = (raw) => { const st = JSON.parse(raw).story; return st.beat * 100 + (st.play ? st.play.i : 99); };
      ok(fresh !== stale && at(fresh) > at(stale), "full storage: and that line is written down as soon as the storage takes it again (" + at(stale) + " → " + at(fresh) + ")");
      await page.keyboard.press("Enter"); await wait(page, 150);
      ok(!(await dom(page)).title, "full storage: the game goes on from there");
      ok(errs.length === 0, "full storage: no errors (" + errs.slice(0, 2).join(" | ") + ")");
      await ctx.close();
    }

    /* --- what is in the history entry is checked like any save --- */
    {
      mode = "now";
      const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, locale: "de-DE", reducedMotion: "reduce" });
      const page = await ctx.newPage();
      const errs = watch(page, "CARRY-ODD");
      await page.goto(base4 + "/index.html"); await page.waitForSelector(".title.ready");
      await page.click("#btnStart"); await wait(page, 300);
      for (let i = 0; i < 3; i++) { await page.keyboard.press("Enter"); await wait(page, 50); }
      const good = await probe(page);
      for (const odd of ['{"save":"{not json","resume":true}', '{"save":"{\\"v\\":4}","resume":true}', '{"save":42,"resume":true}', '"text"', '{"resume":true}']) {
        await page.evaluate((o) => history.replaceState({ "liebe-auf-den-ersten-log/carry": JSON.parse(o) }, ""), odd);
        await page.reload(); await page.waitForSelector(".title.ready");
        const p = await probe(page);
        ok(p.kind === "title" && p.beat === good.beat && p.rec === good.rec && await page.locator("#btnContinue").isVisible(), "something odd in the history entry (" + odd.slice(0, 22) + ") is ignored: the stored game is offered as usual");
        ok(await page.evaluate(() => history.state === null), "and it is cleared away");
      }
      /* a finished game that is carried cannot be more finished than its records allow */
      await page.evaluate(() => history.replaceState({ "liebe-auf-den-ersten-log/carry": { save: JSON.stringify({ v: 5, lang: "de", started: true, story: { beat: 15, finished: true } }), resume: true } }, ""));
      await page.reload(); await wait(page, 600);
      ok(await page.evaluate(() => typeof STORY === "object" && !!document.querySelector("#choices button, #btnStart")), "a made-up carried game is run through the same checks as a stored one, and the page works");
      ok(errs.length === 0, "nothing odd throws (" + errs.slice(0, 2).join(" | ") + ")");
      await ctx.close();
    }
    srv4.close();
  }

  /* ---------------- owner setup round trip ---------------- */
  section("Owner setup (synthetic coordinates with leading zeros)");
  {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "SETUP"));
    await page.goto(base + "/tools/setup.html");
    const SYNTH = "N 48° 01.002 E 009° 00.045";            /* made up, leading zeros on purpose */
    await page.fill("#finalIn", SYNTH);
    await page.click("#gen");
    const gen = await page.evaluate(() => ({ cfg: document.getElementById("out").textContent, verify: document.getElementById("verify").textContent }));
    ok(/Round-trip verified/.test(gen.verify), "setup: its own round trip verifies");
    ok(/const CACHE_CONFIG = \{[\s\S]*\};/.test(gen.cfg), "setup: produces a CACHE_CONFIG block");
    /* serve the game with that block pasted over coords.js, exactly as the README tells the owner */
    const original = fs.readFileSync(path.join(ROOT, "js/coords.js"), "utf8");
    const patched = original.replace(/  const CACHE_CONFIG = \{[\s\S]*?\n  \};/, gen.cfg);
    ok(patched !== original, "setup: the block slots into coords.js");
    const game = await ctx.newPage();
    allErrors.push(...watch(game, "SETUP-GAME"));
    await game.route(/\/js\/coords\.js(\?.*)?$/, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: patched }));
    await game.goto(base + "/index.html");
    /* a game that is one line from its end, so the ending itself opens the data */
    await game.evaluate((k) => localStorage.setItem(k + "v5", JSON.stringify({ v: 5, lang: "en", started: true,
      story: { beat: 14, dist: 0, neon: true, crt: "frei", play: { key: "fin.release", i: 6 }, choices: { knopf: "gruen", hallo: "formal", sign: "pruef" } } })), KEY);
    await game.reload(); await game.waitForSelector(".title.ready");
    ok(!(await game.locator("#btnCoords").isVisible()), "one line before the end: still no target data");
    await game.click("#btnContinue"); await wait(game, 300);
    await game.keyboard.press("Enter"); await wait(game, 80);
    await game.keyboard.press("Enter"); await wait(game, 300);
    const shown = await game.locator("#coordsText").textContent().catch(() => "");
    /* never print what is shown: if the stand-in was not served, that would be the real thing */
    ok(/48° 01\.002/.test(shown) && /009° 00\.045/.test(shown), "setup → game: the made-up final (" + SYNTH + ") comes back intact");
    await ctx.close();
  }

  ok(allErrors.length === 0, "no console errors anywhere:\n    " + allErrors.join("\n    "));
  await browser.close();
  srv.close();
  console.log("\n" + passed + " browser checks passed, " + failed + " failed");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
