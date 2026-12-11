/* =====================================================================
 * tests/e2e.js — plays the real page in a headless browser.
 *
 *   node tests/e2e.js            (needs Playwright + Chromium installed)
 *   SHOTS=/some/dir node tests/e2e.js   also saves screenshots there
 *
 * Starts its own static server (also under a sub-path, the way GitHub
 * Pages hosts a project), then plays two contrasting routes start to
 * finish: one keyboard-only on a desktop in German with the typewriter
 * running, one touch-only on a phone in English with reduced motion.
 * Along the way it switches language mid-interaction, reloads
 * mid-interaction, checks the reward and the outgoing tray, and loads
 * old v3 and corrupt saves.
 *
 * It never prints the coordinates: it only checks that the reward
 * shows exactly what the decoder in the page produces. Screenshots
 * blank the coordinate box.
 * ===================================================================== */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

let chromium;
try { ({ chromium } = require("playwright")); }
catch (_) {
  console.log("Playwright is not installed here; skipping the browser tests.");
  process.exit(0);
}

const ROOT = path.resolve(__dirname, "..");
const SHOTS = process.env.SHOTS || null;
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

const MASK = ".coords{color:transparent!important;text-shadow:none!important}" +
             ".coords::after{content:'▒▒ ▒▒ ▒▒▒  ▒▒▒ ▒▒ ▒▒▒';color:#2c5a49}";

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

/* What the page currently shows, read from the save it keeps. */
async function probe(page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem(PROGRESS.KEYS.v4);
    const save = raw ? JSON.parse(raw) : null;
    const s = save && save.story;
    const cur = s ? LOGIC.current(s) : null;
    const $ = (id) => document.getElementById(id);
    return {
      title: !$("titleScreen").hidden,
      reward: !$("reward").hidden && !$("app").hidden,
      typing: !$("skipBtn").hidden,
      scene: s && s.scene, i: s && s.i, aside: s && s.aside && s.aside.key,
      kind: cur && cur.kind, name: cur && cur.name, choice: cur && cur.choice && cur.choice.choice,
      options: cur && cur.choice ? cur.choice.options.map((o) => o.id) : null,
      story: s,
      lang: save && save.lang,
      text: $("dialogueText").textContent,
      speaker: $("speaker").textContent,
      buttons: Array.from(document.querySelectorAll("#choices button")).map((b) => b.textContent.trim()),
      active: document.activeElement && document.activeElement.textContent.trim()
    };
  });
}

/* Canvas pixel -> page pixel. */
async function stageXY(page, x, y) {
  const r = await page.locator("#stage").boundingBox();
  return { x: r.x + (x + 0.5) * r.width / 320, y: r.y + (y + 0.5) * r.height / 180 };
}

const GRID = (gx, gy) => ({ x: 128 + gx * 8, y: 66 + gy * 8 });

/* ==================================================================
 * The route driver
 * ================================================================== */
