# Liebe auf den ersten Log 💗🧭
### Love On The First Log

### DIE KALIBRIERUNGSANLAGE — Sektor 7C · Archiv
*TESTEN. MESSEN. VERLIEBEN.*

**Ein zweisprachiges Pixel-Art-Rätsel, das die Final-Koordinaten eines Mystery-Caches verrät.**
**A bilingual pixel-art puzzle that hands the solver a mystery cache's final coordinates.**

Two units filed one maintenance log. The form has room for exactly one
signature. Sector 7C would like that sorted out, and it has put you, the
archive, on the case.

You go through three recordings from the units' past: a photo to examine and
security cameras to restore, a playback to scrub through, and a form that
needs stamping. Each record you file moves the case forward. File all three
and the final coordinates are yours. It takes 20 to 30 minutes and has no
fail state: every decision changes what happens and what gets said, and
every route ends with the full reward.

**R-3MI** (tall, green eye) always speaks German. **V-TGM** (shorter, red eye)
always speaks English. The facility speaks deadpan administrative prose in
whichever language you pick.

No frameworks, no build step, no dependencies, no external assets, and no
image or audio files: the art is drawn pixel by pixel in code and the music is
synthesised at runtime. Open `index.html` and it runs, even from `file://` on
a phone with no signal.

---

## Play

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Or just double-click `index.html`.

**Controls.** Everything on the canvas has a button underneath it, so mouse,
touch and keyboard all reach everything.

* <kbd>Enter</kbd> / <kbd>Space</kbd>: the highlighted action. While a line is
  still typing, the first press only finishes the line. It never also picks
  what comes next.
* <kbd>1</kbd>–<kbd>9</kbd>: the numbered buttons.
* In the stamping scene, <kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> move
  the stamp in your hand, <kbd>Enter</kbd> stamps and <kbd>U</kbd> undoes. On a
  touch screen you can also drag a stamp from its pad onto the form, or tap
  the form.
* <kbd>Esc</kbd> closes an open overlay.

Language, sound and "start this file over" live in the top bar. The file
panel beside the stage (below it on a phone) keeps a short record of every
decision so far.

**Sound is off until you turn it on.** Browsers need a gesture before audio
can start, and nobody wants a geocaching page playing music at them unasked.
Nothing in the game depends on sound or on colour: every cue is also shown
as text.

**Accessibility.** Controls are at least 44 px. Focus is always visible. Lines
are announced once to screen readers through a live region, and the canvas
has a text label. `prefers-reduced-motion` turns off the typewriter, the
transitions and the particles.

---

## For cache owners

The game is meant to be reused: point it at your own final coordinates and
publish it as your puzzle cache's solution page.

### 1. Set your coordinates

Open **`tools/setup.html`** in a browser. Paste your final coordinates in
whatever format you have them, for example:

```
N 50° 07.462 E 008° 41.235      N50 07.462 E008 41.235
5007.462N 00841.235E            N 50 07 27.7 E 008 41 14.1
N50.12437 E8.68725              N 47° 22,150 E 008° 32,400
```

Then fill in the listing details, press **Generate**, and paste the resulting
`CACHE_CONFIG` block over the one near the top of **`js/coords.js`**.

The tool decodes every value back and shows you what the game will display,
so you can check it gives your real coordinates before you publish. It runs
entirely in your browser and uploads nothing. Leading zeros (`N 48° 01.002`,
`E 009° 00.045`) survive the round trip, and `tests/e2e.js` checks that in a
real browser with made-up values.

The repository ships with a **demo** configuration, not a real cache. Replace
it before you publish.

### 2. Bump the cache version

In **`sw.js`**, bump `const CACHE = "liebe-auf-den-ersten-log-v9"` to `-v10`,
`-v11`, and so on. The service worker serves the game offline, so without a
bump a returning player would keep the old coordinates.

### 3. Publish

