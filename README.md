# Liebe auf den ersten Log 💗🧭
### Love On The First Log

### DIE KALIBRIERUNGSANLAGE — Sektor 7C · Logzentrale
*TESTEN. MESSEN. VERLIEBEN.*

**Ein zweisprachiges Pixel-Art-Rätsel, das die Final-Koordinaten eines Mystery-Caches verrät.**
**A bilingual pixel-art puzzle that hands the solver a mystery cache's final coordinates.**

Once a year the LOG of Sector 7C reconciles the logbooks. This year it finds
one deviation: the first entry R-3MI and V-TGM ever made together. They had
been sent to find survey point 7C-0001, and each of their logs says *the other
one* found it. The LOG has a procedure for two units claiming the same find.
It has none for two units giving it away.

So the two are kept three metres apart as witnesses, and you, the test
subject, are promoted to examiner (temporarily, unpaid). The manual knows
three causes, all of them "swapped": the lines, the units, or the place. Each
one you rule out lets the two stand a metre closer. When nothing technical is
left, the LOG has to write down what remains.

It takes 20 to 30 minutes, nothing is timed and nothing can be lost. Three
boards, each with a practice round, a one-sentence goal, numbered steps, a
status line that says what is wrong right now, and three stages of help.

**R-3MI** (tall, green eye) always speaks German. **V-TGM** (a sphere, red
eye) always speaks English. Whichever of the two you cannot read gets a
subtitle. The LOG speaks in CAPITALS, in the language you picked.

No frameworks, no build step, no dependencies, no external assets, and no
image or audio files: the room is modelled and lit in code, the music is
synthesised at runtime. Open `index.html` and it runs, even from `file://` on
a phone with no signal.

---

## Play

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Or just double-click `index.html`.

**Controls.** Mouse, touch and keyboard all reach everything.

* <kbd>Enter</kbd> / <kbd>Space</kbd>: carry on. While a line is still typing,
  the first press only finishes the line. It never also picks what comes next.
  Tapping the text or the picture does the same.
* <kbd>1</kbd>–<kbd>9</kbd>: the numbered answers.
* In the room, tap or click anything to look at it. The yellow diamond marks
  what moves the story on; a small dot marks what has not been looked at yet.
  Nothing else is required, and most of it is a joke. <kbd>Tab</kbd> walks
  through the things in the room, the way on first. **Show everything in the
  room** lists them all by name.
* On a board: tap what you want to move. <kbd>U</kbd> takes back,
  <kbd>H</kbd> asks for help, <kbd>Esc</kbd> closes the board (it keeps its
  state and the goal line points back at it).
* <kbd>Esc</kbd> anywhere else: the menu, with the LOG's record of everything
  you did, sound, motion, and "play from the start".

**Sound is off until you turn it on.** Browsers need a gesture before audio
can start, and nobody wants a geocaching page playing music at them unasked.
Nothing depends on sound or on colour alone: every cue is also text or shape.

**Accessibility.** Everything that can be pressed is a real button with a
name, also the things in the picture and the pieces on the boards. Focus is
always visible. Lines are announced once through a live region, in the
language of the interface. The **Motion** switch (and the device's own
`prefers-reduced-motion`) turns off the typewriter, the walking and the
flashes.

---

## For cache owners

The game is meant to be reused: point it at your own final coordinates and
publish it as your puzzle cache's solution page.

### 1. Set your coordinates

Open **`tools/setup.html`** in a browser. Paste your final coordinates in
whatever format you have them, for example (made-up values):

```
N 48° 01.002 E 009° 00.045      N48 01.002 E009 00.045
4801.002N 00900.045E            N 48 01 00.1 E 009 00 02.7
N48.01670 E9.00075              N 48° 01,002 E 009° 00,045
```

Then fill in the listing details, press **Generate**, and paste the resulting
`CACHE_CONFIG` block over the one near the top of **`js/coords.js`**.

The tool decodes every value back and shows you what the game will display,
so you can check it gives your real coordinates before you publish. It runs
entirely in your browser and uploads nothing. Leading zeros survive the round
trip, and `tests/e2e.js` checks that in a real browser with made-up values.