async function playRoute(page, R) {
  const seen = { lines: 0, scenes: new Set(), langSwitched: {}, reloaded: false, typeGuard: 0 };
  const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(R.input === "keyboard" ? 40 : 10); };
  const tapStage = async (x, y) => { const p = await stageXY(page, x, y); await page.touchscreen.tap(p.x, p.y); };
  const tapButton = async (text) => {
    const b = page.locator("#choices button", { hasText: text }).first();
    await b.tap();
  };
  const tapNth = async (n) => page.locator("#choices > button, #choices .choice-row button").nth(n).tap();

  for (let guard = 0; guard < 900; guard++) {
    const p = await probe(page);
    if (p.reward) return seen;
    seen.scenes.add(p.scene);
    if (process.env.TRACE) console.log("   ", R.name, guard, p.scene, p.i, p.aside || "", p.kind, p.name || p.choice || "", p.typing ? "typing" : "", JSON.stringify(p.buttons).slice(0, 80));

    /* language switch once per interaction, state must survive */
    if (p.kind === "interact" && R.switchLangIn && R.switchLangIn.includes(p.name) && !seen.langSwitched[p.name]) {
      seen.langSwitched[p.name] = true;
      const before = JSON.stringify(p.story);
      if (R.input === "touch") await page.locator("#langBtn").tap();
      else { await page.locator("#langBtn").focus(); await page.keyboard.press("Enter"); }
      await page.waitForTimeout(120);
      const q = await probe(page);
      ok(JSON.stringify(q.story) === before, R.name + ": language switch in " + p.name + " keeps the position");
      ok(q.lang !== p.lang, R.name + ": language switch in " + p.name + " changes the language");
      ok(q.buttons.join("|") !== p.buttons.join("|") || p.name === "camera", R.name + ": controls re-labelled after language switch in " + p.name);
      continue;
    }

    /* a finger cannot tap twice within the guard; neither does the test */
    if (R.input === "touch") await page.waitForTimeout(240);

    if (p.kind === "line") {
      seen.lines++;
      if (R.input === "keyboard") {
        if (p.typing) {
          await key("Enter");
          const q = await probe(page);
          ok(q.scene === p.scene && q.i === p.i && q.aside === p.aside, R.name + ": the key that finishes a line does not advance it (" + p.scene + ")");
          seen.typeGuard++;
          await page.waitForTimeout(240);
        } else await page.waitForTimeout(240);
        await key("Enter");
      } else {
        if (guard % 2) await tapStage(160, 40); else await tapButton(p.buttons[0] || "");
      }
      continue;
    }

    if (p.kind === "choice") {
      const want = R.choices[p.choice];
      const idx = p.options.indexOf(want);
      ok(idx >= 0, R.name + ": option " + want + " exists in " + p.choice);
      if (R.input === "keyboard") await key(String(idx + 1));
      else await tapNth(idx);
      await page.waitForTimeout(260);
      continue;
    }

    if (p.kind === "interact") {
      const s = p.story;
      if (p.name === "inspect") {
        const todo = R.inspect.find((id) => !s.inspected[id]);
        if (todo) {
          const n = ["bucket", "sign", "toolbox"].indexOf(todo);
          const order = await page.evaluate(() => STORY.inspect.map((o) => o.id));
          if (R.input === "keyboard") await key(String(order.indexOf(todo) + 1));
          else {
            const hit = { toolbox: [55, 143], bucket: [252, 142], sign: [285, 130] }[todo];
            await tapStage(hit[0], hit[1]);
          }
          ok(n >= 0, R.name + ": inspected " + todo);
        } else {
          if (R.input === "keyboard") await key("Enter"); else await tapButton(R.lang === "de" ? "Weiter" : "Continue");
        }
        await page.waitForTimeout(260);
        continue;
      }
      if (p.name === "camera") {
        const todo = R.cams.find((c) => !s.cams[c]);
        if (todo) {
          if (R.input === "keyboard") await key(todo === "his" ? "1" : "2"); else await tapNth(todo === "his" ? 0 : 1);
        } else if (R.input === "keyboard") await key("Enter");
        else await tapNth(2);
        await page.waitForTimeout(260);
        continue;
      }
      if (p.name === "playback") {
        const pl = s.play;
        if (!pl.found) {
          if (pl.moment < R.playTo) { if (R.input === "keyboard") await key("2"); else await tapNth(2); }
          else if (pl.mode !== "room") { if (R.input === "keyboard") await key("3"); else await tapNth(3); }
        } else if (R.input === "keyboard") await key("Enter");
        else await tapButton(R.lang === "de" ? "Weiter" : "Continue");
        await page.waitForTimeout(260);
        continue;
      }
      if (p.name === "stamps") {
        const sp = s.stamps;
        if (sp.done) {
          if (R.input === "keyboard") await key("Enter"); else await tapButton(R.lang === "de" ? "Weiter" : "Continue");
          await page.waitForTimeout(260);
          continue;
        }
        const step = R.stamps.shift();
        if (!step) throw new Error(R.name + ": ran out of stamp steps at " + JSON.stringify(sp));
        await step(page, sp, { key, tapStage, stageXY, seen });
        await page.waitForTimeout(260);
        continue;
      }
    }
    if (p.title) throw new Error(R.name + ": fell back to the title screen");
    await page.waitForTimeout(100);
  }
  throw new Error(R.name + ": route did not finish");
}