Push to GitHub and enable Pages (**Settings → Pages → Source: GitHub Actions**).
The included workflow in `.github/workflows/pages.yml` deploys the repository
as a static site. Every path is relative, so it also works under a sub-path
such as `https://you.github.io/your-repo/`. Then link that URL from your
listing. `LISTING.md` has ready-to-paste listing text in German and English.

### How the reveal works

The ten unknown digits of the final are labelled **A** through **J**:

```
N dd° AB.CDE     E ddd° FG.HIJ
```

The decoder in `js/coords.js` predates this story and still thinks in three
shards with the internal names `petra`, `nando` and `mysti`. Those are only
key names now. **`js/progress.js` is the single adapter** that maps the story
onto them:

| Filed record | Shard key | Digits |
|--------------|-----------|--------|
| Record 1 | `petra` | A B C D |
| Record 2 | `nando` | E F G |
| Record 3 | `mysti` | H I J |

The decoder is only asked for the digits once the story is finished, or for a
player who had already earned the final in the previous version of the game
(see *Saves* below). The coordinates then stay available for good: after the
ending, after a reload, and during a replay.

The reward shows the coordinates as selectable text, a copy button (with a
fallback that selects the text if the clipboard is blocked), links to
OpenStreetMap, Google Maps and your device's own map app, the cross-sum of all
ten digits as a self-check, and, if you set them, your checker link and a
ROT13 hint.

### About the masking — read this before you rely on it

The coordinates are **not** stored in this repository as plain text. They are
stored as ten masked digits, and each shard is masked with its own keystream.

The mask is digit-wise addition modulo 10, chosen for one property: *every*
key produces well-formed, plausible coordinates. Someone who skims the source
and guesses gets a valid-looking coordinate pair with no way to tell it apart
from the real one.

**This is obfuscation, not security.** The game is a static page, so
everything needed to compute the answer is on the solver's machine. It stops
"view source", the network tab and casual poking. It does not stop someone
who reads the JavaScript properly, and no client-side puzzle can. If that
matters for your cache, pair it with a checker (GeoCheck, Certitude) and
treat the in-game reveal as the reward for playing rather than the only gate.

Set `masked: false` in the config if you want plain digits while testing your
own build.

---

## Saves

Progress is saved in `localStorage` on the player's own device, after every
step, so a reload carries on from the same line, mid-interaction included.

| Key | What it is |
|-----|------------|
| `liebe-auf-den-ersten-log/v4` | The current save: language, sound, story position, every choice, whether the final has been earned, finished runs |
| `liebe-auf-den-ersten-log/v3` | The save of the previous (dating-sim) version. **Read once, never changed or deleted.** |
| `liebe-auf-den-ersten-log/findings` | The previous version's collectibles. **Not used, never changed or deleted.** |
| `liebe-auf-den-ersten-log/v4-corrupt` | Only appears if a v4 save ever fails to parse: a copy of it, taken before a fresh file starts |

Coming from the previous version:

* Language and sound settings carry over.
* A player who had passed all three assessments there keeps access to the
  final. The title screen offers the coordinates straight away, and the new
  story is there to play on top.
* A player who was part-way through sees a one-time notice that the story has
  changed and starts the new one fresh.

**Start this file over** (top bar, title screen, reward) replays the story and
keeps the earned final. **Erase everything** on the title screen and the
reward wipes the current save back to a new game but keeps the language and
sound settings. It still never touches the old keys above. Both ask first.

---

## Customising

Everything a player reads lives in **`js/story.js`** as `{ de, en }` pairs:
the cast, the interface strings, every line, every choice and every reaction.
Translating the game or rewriting its jokes means editing that file and
nothing else. `node tests/run.js` will tell you if a translation is missing,
if a German line slipped into English, or if a string the canvas draws uses a
letter the pixel font does not have.