The repository ships with a **demo** configuration, not a real cache. Replace
it before you publish.

### 2. Bump the cache version

In **`sw.js`**, bump `const CACHE = "liebe-auf-den-ersten-log-v13"` to `-v14`,
`-v15`, and so on. The service worker serves the game offline, so without a
bump a returning player would keep the old coordinates.

With the bump, returning players get the new files by themselves: their
browser fetches the new copy in the background, and a page that is open at
that moment loads itself again once and carries on where it was (the save is
written after every step). Nobody has to clear anything or reload by hand.
The game in progress is also handed over that reload in the page's history
entry, so it survives in a browser that stores nothing (some in-app browsers)
or whose storage is full.

The `?v=5` behind the file names in `index.html` is a different thing and
stays as it is: it made sure that browsers which still had an earlier
*version of the game* stored fetched the new scripts instead of mixing old
and new ones.

### 3. Publish

Push to GitHub and enable Pages (**Settings → Pages → Source: GitHub Actions**).
The included workflow in `.github/workflows/pages.yml` deploys the repository
as a static site. Every path is relative, so it also works under a sub-path
such as `https://you.github.io/your-repo/`. Then link that URL from your
listing. `LISTING.md` has ready-to-paste listing text in German and English.

### Two things about the fiction

* **The site plan in the game is made up.** Gate, bus stop, meadow, pond,
  cooling tower, stream, survey point: none of it describes your cache's
  surroundings, and the target-data screen says so. If you would rather have
  places that fit (or that deliberately do not), rename them in
  `STORY.boards.weg.places` in `js/story.js`. The layout of the paths has to
  stay, the names do not.
* **Nobody says where to look.** R-3MI starts to describe where the survey
  point was, and stops: whoever looks for it should get to find it themselves.
* **Nobody in the story knows what a geocache is.** The game is set before
  *Die Kalibrierungsanlage III*, where the "Dose" is H1-HATZZ's idea and new
  to everybody else. So what R-3MI and V-TGM found is a survey point, and the
  logbook lying there is regulations. Words like cache, Dose, FTF or petling
  appear in the interface and in the listing, never in what the three say.
  A test keeps it that way.

### How the reveal works

The ten unknown digits of the final are labelled **A** through **J**:

```
N dd° AB.CDE     E ddd° FG.HIJ
```

The decoder in `js/coords.js` predates this story and still thinks in three
shards with the internal names `petra`, `nando` and `mysti`. Those are only
key names now. **`js/progress.js` is the single adapter** that maps the story
onto them:

| Measurement | Shard key | Digits |
|-------------|-----------|--------|
| 1 · lines | `petra` | A B C D |
| 2 · units | `nando` | E F G |
| 3 · place | `mysti` | H I J |

The decoder is only asked for the digits once the story is finished, or for a
player who had already earned the final in an earlier version of the game
(see *Saves* below). The coordinates then stay available for good: after the
ending, after a reload, and during a replay.

The target-data screen shows the coordinates as selectable text, a copy
button (with a fallback that selects the text if the clipboard is blocked),
links to OpenStreetMap, Google Maps and your device's own map app, the
cross-sum of all ten digits as a self-check, and, if you set them, your
checker link and a ROT13 hint.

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

## The three boards

Each measurement has its own board. None of the three appears anywhere else
in the series, and none of them asks for knowledge: everything needed is on
the board.

| Board | What you do | Why it has exactly one answer |
|-------|-------------|-------------------------------|
| **Kabelsalat** (the patch panel) | Swap plugs until no cable crosses another. | Of the 40,320 ways to seat the eight loose plugs, one has no crossing. Nobody says what shape it makes before it is there. |
| **Wer ist wer** (the chart) | Swap the JA and NEIN signs of yes/no questions until R-3MI, V-TGM, the plant and you each arrive at yourselves. | 32 ways to hang five pairs of signs, one right. Wrong ones are allowed, and funnier. |
| **Der gemeinsame Weg** (the site plan) | Walk every path exactly once, starting at the gate. | There are 132 complete rounds, and all of them end at the same place: only two places have an odd number of paths. |

