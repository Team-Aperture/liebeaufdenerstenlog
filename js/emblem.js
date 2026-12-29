/* =====================================================================
 * emblem.js — the Team_Aperture emblem, as data.
 *
 * SOURCE: this is the team's own pixel emblem, taken from the sister
 * project "Die Kalibrierungsanlage III" (Team-Aperture/
 * kalibrierungsanlage-iii, src/art/brand/emblem.ts, rendered with its
 * resting light state red = green = spark = 0.25). That file is the
 * single source of truth for the mark; this one only stores its output
 * so the game needs no build step. The 28-colour palette is the KA-III
 * palette (src/art/palette.ts), index for index.
 *
 * To replace the mark, swap the rows below for another render of the
 * same size. Nothing else in the game hard-codes a pixel of it:
 *
 *   SIMPLE  47 x 47  the emblem at rest (index 0-27, '.' clear)
 *   LIT     47 x 47  the same frame at full glow: in this game, the photo
 *                    the LOG takes when the two hands meet (MESSFOTO 7C-0001)
 *   BADGE   15 x 15  the hand-authored small badge
 *
 * Row characters are base-28 palette indices: 0-9 then a-r.
 *
 * The mark can also be had in parts, all DERIVED from SIMPLE and never
 * drawn separately: layer "a" is every column up to and including the
 * seam (the small red-eyed unit), layer "b" every column from the seam on
 * (the tall green-eyed unit), and the spark between their hands belongs
 * to neither. a + b + spark reproduce SIMPLE pixel for pixel
 * (tests/run.js checks).
 * ===================================================================== */
"use strict";