Scenes have stable IDs (`o.print`, `m1.photo`, `m2.annotate`, `m3.form`, `end`
and so on). A scene is a list of lines, plus at most one choice or
interaction. Lines and branches can carry conditions on earlier choices
(`if: { sig: "fold" }`). Short reactions to things the player does inside
an interaction, such as inspecting an object, live in `asides`.

| File | What is in it |
|------|---------------|
| `js/coords.js` | Cache config, the digit mask, coordinate formatting. **Owner file; generated by `tools/setup.html`.** |
| `js/story.js` | **All text** and the scene graph. Pure data. |
| `js/logic.js` | The story runner: moves through scenes, applies choices and interactions. Pure, no DOM. |
| `js/progress.js` | The save file, migration from old saves, and the record → shard adapter. Pure, no DOM. |
| `js/scenes.js` | Drawing: the archive, the three recordings, the form, transitions, particles |
| `js/game.js` | The page: typewriter, buttons, pointer and keyboard input, file panel, reward, title |
| `js/emblem.js` | The Team_Aperture emblem as palette data, and the two stamp halves derived from it |
| `js/art.js` | Palettes, the 3×5 bitmap font, drawing primitives |
| `js/hosts.js` | R-3MI and V-TGM: procedural bodies, expressions, arm poses |
| `js/logo.js` | The Kalibrierungsanlage badge and the cold-start sequence |
| `js/audio.js` | The soundtrack and every sound effect, synthesised |
| `tools/setup.html` | Cache-owner console: coordinates in, config block out |

**The cache's own name is translated too.** `cacheName` and `cacheNameLines`
feed the badge's neon banner, the title heading, the top bar and the browser
tab. The rest of the badge comes from `facility`, `motto`, `facilityTag` and
`sectorTab`. Canvas text uses the 3×5 bitmap font: A–Z, digits, common
punctuation and Ä/Ö/Ü (ß is drawn as SS).

**The emblem** is the team's own pixel mark, taken from the sister project
*Die Kalibrierungsanlage III* (`src/art/brand/emblem.ts`, still frame). The
two stamps the players press are cut from that one grid at the seam where
the two hands meet. They are not drawn separately, and the test suite checks
that the two halves plus the spark rebuild the original pixel for pixel. To
swap the mark, replace the rows in `js/emblem.js` with another render of the
same size.

---

## Tests

```bash
node tests/run.js      # story graph, every route, saves, adapter, codec — no browser needed
node tests/e2e.js      # the real page in headless Chromium (needs Playwright)
```

`tests/run.js` walks **every combination** of decisions and interaction
strategies (7,776 routes) and checks that each one reaches the ending, files
all three records, unlocks the final and never gets stuck. It reloads the save
at every single step of a route and checks that play carries on identically.
It also covers the old-save migration, corrupt saves, replay versus erase,
the adapter, the codec with leading-zero digits, the owner tool's parser and
the emblem split.

`tests/e2e.js` plays two contrasting routes in a real browser, one
keyboard-only on a desktop and one touch-only on a phone. It also switches
language mid-interaction, reloads mid-interaction, and checks the reward, the
copy button and the outgoing tray. It covers landscape phones, old and corrupt
saves, blocked storage, offline use under a sub-path, `file://` and the setup
round trip. It never prints the coordinates.

---

## Related

Part of the Team_Aperture Kalibrierungsanlage series. R-3MI and V-TGM, their
colours and their two-language double act come from
[anlage-ii](https://github.com/Team-Aperture/anlage-ii). The emblem comes from
[kalibrierungsanlage-iii](https://github.com/Team-Aperture/kalibrierungsanlage-iii).
The badge follows the house style of
[rundheitsprotokoll](https://github.com/Team-Aperture/rundheitsprotokoll).

## Disclaimer

Unofficial, non-commercial fan project. Not affiliated with, endorsed by or
sponsored by Geocaching HQ, Groundspeak, or any listing platform. All
characters are fictional. Please cache responsibly, respect local rules, and
do not feed the Muggles.