What the series has already used, and this game therefore does not: liars
and truth-tellers, sliding blocks, mirrors, pipes, weighings, jigsaws,
nonograms, crosswords, water jugs, river crossings, peg solitaire, skyscraper
pins, mazes of any kind, card-turning logic, shadow shapes, word folding,
drawing a circle, fishing, and the quiz, photo, playback and stamp
interactions of this game's own earlier versions.

Boards keep their **moves**, not their result. A saved board is played again
from its moves with the same rules, so a position that cannot exist does not
load, and a board edited to look solved is simply the board again.

---

## Saves

Progress is saved in `localStorage` on the player's own device, after every
step, so a reload carries on from the same line, in the middle of a board
included.

| Key | What it is |
|-----|------------|
| `liebe-auf-den-ersten-log/v5` | The current save: language, sound, motion, story position, the moves on the boards, what has been looked at, whether the final has been earned, and what the player pencilled into line 2 |
| `liebe-auf-den-ersten-log/v4` | The save of the previous version (the archive story). **Read once, never changed or deleted.** |
| `liebe-auf-den-ersten-log/v3` | The save of the version before that (the dating sim). **Read once, never changed or deleted.** |
| `liebe-auf-den-ersten-log/findings` | The dating sim's collectibles. **Not used, never changed or deleted.** |
| `liebe-auf-den-ersten-log/v5-corrupt` | Only appears if a v5 save ever fails to parse: a copy of it, taken before a fresh one starts |

Coming from an earlier version:

* Language and sound settings carry over.
* A player who had earned the final there keeps access to it. The title
  screen offers the target data straight away, and the new story is there to
  play on top.
* A player who was part-way through sees a one-time notice that the story has
  been rewritten and starts the new one fresh.

**Play from the start** (title screen, menu, target data) replays the story
and keeps the earned final. **Erase everything** on the title screen wipes
the current save back to a new game but keeps language, sound and motion. It
still never touches the old keys above. Both ask first.

---

## Customising

Everything a player reads lives in **`js/story.js`** as `{ de, en }` pairs:
the cast, the interface strings, every line, every choice, what there is to
say about each thing in the room at each stage, and all the text of the
boards. Translating the game or rewriting its jokes means editing that file
and nothing else. `node tests/run.js` will tell you if a translation is
missing, a line is too long, the LOG has started saying "I", or a number
quoted in the script no longer matches a board.

The rules the script follows (and the tests check): every line at most 190
characters; a scene is at least three lines; jokes are said out loud, nobody
has to guess what was meant; the LOG is not a villain, it is thorough.

| File | What is in it |
|------|---------------|
| `js/coords.js` | Cache config, the digit mask, coordinate formatting. **Owner file; generated by `tools/setup.html`.** |
| `js/story.js` | **All text**, the main path, and what each thing in the room says. Pure data. |
| `js/puzzles.js` | The three boards as rules: moves, what counts as solved, replay. Pure, no DOM. |
| `js/logic.js` | The story runner: lines, choices, the room, the boards. Pure, no DOM. |
| `js/progress.js` | The save file, migration from old saves, and the measurement → shard adapter. Pure, no DOM. |
| `js/iso.js` | The drawing pipeline of *Die Kalibrierungsanlage III*, ported to plain JavaScript: palette, dithering, materials, the 2:1 projection, baked light |
| `js/actors.js` | R-3MI and V-TGM as that game models them, with the poses and faces this story needs |
| `js/room.js` | The log room: geometry, materials, light for each stage, what can be touched |
| `js/stage.js` | Draws the room every frame, with the two units behind and in front of things |
| `js/boards.js` | Draws the three boards, their small twins on the walls, the logbook page and the photo |
| `js/game.js` | The page: typewriter, buttons, pointer and keyboard, board panel, menu, target data, title |
| `js/emblem.js` | The Team_Aperture emblem as palette data |
| `js/art.js`, `js/logo.js` | The Kalibrierungsanlage badge on the title screen and its drawing kit |
| `js/audio.js` | The soundtrack and every sound effect, synthesised |
| `tools/setup.html` | Cache-owner console: coordinates in, config block out |