(function (root) {
  const W = 47, H = 47;
  /** Column where the two hands meet, and the row of the contact. */
  const SEAM = 23, CONTACT = 17;
  /** What sits under the spark while only one stamp is down. */
  const FILL = 22;

  const ROWS = {
    simple: [
      "...................000000000...................",
      "...............00055554445555000...............",
      ".............005543332222233345500.............",
      "...........0054322100000000012234500...........",
      "..........054321bbhh1111111nnll123450..........",
      "........00432bbhhiii1111111ooonnll23400........",
      ".......00432bbiiihhb1111111lnnoooll23400.......",
      "......00431bhiihbbbb111l111llllnoonl13400......",
      ".....004300iihhbbbblblllllllllllmnoo003400.....",
      ".....043b011hbbb1lllllllllllll1llln110l340.....",
      "....0431biibbbb1llllllllllllll0000llool1340....",
      "...0332biibb111llllllllmlllll089980llool2330...",
      "...043bhihbbb1llllllmmmmmmml08999870lnonl340...",
      "..033bbihbb11llllllmmmmqmmmm09po98o0llnoll330..",
      "..033biibbb1llllllmmmqmkmqmm08oo87o0llmool330..",
      ".0331hihbb111lllllmmm0kkk0mm078877601llnon1330.",
      ".033bhibb111lllllmmmq89ra9qmm067760111llonl330.",
      ".032bihbb00llllllmm0i79ra8o0mm06500l111lnol230.",
      ".231hihb0780lllllmm0i68r98o0m0899980l1llnon132.",
      "033bhibb0ij6000000mm067q870m089aa987001llonl330",
      "033biibb0ii067788800870m090m0989998o8o0llool330",
      "033bihbb0ii0h788999760mmm090807898708o0llnol330",
      "033bihbb067h778899990mmmm080800787008o0llnol330",
      "033bihbb10i67788119980mmmm060l067600601llnol330",
      "0330ihbb10i56781ij1880mlmll0ll0898008o0llno0330",
      "033011bb10i56771ii1880llllllll0676008o0ll110330",
      "0330iibb10i55677118870lllllll0789870090lloo0330",
      "023bhibb10i45566777760lllllll08708n0101llonl320",
      ".232hihbb10h455666660llllllll08708n011llnon232.",
      ".033bihb1110h4455550lllllllll09809o0111lnol330.",
      ".033bhibb1110444440llllllllll08708n011llonl330.",
      ".0232hihbb1076000760lllllllll08708n01llnon2320.",
      "..033biihbb087010870lllllllll0760760llmool330..",
      "..023bbihb07887078870l1l1l1l08980890llnoll320..",
      "...033bhih055550555501l1l1l106660660lnonl330...",
      "...0133bii100bhhhhb0111111111mnnnnm11ool3320...",
      "....0232bii0000000000000000000000000ool2320....",
      ".....033bbiih000000000000000000000nooll330.....",
      ".....0034bbih100000000000000000001noll4300.....",
      "......00333011110000000000000001111033300......",
      ".......003330011111000000000111110034300.......",
      "........0023300111111111111111110033200........",
      "..........013343001111111111100343310..........",
      "...........0023334300000000034333200...........",
      ".............001233344444443332100.............",
      "...............00012222322221000...............",
      "...................000000000..................."
    ],
    lit: [
      "...................000000000...................",
      "...............00055554445555000...............",
      ".............005543332222233345500.............",
      "...........0054322100000000012234500...........",
      "..........054321bbii1111111ooll123450..........",
      "........00432bbiijjj1111111pppooll23400........",
      ".......00432bbjjjiib1111111loopppll23400.......",
      "......00431bijjibbbb111l111lllloppol13400......",
      ".....004300jjihbbbblblllllllllllmopp003400.....",
      ".....043b011ibbb1llllllmllllll1lllo110l340.....",
      "....0431bjjbbbb1lllllllqllllll0000llppl1340....",
      "...0332bjjbb111llllllllqlllll089980llppl2330...",
      "...043bijibbb1llllllmmmkmmml08999870lopol340...",
      "..033bbjibb11llllllmmmmkmmmm09pp98p0llopll330..",
      "..033bjjbbb1llllllmmmqqrqqmm08pp87p0llmppl330..",
      ".0331ijibb111lllllmmmqkrkqmm078877601llopo1330.",
      ".033bijbb111lllllmmqk89ra9kqm067760111llpol330.",
      ".032bjibb00llllllmm0j79ra8p0mm06500l111lopl230.",
      ".231ijib0780lllllmm0j68r98p0m0899980l1llopo132.",
      "033bijbb0jk6000000mm067q870m089aa987001llpol330",
      "033bjjbb0jj067788800870m090m0989998p8p0llppl330",
      "033bjibb0jj0i788999760mmm090807898708p0llopl330",
      "033bjibb067i778899990mmmm080800787008p0llopl330",
      "033bjibb10j67788119980mmmm060l067600601llopl330",
      "0330jibb10j56781jk1880mlmll0ll0898008p0llop0330",
      "033011bb10j56771ij1880llllllll0676008p0ll110330",
      "0330jjbb10j55677118870lllllll0789870090llpp0330",
      "023bijbb10j45566777760lllllll08708o0101llpol320",
      ".232ijibb10i455666660llllllll08708o011llopo232.",
      ".033bjib1110i4455550lllllllll09809p0111lopl330.",
      ".033bijbb1110444440llllllllll08708o011llpol330.",
      ".0232ijibb1076000760lllllllll08708o01llopo2320.",
      "..033bjjhbb087010870lllllllll0760760llmppl330..",
      "..023bbjib07887078870l1l1l1l08980890llopll320..",
      "...033biji055550555501l1l1l106660660lopol330...",
      "...0133bjj100hiiiih0111111111noooon11ppl3320...",
      "....0232bjj0000000000000000000000000ppl2320....",
      ".....033bbjji000000000000000000000oppll330.....",
      ".....0034bbji100000000000000000001opll4300.....",
      "......00333011110000000000000001111033300......",
      ".......003330011111000000000111110034300.......",
      "........0023300111111111111111110033200........",
      "..........013343001111111111100343310..........",
      "...........0023334300000000034333200...........",
      ".............001233344444443332100.............",
      "...............00012222322221000...............",
      "...................000000000..................."
    ],
    badge: [
      ".....33333.....",
      "...33ii1oo33...",
      "..3ii11111oo3..",
      ".3i111111aa1o3.",
      ".3i1111k1oa1o3.",
      "3i11119ra1911o3",
      "3i1111911aa91o3",
      "3i1189111aa91o3",
      "3i188i811a911o3",
      "3i18888119991o3",
      ".31188111a1a13.",
      ".31811811a1a13.",
      "..31111111113..",
      "...331111133...",
      ".....33333....."
    ]
  };

  const PALETTES = {
    /* KA-III, src/art/palette.ts */
    warm: [
      "#07080d", "#0c0f17", "#121723", "#19202e", "#212a3b", "#2b3549", "#374259",
      "#47526a", "#5c6780", "#77819a", "#979fb3", "#261a17", "#3b281e", "#563a24",
      "#74502b", "#946833", "#b6893f", "#a8343a", "#f22f2f", "#ff7a6b", "#ffd5c2",
      "#0d1d18", "#1a3d30", "#2a7d5c", "#52d39c", "#3cf2e2", "#e9b44c", "#f3f1ea"
    ],
    /* The same indices pushed into ice: used once, by something that is
     * not supposed to be watching. */
    cold: [
      "#03060c", "#060b15", "#0a1220", "#0e192b", "#132238", "#182b46", "#1f3657",
      "#29456b", "#355681", "#4a6d99", "#6788b3", "#0b1424", "#0f1c30", "#16263f",
      "#1d3150", "#253d62", "#2f4b75", "#2b4f86", "#4f86d8", "#7fb0f0", "#cfe4ff",
      "#06121c", "#0c2133", "#1d4f75", "#5aa9e0", "#9fe0ff", "#a9c8ee", "#eef6ff"
    ]
  };

  const CH = "0123456789abcdefghijklmnopqr";
  const idxAt = (rows, x, y) => {
    const c = rows[y] ? rows[y].charAt(x) : ".";
    return c === "." || c === "" ? -1 : CH.indexOf(c);
  };

  /* The spark: the bright pixels around the contact point. */
  const SPARK = new Set();
  for (let y = CONTACT - 10; y <= CONTACT + 6; y++) {
    for (let x = SEAM - 7; x <= SEAM + 7; x++) {
      const i = idxAt(ROWS.simple, x, y);
      if (i === 20 || i === 26 || i === 27) SPARK.add(y * W + x);
    }
  }

  /**
   * Pixels of one layer as [x, y, index] triples.
   *   "all"   the finished emblem
   *   "a"     stamp A: columns 0..SEAM, spark pixels filled with backdrop
   *   "b"     stamp B: columns SEAM..46, likewise
   *   "spark" only the spark
   */
  function pixels(layer, variant) {
    const rows = ROWS[variant || "simple"] || ROWS.simple;
    const w = rows[0].length, h = rows.length;
    const seam = (w - 1) >> 1;
    const out = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idxAt(rows, x, y);
        if (i < 0) continue;
        const sp = SPARK.has(y * W + x) && w === W && rows !== ROWS.lit;
        if (layer === "spark") { if (sp) out.push([x, y, i]); continue; }
        if (layer === "a" && x > seam) continue;
        if (layer === "b" && x < seam) continue;
        out.push([x, y, (layer === "a" || layer === "b") && sp ? FILL : i]);
      }
    }
    return out;
  }

  /* Canvas side: each (layer, variant, palette) is rasterised once. */
  const cache = {};
  function raster(layer, variant, palette) {
    const key = layer + "|" + variant + "|" + palette;
    if (cache[key]) return cache[key];
    if (typeof document === "undefined") return null;
    const rows = ROWS[variant] || ROWS.simple;
    const c = document.createElement("canvas");
    c.width = rows[0].length;
    c.height = rows.length;
    const g = c.getContext("2d");
    const pal = PALETTES[palette] || PALETTES.warm;
    pixels(layer, variant).forEach((p) => {
      g.fillStyle = pal[p[2]];
      g.fillRect(p[0], p[1], 1, 1);
    });
    cache[key] = c;
    return c;
  }

  /**
   * Draw at the top-left corner (x, y).
   * opts: { variant: simple|lit|badge, layer: all|a|b|spark,
   *         palette: warm|cold, alpha, scale }
   */
  function draw(ctx, x, y, opts) {
    const o = opts || {};
    const c = raster(o.layer || "all", o.variant || "simple", o.palette || "warm");
    if (!c) return;
    const s = o.scale || 1;
    const fade = o.alpha != null && o.alpha < 1;
    if (fade) { ctx.save(); ctx.globalAlpha = Math.max(0, o.alpha); }
    ctx.drawImage(c, Math.round(x), Math.round(y), c.width * s, c.height * s);
    if (fade) ctx.restore();
  }

  root.EMBLEM = {
    W: W, H: H, SEAM: SEAM, CONTACT: CONTACT, FILL: FILL,
    ROWS: ROWS,
    PALETTES: PALETTES,
    SPARK: SPARK,
    pixels: pixels,
    draw: draw
  };
})(typeof window !== "undefined" ? window : globalThis);