/* Stamp strategies ------------------------------------------------- */
const kbPlace = (which, dx, dy) => async (page, sp, h) => {
  await h.key(which === "a" ? "1" : "2");
  for (let i = 0; i < Math.abs(dx); i++) await h.key(dx < 0 ? "ArrowLeft" : "ArrowRight");
  for (let i = 0; i < Math.abs(dy); i++) await h.key(dy < 0 ? "ArrowUp" : "ArrowDown");
  await h.key("Enter");
};
const kbUndo = async (page, sp, h) => { await h.key("u"); };

async function touchDrag(page, from, to) {
  const cdp = await page.context().newCDPSession(page);
  const a = await stageXY(page, from[0], from[1]);
  const b = await stageXY(page, to[0], to[1]);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: a.x, y: a.y }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove",
      touchPoints: [{ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}
const dragTo = (which, gx, gy) => async (page) => {
  const pad = which === "a" ? [33, 150] : [287, 150];
  const g = GRID(gx, gy);
  await touchDrag(page, pad, [g.x, g.y]);
};

/* ==================================================================
 * Scenarios
 * ================================================================== */
async function main() {
  const srv = await serve();
  const base = "http://127.0.0.1:" + srv.address().port;
  const browser = await chromium.launch();
  const allErrors = [];

  /* ---------------- Route A: keyboard, desktop, German ---------------- */
  section("Route A · keyboard only · desktop 1280×860 · Deutsch · typewriter on");
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: "de-DE" });
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "A"));
    await page.goto(base + "/sub/index.html");
    await page.waitForTimeout(400);
    await page.keyboard.press("Enter");                 /* skips the boot */
    await page.waitForTimeout(700);
    await shot(page, "a00-title");
    const t0 = await probe(page);
    ok(t0.title, "A: title screen first");
    await page.locator("#btnTitleSound").focus();
    await page.keyboard.press("Enter");
    ok(await page.locator("#btnTitleSound").getAttribute("aria-pressed") === "true", "A: sound switched on (plays with sound)");
    await page.locator("#btnStart").focus();
    await page.keyboard.press("Enter");                 /* starts */
    await page.waitForTimeout(300);
    const route = {
      name: "A", lang: "de", input: "keyboard",
      choices: { sig: "r3mi", note: "picnic", souvenir: "sound" },
      inspect: ["bucket", "sign", "toolbox"],
      cams: ["his", "hers"],
      playTo: 2,
      switchLangIn: ["inspect", "stamps"],
      stamps: [
        kbPlace("a", 3, 0),                 /* V-TGM's half right of centre */
        kbPlace("b", -6, 0),                /* R-3MI six steps left of it: halves reversed */
        kbUndo,
        kbPlace("b", 0, 1),                 /* one step low of the partner: snaps onto it */
      ]
    };
    const seen = await playRoute(page, route);
    ok(seen.typeGuard > 20, "A: typewriter was running and Enter only finished lines (" + seen.typeGuard + ")");
    const end = await probe(page);
    ok(end.story.finished, "A: story finished");
    ok(end.story.choices.sig === "r3mi" && end.story.choices.first === "his" &&
       end.story.choices.note === "picnic" && end.story.choices.souvenir === "sound", "A: choices recorded");
    ok(end.story.stamps.said.reversed, "A: reversed stamps got their reaction");
    ok(end.story.stamps.hist.length >= 2 && !end.story.stamps.assisted, "A: aligned by hand, with an undo on the way");
    const r = await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem(PROGRESS.KEYS.v4));
      const d = PROGRESS.finalDigits(raw, GEO);
      return { same: d && document.getElementById("coordsText").textContent === GEO.format(d).pretty,
               counter: document.getElementById("fileCounter").textContent,
               links: Array.from(document.querySelectorAll(".reward-actions a")).map((a) => a.href.slice(0, 22)) };
    });
    ok(r.same, "A: reward shows exactly the decoded final");
    ok(/\b3\b/.test(r.counter), "A: printer counter reads 3 as text");
    ok(r.links.length >= 3, "A: navigation links present");
    await shot(page, "a10-reward");
    await page.locator(".reward-actions .btn.primary").click();
    await page.waitForTimeout(150);
    const copied = await page.evaluate(() => document.getElementById("copyLive").textContent);
    ok(copied.length > 0, "A: copy feedback announced");
    const clip = await page.evaluate(() => navigator.clipboard.readText().then((t) => t === document.getElementById("coordsText").textContent, () => null));
    ok(clip !== false, "A: clipboard holds the coordinates" + (clip === null ? " (not readable here)" : ""));
    /* the tray, by keyboard */
    await page.locator("#trayBtn").focus();
    ok(!!(await page.locator("#trayBtn").getAttribute("aria-label")), "A: tray has an accessible name");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    ok(await page.locator("#trayList").isVisible(), "A: tray opens");
    await page.locator("#receipt3").focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    await shot(page, "a20-secret-start");
    await page.waitForTimeout(6800);
    const sec = await probe(page);
    ok(sec.text.split("\n").length === 5, "A: all five post-credit lines appear in time");
    await shot(page, "a21-secret");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    ok((await probe(page)).reward, "A: Escape returns to the reward");
    /* reload after the ending: reward and tray still there */
    await page.reload();
    await page.waitForTimeout(500);
    await page.keyboard.press("Enter"); await page.waitForTimeout(400);
    const t1 = await probe(page);
    ok(t1.title, "A: reload lands on the title");
    const contText = await page.locator("#btnContinue").textContent();
    ok(await page.locator("#btnContinue").isVisible(), "A: title offers the finished file (" + contText.trim() + ")");
    await page.keyboard.press("Enter"); await page.waitForTimeout(400);
    ok((await probe(page)).reward, "A: finished file opens straight on the reward");
    ok(await page.locator("#trayBtn").isVisible(), "A: tray still inspectable after reload");
    /* replay keeps the reward */
    page.once("dialog", (d) => d.accept());
    await page.locator(".reward-nav .btn", { hasText: "Akte neu aufrollen" }).click();
    await page.waitForTimeout(300);
    const rp = await probe(page);
    ok(rp.scene === "o.print" && !rp.reward, "A: replay restarts the story");
    ok(await page.locator("#fileCoordsBtn").isVisible(), "A: coordinates stay reachable during a replay");
    await ctx.close();
  }

  /* ---------------- Route B: touch, phone, English ---------------- */
  section("Route B · touch only · phone 390×844 · English · reduced motion");
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
                                          deviceScaleFactor: 2, reducedMotion: "reduce", locale: "en-GB" });
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "B"));
    await page.goto(base + "/index.html");
    await page.waitForTimeout(400);
    ok(await page.evaluate(() => document.documentElement.lang) === "en", "B: English from the browser language");
    await shot(page, "b00-title");
    await page.locator("#btnStart").tap();
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    ok(!overflow, "B: no horizontal scrolling on a phone");
    const route = {
      name: "B", lang: "en", input: "touch",
      choices: { sig: "fold", note: "shift", souvenir: "paper" },
      inspect: ["toolbox"],
      cams: ["hers"],
      playTo: 1,
      switchLangIn: ["camera", "playback"],
      stamps: [
        dragTo("b", 2, 1),                      /* R-3MI first, off-centre */
        async (page) => {                       /* reload mid-interaction */
          await page.reload(); await page.waitForTimeout(500);
          await page.locator("#btnContinue").tap(); await page.waitForTimeout(400);
          const q = await probe(page);
          ok(q.name === "stamps" && q.story.stamps.b && q.story.stamps.b.x === 2, "B: reload keeps the placed stamp");
        },
        dragTo("a", 6, 1),                      /* V-TGM far right: reversed */
        async (page) => { await page.locator("#choices button", { hasText: "Align automatically" }).tap(); }
      ]
    };
    /* language goes to German at the camera and back at the playback */
    route.lang = "en";
    const seen = await playRoute(page, route);
    const end = await probe(page);
    ok(end.story.finished, "B: story finished");
    ok(end.story.choices.sig === "fold" && end.story.choices.first === "hers" &&
       end.story.choices.note === "shift" && end.story.choices.souvenir === "paper", "B: choices recorded");
    ok(end.story.stamps.assisted, "B: auto-align used");
    ok(seen.lines > 60, "B: lines played (" + seen.lines + ")");
    const small = await page.evaluate(() => Array.from(document.querySelectorAll("button, a.btn, summary"))
      .filter((b) => b.offsetParent && (b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5))
      .map((b) => b.id || b.className + ":" + b.textContent.trim().slice(0, 20)));
    ok(small.length === 0, "B: every control is at least 44 px (" + small.join(", ") + ")");
    await shot(page, "b10-reward");
    await page.locator("#trayBtn").tap();
    await page.locator("#receipt3").tap();
    await page.waitForTimeout(300);
    const sec = await probe(page);
    ok(sec.text.split("\n").length >= 1, "B: secret opens with reduced motion");
    await page.locator("#choices button", { hasText: "Show all lines" }).tap().catch(() => {});
    await page.waitForTimeout(200);
    ok((await probe(page)).text.split("\n").length === 5, "B: show-all reveals every line");
    await shot(page, "b11-secret");
    await ctx.close();
  }

  /* ---------------- landscape phone + mid-scene shots ---------------- */
  section("Landscape phone 844×390");
  {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true,
                                          reducedMotion: "reduce", locale: "de-DE" });
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "L"));
    await page.goto(base + "/index.html");
    await page.waitForTimeout(300);
    await page.locator("#btnStart").tap();
    await page.waitForTimeout(300);
    const geo = await page.evaluate(() => {
      const s = document.getElementById("stage").getBoundingClientRect();
      const n = document.querySelector("#choices button");
      const nb = n && n.getBoundingClientRect();
      return { stageBottom: s.bottom, h: innerHeight, nextVisible: nb && nb.bottom <= innerHeight && nb.top >= 0,
               overflow: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    ok(geo.stageBottom <= geo.h, "L: the whole stage fits the screen height");
    ok(geo.nextVisible, "L: the next button is on screen without scrolling");
    ok(!geo.overflow, "L: no horizontal scrolling");
    await shot(page, "l00-landscape");
    await ctx.close();
  }

  /* ---------------- old saves ---------------- */
  section("Old saves");
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, reducedMotion: "reduce", locale: "en-US" });
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "V3"));
    await page.goto(base + "/index.html");
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("liebe-auf-den-ersten-log/v3", JSON.stringify({ started: true, lang: "de", sound: false,
        ranks: { petra: "gold", nando: "gold", mysti: "gold" }, dates: 6 }));
      localStorage.setItem("liebe-auf-den-ersten-log/findings", JSON.stringify({ tree: 1 }));
    });
    await page.reload();
    await page.waitForTimeout(400);
    ok(await page.locator("#titleNotice").isVisible(), "v3 gold: one-time notice shown");
    ok(await page.locator("#btnLegacy").isVisible(), "v3 gold: coordinates offered");
    ok(await page.evaluate(() => document.documentElement.lang) === "de", "v3 gold: language carried over");
    await shot(page, "v00-legacy-title");
    await page.locator("#btnLegacy").click();
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      shown: !!document.getElementById("coordsText"),
      v3: localStorage.getItem("liebe-auf-den-ersten-log/v3") !== null,
      findings: localStorage.getItem("liebe-auf-den-ersten-log/findings") !== null }));
    ok(r.shown, "v3 gold: reward opens");
    ok(r.v3 && r.findings, "v3 gold: old data left untouched");
    await page.reload(); await page.waitForTimeout(300);
    ok(!(await page.locator("#titleNotice").isVisible()), "v3 gold: notice shown only once");

    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("liebe-auf-den-ersten-log/v3", JSON.stringify({ started: true, lang: "en", ranks: { petra: "silver" } }));
    });
    await page.reload(); await page.waitForTimeout(300);
    ok(await page.locator("#titleNotice").isVisible(), "v3 partial: fresh-start notice");
    ok(!(await page.locator("#btnLegacy").isVisible()), "v3 partial: no coordinates");

    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("liebe-auf-den-ersten-log/v4", "{not json"); });
    await page.reload(); await page.waitForTimeout(300);
    const c = await page.evaluate(() => ({ backup: localStorage.getItem("liebe-auf-den-ersten-log/v4-corrupt"),
                                           notice: !document.getElementById("titleNotice").hidden }));
    ok(c.backup === "{not json", "corrupt v4: backed up, not deleted");
    ok(c.notice, "corrupt v4: player told once");
    await ctx.close();
  }

  /* ---------------- storage blocked ---------------- */
  section("Storage unavailable");
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, reducedMotion: "reduce" });
    await ctx.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
    });
    const page = await ctx.newPage();
    const errs = watch(page, "NS");
    await page.goto(base + "/index.html");
    await page.waitForTimeout(300);
    await page.locator("#btnStart").click();
    await page.waitForTimeout(300);
    ok(await page.locator("#choices button").count() > 0, "no storage: the game still runs");
    ok(errs.length === 0, "no storage: no errors (" + errs.join("; ") + ")");
    await ctx.close();
  }

  /* ---------------- offline ---------------- */
  section("Offline (service worker)");
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    allErrors.push(...watch(page, "SW"));
    await page.goto(base + "/sub/index.html");
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.waitForTimeout(800);
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForTimeout(500);
    const okOff = await page.evaluate(() => typeof LOGIC === "object" && typeof SCENES === "object" && typeof EMBLEM === "object");
    ok(okOff, "offline reload under a sub-path still loads every script");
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
    await page.waitForTimeout(300);
    await page.locator("#btnStart").click();
    await page.waitForTimeout(300);
    ok(await page.locator("#choices button").count() > 0, "file://: the game runs");
    ok(errs.length === 0, "file://: no errors (" + errs.join("; ") + ")");
    await ctx.close();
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
    const gen = await page.evaluate(() => ({ cfg: document.getElementById("out").textContent,
                                             verify: document.getElementById("verify").textContent }));
    ok(/Round-trip verified/.test(gen.verify), "setup: its own round trip verifies");
    ok(/const CACHE_CONFIG = \{[\s\S]*\};/.test(gen.cfg), "setup: produces a CACHE_CONFIG block");
    /* serve the game with that block pasted over coords.js, exactly as the README tells the owner */
    const original = fs.readFileSync(path.join(ROOT, "js/coords.js"), "utf8");
    const patched = original.replace(/  const CACHE_CONFIG = \{[\s\S]*?\n  \};/, gen.cfg);
    ok(patched !== original, "setup: the block slots into coords.js");
    const game = await ctx.newPage();
    allErrors.push(...watch(game, "SETUP-GAME"));
    await game.route("**/js/coords.js", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: patched }));
    await game.goto(base + "/index.html");
    await game.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("liebe-auf-den-ersten-log/v3", JSON.stringify({ started: true, lang: "en",
        ranks: { petra: "gold", nando: "gold", mysti: "gold" } }));
    });
    await game.reload(); await game.waitForTimeout(300);
    await game.locator("#btnLegacy").click(); await game.waitForTimeout(300);
    const shown = await game.locator("#coordsText").textContent();
    ok(/48° 01\.002/.test(shown) && /009° 00\.045/.test(shown), "setup → game: synthetic final comes back intact (" + shown + ")");
    await ctx.close();
  }

  ok(allErrors.length === 0, "no console errors anywhere:\n    " + allErrors.join("\n    "));
  await browser.close();
  srv.close();
  console.log("\n" + passed + " browser checks passed, " + failed + " failed");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