**The cache's own name is translated too.** `cacheName` and `cacheNameLines`
feed the badge's neon banner, the title heading and the browser tab. The rest
of the badge comes from `facility`, `motto`, `facilityTag` and `sectorTab`.

**Line 2 of the logbook** is the player's. On the target-data screen, under
the logbook page, there is a field: whatever is typed there is written onto
line 2 in pencil, letter by letter, and the LOG and both units comment on it.
It is a rehearsal for the real book and says so. The entry is kept in the
save, in the player's own browser, and is sent nowhere. The remarks are in
`STORY.line2` in `js/story.js`, one set of three lines per kind of entry;
`LOGIC.line2Kind` decides which kind an entry is (the player's own name, one
of the two names already on line 1, the LOG, the plant, or a job title).
The page can show capitals, digits, ä ö ü and common punctuation, up to
twenty characters; anything else is left out before it is written.

**The look** is that of *Die Kalibrierungsanlage III*: the same 28 colours
(plus four pinks that belong to Sector 7C), the same ordered dithering, the
same way of lighting a room once and keeping the result. The art code is a
port of that project's own, by the same team; the two robot models are
pixel-identical to it before this story's extra poses.

**The emblem** is the team's own pixel mark, taken from the sister project
*Die Kalibrierungsanlage III* (`src/art/brand/emblem.ts`). In this story it is
the photo the LOG takes at the end. To swap the mark, replace the rows in
`js/emblem.js` with another render of the same size.

---

## Tests

```bash
node tests/run.js      # text, story, boards, saves, adapter, codec — no browser needed
node tests/e2e.js      # the real page in headless Chromium (needs Playwright)
```

`tests/run.js` checks the text rules, plays all 18 combinations of decisions
with and without looking at everything, and reloads the save after every
single step. It counts each board through with rules written a second time in
the test (all 40,320 plug layouts, all 32 charts, all 132 walks), checks that
help never points into a dead end, and checks every number the script quotes
from a board. It also covers the migration of both old save formats, broken
and edited saves, replay versus erase, the adapter, the codec with
leading-zero digits and the owner tool's parser, and it builds the room, the
boards and the pictures without a browser. It checks that nothing said in the
story is cacher talk or names anybody from the later games, and what can and
cannot be written on line 2.

`tests/e2e.js` plays two contrasting routes in a real browser, one
keyboard-only on a desktop and one touch-only on a phone, looking at
everything. It reloads and switches language in the middle of lines, choices
and boards, measures the layout on six screen sizes (whole device pixels per
game pixel, nothing off screen, the way on always in reach), and covers names
and focus, old and broken saves, blocked storage, offline use under a
sub-path, `file://` and the setup round trip. It signs line 2 with the
keyboard on a desktop and by touch on a small phone. It also comes back as a visitor
whose browser still has the previous release stored (served straight from
git), and as a player in the middle of the game while the owner publishes new
coordinates, also in a browser that cannot store anything or whose storage is
full. It never prints the coordinates.

---

## Related

Part of the Team_Aperture Kalibrierungsanlage series. R-3MI and V-TGM, their
colours and their two-language double act come from
[anlage-ii](https://github.com/Team-Aperture/anlage-ii). The look, the art
pipeline, the robot models and the emblem come from
[kalibrierungsanlage-iii](https://github.com/Team-Aperture/kalibrierungsanlage-iii).
The title badge follows the house style of
[rundheitsprotokoll](https://github.com/Team-Aperture/rundheitsprotokoll).

## Disclaimer

Unofficial, non-commercial fan project. Not affiliated with, endorsed by or
sponsored by Geocaching HQ, Groundspeak, or any listing platform. All
characters are fictional. Please cache responsibly, respect local rules, and
do not feed the Muggles.
