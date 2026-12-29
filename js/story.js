/* =====================================================================
 * story.js — everything anybody says, in German and English.
 *
 * Pure data. To translate the game or rewrite a joke, edit this file
 * and nothing else; `node tests/run.js` then checks the rules below.
 *
 * WHO SPEAKS HOW
 *   log    LOG 7C, the sector's log. Notices in CAPITALS, addresses you
 *          as "Sie", never says "ich", means exactly what it says. It is
 *          not a villain. It is thorough.
 *   r3mi   speaks German whatever the interface language is; `en` is the
 *          subtitle. Chatty, fond of numbers, lists and manuals. Always
 *          says "V-TGM", never a pronoun.
 *   vtgm   speaks English whatever the interface language is; `de` is
 *          the subtitle. Short but complete sentences. No pronoun for
 *          V-TGM anywhere in the narration.
 *   note   a stage direction, in the interface language. Used sparingly.
 *
 * RULES (tests/run.js enforces them)
 *   - every line exists in both languages and is at most 190 characters
 *   - a scene, and the first look at anything, is at least three lines;
 *     looking again may be one full sentence
 *   - jokes are said out loud; nobody has to guess what was meant
 *
 * A LINE may carry:
 *   mood   portrait of the speaker (see actors.js)
 *   act    { r3mi: clip, vtgm: clip } sprite clips to play from here on
 *   dist   3 | 2 | 1 | 0: the two walk to that distance
 *   fx     a stage effect (see stage.js)
 *   cue    a sound
 *   if     { choiceName: value | [values] }: only said on that route
 * ===================================================================== */
"use strict";

(function (root) {
  const T = (de, en) => ({ de: de, en: en });
  const say = (who, de, en, x) => Object.assign({ who: who, text: { de: de, en: en } }, x || {});
  const LOG = (de, en, x) => say("log", de, en, x);
  const RM = (de, en, mood, x) => say("r3mi", de, en, Object.assign({ mood: mood || "neutral" }, x));
  /* English first for V-TGM: that is what is spoken; German is the subtitle. */
  const VT = (en, de, mood, x) => say("vtgm", de, en, Object.assign({ mood: mood || "neutral" }, x));
  const N = (de, en, x) => say("note", de, en, x);

  const cast = {
    log:  { name: T("LOG 7C", "LOG 7C"), tint: "#52d39c", system: true },
    r3mi: { name: T("R-3MI", "R-3MI"), tint: "#52d39c", actor: "r3mi", speaks: "de" },
    vtgm: { name: T("V-TGM", "V-TGM"), tint: "#ff7a6b", actor: "vtgm", speaks: "en" },
    note: { name: T("", ""), tint: "#e9b44c", note: true }
  };

  /* ==================================================================
   * Interface
   * ================================================================== */
  const ui = {
    de: {
      cacheName: "Liebe auf den ersten Log",
      cacheNameLines: ["Liebe auf", "den ersten Log"],
      facility: "DIE KALIBRIERUNGSANLAGE",
      facilityTag: "EINRICHTUNG ZUR PRAEZISIONSKALIBRIERUNG",
      sectorTab: "7C",
      motto: "TESTEN. MESSEN. VERLIEBEN.",
      bootLines: [
        "KALIBRIERUNGSANLAGE // SEKTOR 7C",
        "LOG 7C ......... BEREIT",
        "LOGBUECHER ..... 2316 EINTRAEGE",
        "ABGLEICH ....... 1 ABWEICHUNG",
        "PRUEFPERSON .... WIRD GESUCHT",
        "GEFUNDEN: SIE"
      ],
      kicker: "SEKTOR 7C · LOGZENTRALE",
      subtitle: "Zwei Einheiten, ein Logbuch, eine Abweichung. Das LOG möchte wissen, wer den Messpunkt zuerst gefunden hat. Beide sagen: die jeweils andere.",
      titleNeed: "Ein Rätselspiel für einen Mystery-Cache. Rund 20 bis 30 Minuten, drei Messungen, keine Zeitmessung. Am Ende gibt das LOG die Final-Koordinaten frei.",
      start: "Neues Spiel",
      resume: "Fortsetzen",
      openCoords: "Zieldaten ansehen",
      lookAround: "Weiter umsehen",
      replay: "Von vorn spielen",
      resetAll: "Alles löschen",
      toTitle: "Zum Titelbild",
      lang: "EN", langName: "Switch to English",
      sound: "Ton", on: "an", off: "aus",
      motion: "Bewegung", motionFull: "normal", motionLess: "ruhig",
      ok: "Verstanden",
      disclaimer: "Inoffizielles, nicht-kommerzielles Fanprojekt von Team_Aperture. Nicht mit Geocaching HQ / Groundspeak verbunden. Alle Figuren sind erfunden.",
      saved: "Der Spielstand bleibt in diesem Browser.",
      noStorage: "Dieser Browser speichert nichts. Das Spiel läuft trotzdem, vergisst aber alles beim Schließen.",
      offlineReady: "Funktioniert auch ohne Netz.",
      legacyNote: "Du hattest die Final-Koordinaten in der früheren Fassung schon freigespielt. Sie bleiben offen: »Zieldaten ansehen«. Die Geschichte ist neu und lässt sich trotzdem spielen.",
      freshNotice: "Die Geschichte wurde neu geschrieben. Dein alter Spielstand ist noch da und wurde nicht angerührt, aber das neue Spiel beginnt von vorn.",
      corruptNotice: "Der Spielstand ließ sich nicht lesen. Eine Kopie wurde zurückgelegt, das Spiel beginnt neu.",
      confirmReplay: "Von vorn beginnen? Freigegebene Zieldaten bleiben freigegeben.",
      yesReplay: "Von vorn",
      yesReset: "Alles löschen",
      no: "Nein, zurück",
      langFull: "Sprache: Deutsch",
      confirmReset: "Wirklich alles löschen? Auch die freigegebenen Zieldaten. Sprache und Ton bleiben.",

      menu: "Menü",
      menuTitle: "LOG 7C · PAUSE",
      menuContinue: "Weiter",
      protocol: "Protokoll",
      protocolTitle: "PROTOKOLL DER PRÜFPERSON",
      protocolEmpty: "Noch nichts notiert. Das ändert sich mit dem ersten Handgriff.",
      protocolHint: "Alles, was das LOG über dich festgehalten hat.",
      close: "Schließen",
      showAll: "Alles im Raum zeigen",
      showAllOff: "Liste ausblenden",
      goal: "ALS NÄCHSTES",
      next: "Weiter",
      skip: "Zeile zeigen",
      status: (dist) => "SEKTOR 7C · LOGZENTRALE · MINDESTABSTAND: " + dist + " M",
      statusFree: "SEKTOR 7C · LOGZENTRALE · ABGLEICH ABGESCHLOSSEN",
      statusShort: (dist) => "7C · ABSTAND: " + dist + " M",
      statusFreeShort: "7C · ABGESCHLOSSEN",
      stageLabel: "Die Logzentrale von Sektor 7C",
      hintKeys: "Enter oder Leertaste: weiter · Zahlen: Antwort wählen · Tab: Dinge im Raum",
      hintTouch: "Tippen: weiter · Dinge im Raum antippen",
      say: "Antworten",
      chapter: ["Abweichung 7C-0001", "Messung 1 · Leitungen", "Messung 2 · Einheiten", "Messung 3 · Ort", "Sonstige", "Zeile 2"],

      /* puzzle panel */
      pGoal: "ZIEL",
      pSteps: "SO GEHT'S",
      pLegend: "ZEICHEN",
      pHelp: "Hilfe holen",
      pHelpOf: (n) => n + "/3",
      pHelpNone: "Hilfe · 3/3 gelesen",
      pUndo: "Rückgängig",
      pReset: "Von vorn",
      pClose: "Schließen",
      pPractice: "ÜBUNG",
      pReal: "MESSUNG",
      pNext: "Weiter zur Messung",
      pDone: "Messung abschließen",
      pSolved: "Erledigt.",
      pHelpTitle: "HILFE",
      pQuestions: "DIE FRAGEN IM WORTLAUT",
      pWayOf: (who) => "DER WEG VON " + who,
      pArrives: (who, where) => who + " kommt an bei: " + where,
      left: "links", right: "rechts", right2: "richtig", wrong2: "falsch",

      /* the room, when nobody is talking */
      roomTitle: "Der Raum",
      roomText: "Tippe an, was du dir ansehen willst. Der Diamant zeigt, wo es weitergeht. Alles andere ist freiwillig, und meistens ein Witz.",
      roomFree: "Der Abgleich ist abgeschlossen. Im Raum hat sich einiges geändert: Sieh dich ruhig noch einmal um.",
      roomHint: "Ein Punkt heißt: noch nicht angesehen.",
      lookAt: "Ansehen:",
      backTo: "Weiter:",
      coordsShort: "Zieldaten",
      cardPage: "Eintrag 1 · Logbuch am Messpunkt",
      cardPageAlt: "Eine Logbuchseite. In Zeile 1 stehen zwei Namen nebeneinander: R-3MI in kleiner roter Schrift, die 3 doppelt unterstrichen, und V-TGM in großer grüner Schrift auf einer Lineallinie. Zeile 2 ist leer.",
      cardPhoto: "Messfoto 7C-0001",
      cardPhotoAlt: "Ein Foto: V-TGM springt, R-3MI beugt sich herunter, ihre Hände treffen sich, dazwischen ein Funke. Es ist das Emblem von Team_Aperture.",
      redLine: "ROTER KNOPF: {n} MAL GEDRÜCKT. DAVON PRÜFPERSON: {m}.",

      /* reward */
      rewardTitle: "ZIELDATEN",
      rewardLead: "Zeile 1 ist vergeben. Zweimal. Deine Zeile wartet. Bitte einen Stift mitbringen: R-3MI fragt hinterher danach.",
      rewardNote: "Der Umgebungsplan im Spiel ist erfunden. Für die Suche gelten allein diese Koordinaten und das Listing.",
      line2Label: "Zeile 2",
      line2Placeholder: "dein Name",
      line2Write: "Eintragen",
      line2Hint: "Zeile 2 gehört dir. Hier kannst du dich schon einmal zur Probe eintragen: mit Bleistift, und nur in diesem Browser.",
      line2Free: "Zeile 2 ist frei.",
      line2Has: (name) => "In Zeile 2 steht mit Bleistift: " + name + ".",
      coordsLabel: "Ort des ersten Logs · Final-Koordinaten",
      copy: "Koordinaten kopieren",
      copied: "Kopiert.",
      copyFailed: "Bitte von Hand markieren.",
      openOsm: "OpenStreetMap",
      openGoogle: "Google Maps",
      openGeo: "Karten-App",
      checker: "Lösung prüfen",
      posted: "Listing-Koordinaten",
      checksum: "Quersumme aller zehn Ziffern",
      distance: "Entfernung vom Listing",
      hintLabel: "Hinweis (antippen zum Entschlüsseln)",
      legacyLead: "Diese Zieldaten hast du dir schon in der früheren Fassung verdient. Sie gelten weiter.",
      back: "Zurück",

      /* objects, for labels and screen readers */
      names: {
        log: "LOG 7C", buttons: "Die zwei Knöpfe", panel: "Steckfeld", chart: "Tafel WER IST WER", map: "Umgebungsplan",
        sign: "Motto", heart: "Leuchtzeichen", door: "Ausgang", lockers: "Spinde", tins: "Drei Behälter", clock: "Wanduhr",
        mugs: "Zwei Tassen", plant: "Zimmerpflanze", line: "Messlinie", r3mi: "R-3MI", vtgm: "V-TGM"
      }
    },
    en: {
      cacheName: "Love On The First Log",
      cacheNameLines: ["Love On", "The First Log"],
      facility: "DIE KALIBRIERUNGSANLAGE",
      facilityTag: "PRECISION CALIBRATION FACILITY",
      sectorTab: "7C",
      motto: "TESTEN. MESSEN. VERLIEBEN.",
      bootLines: [
        "KALIBRIERUNGSANLAGE // SECTOR 7C",
        "LOG 7C ......... READY",
        "LOGBOOKS ....... 2316 ENTRIES",
        "RECONCILIATION . 1 DEVIATION",
        "EXAMINER ....... WANTED",
        "FOUND: YOU"
      ],
      kicker: "SECTOR 7C · LOG ROOM",
      subtitle: "Two units, one logbook, one deviation. The LOG would like to know who found the survey point first. Each of them says: the other one.",
      titleNeed: "A puzzle game for a mystery cache. About 20 to 30 minutes, three measurements, nothing is timed. At the end the LOG releases the final coordinates.",
      start: "New game",
      resume: "Continue",
      openCoords: "View target data",
      lookAround: "Keep looking around",
      replay: "Play from the start",
      resetAll: "Erase everything",
      toTitle: "To the title",
      lang: "DE", langName: "Auf Deutsch umschalten",
      sound: "Sound", on: "on", off: "off",
      motion: "Motion", motionFull: "normal", motionLess: "calm",
      ok: "Understood",
      disclaimer: "Unofficial, non-commercial fan project by Team_Aperture. Not affiliated with Geocaching HQ / Groundspeak. All characters are fictional.",
      saved: "Progress stays in this browser.",
      noStorage: "This browser stores nothing. The game still runs, but forgets everything when closed.",
      offlineReady: "Also works without a signal.",
      legacyNote: "You had already unlocked the final coordinates in the earlier version. They stay open: “View target data”. The story is new and can still be played.",
      freshNotice: "The story has been rewritten. Your old save is still there and has not been touched, but the new game starts from the beginning.",
      corruptNotice: "The save could not be read. A copy has been kept, and the game starts afresh.",
      confirmReplay: "Start from the beginning? Released target data stays released.",
      yesReplay: "Start over",
      yesReset: "Erase everything",
      no: "No, go back",
      langFull: "Language: English",
      confirmReset: "Really erase everything? The released target data too. Language and sound stay.",

      menu: "Menu",
      menuTitle: "LOG 7C · PAUSED",
      menuContinue: "Continue",
      protocol: "Record",
      protocolTitle: "RECORD OF THE EXAMINER",
      protocolEmpty: "Nothing noted yet. That changes with the first thing you touch.",
      protocolHint: "Everything the LOG has written down about you.",
      close: "Close",
      showAll: "Show everything in the room",
      showAllOff: "Hide the list",
      goal: "NEXT",
      next: "Next",
      skip: "Show line",
      status: (dist) => "SECTOR 7C · LOG ROOM · MINIMUM DISTANCE: " + dist + " M",
      statusFree: "SECTOR 7C · LOG ROOM · RECONCILIATION COMPLETE",
      statusShort: (dist) => "7C · DISTANCE: " + dist + " M",
      statusFreeShort: "7C · COMPLETE",
      stageLabel: "The log room of Sector 7C",
      hintKeys: "Enter or Space: next · numbers: pick an answer · Tab: things in the room",
      hintTouch: "Tap: next · tap things in the room",
      say: "Reply",
      chapter: ["Deviation 7C-0001", "Measurement 1 · Lines", "Measurement 2 · Units", "Measurement 3 · Place", "Other", "Line 2"],

      pGoal: "GOAL",
      pSteps: "HOW IT WORKS",
      pLegend: "SIGNS",
      pHelp: "Get help",
      pHelpOf: (n) => n + "/3",
      pHelpNone: "Help · 3/3 read",
      pUndo: "Undo",
      pReset: "Start over",
      pClose: "Close",
      pPractice: "PRACTICE",
      pReal: "MEASUREMENT",
      pNext: "On to the measurement",
      pDone: "Finish the measurement",
      pSolved: "Done.",
      pHelpTitle: "HELP",
      pQuestions: "THE QUESTIONS IN FULL",
      pWayOf: (who) => "THE WAY OF " + who,
      pArrives: (who, where) => who + " arrives at: " + where,
      left: "left", right: "right", right2: "right", wrong2: "wrong",

      roomTitle: "The room",
      roomText: "Tap whatever you want to look at. The diamond shows where the story goes on. Everything else is optional, and usually a joke.",
      roomFree: "The reconciliation is complete. A few things in the room have changed: feel free to look around once more.",
      roomHint: "A dot means: not looked at yet.",
      lookAt: "Look at:",
      backTo: "Continue:",
      coordsShort: "Target data",
      cardPage: "Entry 1 · logbook at the survey point",
      cardPageAlt: "A logbook page. Line 1 holds two names side by side: R-3MI in small red writing, the 3 underlined twice, and V-TGM in large green writing on a ruler line. Line 2 is empty.",
      cardPhoto: "Measurement photo 7C-0001",
      cardPhotoAlt: "A photo: V-TGM is jumping, R-3MI is bending down, their hands meet, a spark between them. It is the Team_Aperture emblem.",
      redLine: "RED BUTTON: PRESSED {n} TIMES. OF THOSE BY THE EXAMINER: {m}.",

      rewardTitle: "TARGET DATA",
      rewardLead: "Line 1 is taken. Twice. Your line is waiting. Please bring a pen: R-3MI will ask about it afterwards.",
      rewardNote: "The site plan in the game is made up. For the search, only these coordinates and the listing count.",
      line2Label: "Line 2",
      line2Placeholder: "your name",
      line2Write: "Sign",
      line2Hint: "Line 2 is yours. You can sign it here as a rehearsal: in pencil, and only in this browser.",
      line2Free: "Line 2 is free.",
      line2Has: (name) => "Line 2 says, in pencil: " + name + ".",
      coordsLabel: "Place of the first log · final coordinates",
      copy: "Copy coordinates",
      copied: "Copied.",
      copyFailed: "Please select by hand.",
      openOsm: "OpenStreetMap",
      openGoogle: "Google Maps",
      openGeo: "Maps app",
      checker: "Check solution",
      posted: "Posted coordinates",
      checksum: "Cross-sum of all ten digits",
      distance: "Distance from the listing",
      hintLabel: "Hint (tap to decode)",
      legacyLead: "You earned this target data in the earlier version. It still stands.",
      back: "Back",

      names: {
        log: "LOG 7C", buttons: "The two buttons", panel: "Patch panel", chart: "Chart WER IST WER", map: "Site plan",
        sign: "Motto", heart: "Light sign", door: "Exit", lockers: "Lockers", tins: "Three containers", clock: "Wall clock",
        mugs: "Two mugs", plant: "Potted plant", line: "Measuring line", r3mi: "R-3MI", vtgm: "V-TGM"
      }
    }
  };

  /* ==================================================================
   * The main path
   *
   * A beat is either a scene that plays, something in the room that has
   * to be touched (with the goal line that says so), or a board.
   * ================================================================== */
  const beats = [
    { id: "pro.arrive", scene: "pro.arrive", chapter: 0 },
    { id: "pro.button", tap: "buttons", scene: "pro.button", chapter: 0,
      goal: T("Bestätige deine Beförderung: die Knöpfe am Pult des LOG.", "Confirm your promotion: the buttons on the LOG's console.") },
    { id: "pro.case", scene: "pro.case", chapter: 0 },
    { id: "m1.go", tap: "panel", scene: "m1.intro", chapter: 1,
      goal: T("Messung 1: Sieh dir das Steckfeld an der linken Wand an.", "Measurement 1: look at the patch panel on the left wall.") },
    { id: "m1.board", puzzle: "kabel", at: "panel", chapter: 1,
      goal: T("Messung 1: Zurück ans Steckfeld. Dort kreuzen sich noch Kabel.", "Measurement 1: back to the patch panel. Cables are still crossing there.") },
    { id: "m1.out", scene: "m1.outro", chapter: 1, record: 1 },
    { id: "m2.go", tap: "chart", scene: "m2.intro", chapter: 2,
      goal: T("Messung 2: Sieh dir die Tafel WER IST WER an der linken Wand an.", "Measurement 2: look at the chart WER IST WER on the left wall.") },
    { id: "m2.board", puzzle: "baum", at: "chart", chapter: 2,
      goal: T("Messung 2: Zurück an die Tafel. Noch landet nicht jeder bei sich selbst.", "Measurement 2: back to the chart. Not everyone ends up as themselves yet.") },
    { id: "m2.out", scene: "m2.outro", chapter: 2, record: 2 },
    { id: "m3.go", tap: "map", scene: "m3.intro", chapter: 3,
      goal: T("Messung 3: Sieh dir den Umgebungsplan an der rechten Wand an.", "Measurement 3: look at the site plan on the right wall.") },
    { id: "m3.board", puzzle: "weg", at: "map", chapter: 3,
      goal: T("Messung 3: Zurück an den Umgebungsplan. Die Runde ist noch nicht zu Ende.", "Measurement 3: back to the site plan. The round is not finished yet.") },
    { id: "m3.out", scene: "m3.outro", chapter: 3, record: 3 },
    { id: "fin.go", tap: "log", scene: "fin.result", chapter: 4,
      goal: T("Alle drei Ursachen sind ausgeschlossen. Frag das LOG nach dem Ergebnis.", "All three causes are ruled out. Ask the LOG for the result.") },
    { id: "fin.shake", scene: "fin.shake", chapter: 4 },
    { id: "fin.release", scene: "fin.release", chapter: 4, finish: true }
  ];

  /** The goal line once everything is done and the player keeps looking around. */
  const goalAfter = T("Die Zieldaten sind freigegeben (oben rechts). Wer mag, sieht sich noch um.", "The target data is released (top right). Feel free to keep looking around.");

  const scenes = {};

  /* ------------------------------------------------------------------
   * Prologue · ABWEICHUNG 7C-0001
   * ------------------------------------------------------------------ */
  scenes["pro.arrive"] = {
    lines: [
      LOG("LOG 7C. JÄHRLICHER ABGLEICH DER LOGBÜCHER. GEPRÜFT: 2.316 EINTRÄGE. ABWEICHUNGEN: 1.",
          "LOG 7C. ANNUAL RECONCILIATION OF THE LOGBOOKS. CHECKED: 2,316 ENTRIES. DEVIATIONS: 1.", { fx: "crt:abgleich", cue: "boot" }),
      LOG("DIE ABWEICHUNG BETRIFFT EINTRAG NUMMER 1. ES IST DER ERSTE GEMEINSAME EINTRAG DER EINHEITEN R-3MI UND V-TGM.",
          "THE DEVIATION CONCERNS ENTRY NUMBER 1. IT IS THE FIRST JOINT ENTRY OF THE UNITS R-3MI AND V-TGM."),
      LOG("ZUR KLÄRUNG WIRD EINE UNBETEILIGTE PERSON BENÖTIGT. EINHEITEN GELTEN ALS BEFANGEN. PFLANZEN ZÄHLEN NICHT. ES BLEIBEN: SIE.",
          "AN UNINVOLVED PERSON IS REQUIRED TO SETTLE IT. UNITS COUNT AS BIASED. PLANTS DO NOT COUNT. THAT LEAVES: YOU."),
      LOG("SIE WERDEN HIERMIT VON DER TESTPERSON ZUR PRÜFPERSON BEFÖRDERT. DIE BEFÖRDERUNG IST VORÜBERGEHEND UND UNBEZAHLT. GLÜCKWUNSCH.",
          "YOU ARE HEREBY PROMOTED FROM TEST SUBJECT TO EXAMINER. THE PROMOTION IS TEMPORARY AND UNPAID. CONGRATULATIONS."),
      RM("Hiii! Eine Prüfperson! Ich wollte winken, aber Winken zählt vielleicht als Beeinflussung. Ich winke deshalb nur innerlich.",
         "Hiii! An examiner! I wanted to wave, but waving might count as influencing you. So I am only waving on the inside.", "happy", { act: { r3mi: "wave" } }),
      VT("He is waving on the outside. Look at his hand. He does not know he is doing it.",
         "Er winkt äußerlich. Sieh dir seine Hand an. Er merkt es gar nicht.", "amused"),
      RM("Oh. Das ist ein Reflex. Den lasse ich bei der nächsten Wartung nachstellen.",
         "Oh. That is a reflex. I will have it adjusted at the next service.", "nervous", { act: { r3mi: "idle" } }),
      LOG("BITTE BESTÄTIGEN SIE IHRE BEFÖRDERUNG MIT DEM GRÜNEN KNOPF AM PULT. DER ROTE KNOPF WIRD NICHT BENÖTIGT.",
          "PLEASE CONFIRM YOUR PROMOTION WITH THE GREEN BUTTON ON THE CONSOLE. THE RED BUTTON IS NOT REQUIRED.")
    ]
  };

  scenes["pro.button"] = {
    lines: [],
    then: {
      choice: "knopf",
      prompt: T("Am Pult sind zwei Knöpfe. Verlangt ist der grüne.", "There are two buttons on the console. The green one was asked for."),
      options: [
        { id: "gruen", label: T("Den grünen Knopf drücken.", "Press the green button."), next: "pro.green" },
        { id: "rot", label: T("Den roten Knopf drücken.", "Press the red button."), next: "pro.red" }
      ]
    }
  };

  scenes["pro.green"] = {
    lines: [
      LOG("GRÜN. WIE VERLANGT. DAS LOG VERMERKT: PRÜFPERSON BEFOLGT ANWEISUNGEN. DAS IST IN DIESEM SEKTOR SELTEN.",
          "GREEN. AS REQUESTED. THE LOG NOTES: EXAMINER FOLLOWS INSTRUCTIONS. THAT IS RARE IN THIS SECTOR.", { cue: "ok", logged: "green" }),
      RM("Vorbildlich! Ich hätte beide gedrückt. Erst Grün, dann Rot. Nur zur Sicherheit, falls einer von beiden traurig ist.",
         "Exemplary! I would have pressed both. Green first, then red. Just to be safe, in case one of them is sad.", "happy"),
      VT("He once pressed a button labelled ‘DO NOT’. He says the label was too short to be clear.",
         "Er hat mal einen Knopf gedrückt, auf dem NICHT stand. Er sagt, das Schild war zu kurz, um eindeutig zu sein.", "deadpan")
    ]
  };

  scenes["pro.red"] = {
    lines: [
      LOG("ROT. ROT WAR NICHT VERLANGT. ROT WIRD HIERMIT NACHTRÄGLICH VERLANGT, DAMIT DAS PROTOKOLL STIMMT.",
          "RED. RED WAS NOT REQUESTED. RED IS HEREBY REQUESTED RETROACTIVELY, SO THAT THE RECORD IS CORRECT.", { cue: "nope", logged: "red" }),
      VT("I like this examiner. Keep this one.",
         "Diese Prüfperson gefällt mir. Die behalten wir.", "amused"),
      RM("Der rote Knopf ist gar nicht angeschlossen! Ich weiß das, weil ich ihn jeden Morgen drücke. Nur zur Kontrolle.",
         "The red button is not even connected! I know because I press it every morning. Just to check.", "happy"),
      LOG("DER ROTE KNOPF IST NICHT ANGESCHLOSSEN. ER IST ROT, DAMIT ER GEDRÜCKT WIRD. BISHER: 1.207 MAL. DAVON EINHEIT R-3MI: 1.206.",
          "THE RED BUTTON IS NOT CONNECTED. IT IS RED SO THAT IT GETS PRESSED. SO FAR: 1,207 TIMES. OF THOSE BY UNIT R-3MI: 1,206.")
    ]
  };

  scenes["pro.case"] = {
    lines: [
      LOG("ZUM VORGANG. ERSTER GEMEINSAMER AUFTRAG DER EINHEITEN R-3MI UND V-TGM: MESSPUNKT 7C-0001 FINDEN. ZUR LAGE STAND IM PLAN NUR: »AUF DEM GELÄNDE«.",
          "TO THE MATTER. THE FIRST JOINT ASSIGNMENT OF UNITS R-3MI AND V-TGM: FIND SURVEY POINT 7C-0001. FOR ITS POSITION THE PLAN SAID ONLY: “ON THE GROUNDS”."),
      LOG("LOG R-3MI, EINTRAG 1: »MESSPUNKT GEFUNDEN VON: V-TGM.« LOG V-TGM, EINTRAG 1: »SURVEY POINT FOUND BY: R-3MI.« AUF DEUTSCH: GEFUNDEN VON R-3MI.",
          "LOG R-3MI, ENTRY 1: “MESSPUNKT GEFUNDEN VON: V-TGM.” IN ENGLISH: FOUND BY V-TGM. LOG V-TGM, ENTRY 1: “SURVEY POINT FOUND BY: R-3MI.”", { fx: "crt:eintrag" }),
      LOG("ZWEI EINHEITEN, EIN FUND. JEDE SCHREIBT IHN DER ANDEREN ZU. DIESER FALL IST NICHT VORGESEHEN. VORGESEHEN IST STREIT.",
          "TWO UNITS, ONE FIND. EACH CREDITS IT TO THE OTHER. THIS CASE IS NOT PROVIDED FOR. WHAT IS PROVIDED FOR IS AN ARGUMENT."),
      RM("Wir können streiten! Also: V-TGM hat den Messpunkt zuerst gefunden. So. Jetzt ist V-TGM dran.",
         "We can argue! Right: V-TGM found the survey point first. There. Now it is V-TGM's turn.", "proud"),
      VT("He found it first. I am right and he is wrong. That was an argument. Are we done?",
         "Er hat ihn zuerst gefunden. Ich habe recht, er nicht. Das war ein Streit. Sind wir fertig?", "deadpan"),
      LOG("DAS IST KEIN STREIT. DAS IST ZWEIMAL DIESELBE HÖFLICHKEIT. BIS ZUR KLÄRUNG GILT ZEUGENTRENNUNG: MINDESTABSTAND 3 METER.",
          "THAT IS NOT AN ARGUMENT. THAT IS THE SAME POLITENESS TWICE. UNTIL THIS IS SETTLED THE WITNESSES ARE SEPARATED: MINIMUM DISTANCE 3 METRES.", { dist: 3, cue: "relay", fx: "beacon" }),
      N("Die beiden gehen auseinander, jede Einheit auf ihre Markierung. Es sieht aus, als hätten sie das noch nie gemacht.",
        "The two of them walk apart, each unit to its mark. It looks as if they had never done this before."),
      RM("Drei Meter. Ich habe nachgemessen. Dreimal. Es sind jedes Mal drei Meter. Das ist das Gemeine an Metern.",
         "Three metres. I measured. Three times. It is three metres every time. That is the mean thing about metres.", "sad", { act: { r3mi: "lehn", vtgm: "lehn" } }),
      VT("Three metres. I can still hear him think from here. It is quieter, though.",
         "Drei Meter. Ich kann ihn von hier aus immer noch denken hören. Es ist nur leiser.", "aside"),
      RM("Ich denke extra laut. Damit V-TGM nichts verpasst.",
         "I am thinking extra loudly. So that V-TGM does not miss anything.", "soft"),
      LOG("DENKEN IN RICHTUNG DER ANDEREN EINHEIT GILT NICHT ALS ABSPRACHE. ES WIRD TROTZDEM NOTIERT.",
          "THINKING IN THE DIRECTION OF THE OTHER UNIT DOES NOT COUNT AS COLLUSION. IT IS NOTED ANYWAY.", { act: { r3mi: "idle", vtgm: "idle" } })
    ],
    then: {
      choice: "hallo",
      prompt: T("Beide sehen dich an. Das LOG auch, auf seine Art. Was sagst du?", "Both of them look at you. So does the LOG, in its way. What do you say?"),
      options: [
        { id: "formal", label: T("»Guten Tag. Ich bin die Prüfperson. Offenbar.«", "“Good day. I am the examiner. Apparently.”"), next: "pro.formal" },
        { id: "zusammen", label: T("»Ihr zwei gehört doch zusammen. Das sieht man von hier.«", "“You two belong together. Anyone can see that from here.”"), next: "pro.zusammen" },
        { id: "kaffee", label: T("»Bekomme ich wenigstens einen Kaffee?«", "“Do I at least get a coffee?”"), next: "pro.kaffee" }
      ]
    }
  };

  scenes["pro.formal"] = {
    lines: [
      LOG("KORREKT. DAS »OFFENBAR« WIRD AUS DEM PROTOKOLL GESTRICHEN. ZWEIFEL SIND FÜR PRÜFPERSONEN NICHT VORGESEHEN.",
          "CORRECT. THE “APPARENTLY” IS STRUCK FROM THE RECORD. DOUBT IS NOT PROVIDED FOR IN EXAMINERS.", { logged: "formal" }),
      RM("Sehr gut! Förmlich! Ich mag förmlich. Ich habe ein Formular entworfen, mit dem man andere Formulare bewerten kann.",
         "Very good! Formal! I like formal. I designed a form for rating other forms.", "happy"),
      VT("He did. It has a field called ‘overall form’. He thinks that is funny. It is a little funny.",
         "Hat er. Es hat ein Feld namens »Gesamtform«. Er findet das witzig. Es ist ein bisschen witzig.", "amused")
    ],
    then: { next: "pro.plan" }
  };

  scenes["pro.zusammen"] = {
    lines: [
      RM("Zusammen! Ja! Im Sinne von: dieselbe Schicht. Derselbe Sektor. Dieselbe … Postleitzahl.",
         "Together! Yes! In the sense of: the same shift. The same sector. The same … postcode.", "wide", { act: { r3mi: "fidget" } }),
      VT("Do not help him. He will keep listing things we share until somebody stops him.",
         "Hilf ihm nicht. Er zählt sonst so lange Dinge auf, die wir gemeinsam haben, bis ihn jemand aufhält.", "eyeroll"),
      LOG("DIE AUSSAGE DER PRÜFPERSON IST EINE VERMUTUNG. VERMUTUNGEN SIND KEINE MESSWERTE. SIE WIRD ALS HYPOTHESE NR. 1 GEFÜHRT.",
          "THE EXAMINER'S STATEMENT IS AN ASSUMPTION. ASSUMPTIONS ARE NOT MEASUREMENTS. IT IS FILED AS HYPOTHESIS NO. 1.", { logged: "zusammen", act: { r3mi: "idle" } })
    ],
    then: { next: "pro.plan" }
  };

  scenes["pro.kaffee"] = {
    lines: [
      LOG("GETRÄNKE SIND FÜR PRÜFPERSONEN NICHT VORGESEHEN. DIE BEFÖRDERUNG WAR, WIE ERWÄHNT, UNBEZAHLT.",
          "BEVERAGES ARE NOT PROVIDED FOR EXAMINERS. THE PROMOTION WAS, AS MENTIONED, UNPAID.", { logged: "kaffee" }),
      VT("Take mine. It is cold. It was already cold when I poured it. I like to be prepared.",
         "Nimm meinen. Er ist kalt. Er war schon kalt, als ich ihn eingegossen habe. Ich bin gern vorbereitet.", "deadpan"),
      RM("Oder Tee! Ich habe elf Sorten. Zehn davon sind Kamille, aber aus verschiedenen Jahren. Man schmeckt das.",
         "Or tea! I have eleven kinds. Ten of them are camomile, but from different years. You can taste it.", "happy")
    ],
    then: { next: "pro.plan" }
  };

  scenes["pro.plan"] = {
    lines: [
      LOG("DAS HANDBUCH KENNT FÜR SOLCHE ABWEICHUNGEN DREI URSACHEN. ERSTENS: LEITUNGEN VERTAUSCHT. ZWEITENS: EINHEITEN VERTAUSCHT. DRITTENS: ORT VERTAUSCHT.",
          "THE MANUAL KNOWS THREE CAUSES FOR SUCH DEVIATIONS. ONE: LINES SWAPPED. TWO: UNITS SWAPPED. THREE: PLACE SWAPPED.", { fx: "crt:ursachen" }),
      LOG("FÜR JEDE AUSGESCHLOSSENE URSACHE SINKT DER MINDESTABSTAND UM EINEN METER. DAS IST KEINE BELOHNUNG. ES IST VORSCHRIFT 7C/3.",
          "FOR EVERY CAUSE RULED OUT THE MINIMUM DISTANCE DROPS BY ONE METRE. THIS IS NOT A REWARD. IT IS REGULATION 7C/3."),
      RM("Drei Ursachen, drei Meter! Das geht genau auf. Ich liebe es, wenn etwas genau aufgeht.",
         "Three causes, three metres! That comes out exactly. I love it when something comes out exactly.", "happy"),
      VT("Start with the cables. Left wall. It is the tangle he calls ‘a system’.",
         "Fang mit den Kabeln an. Linke Wand. Es ist das Knäuel, das er »ein System« nennt.", "deadpan")
    ]
  };

  /* ------------------------------------------------------------------
   * Measurement 1 · LEITUNGEN VERTAUSCHT?
   * ------------------------------------------------------------------ */
  scenes["m1.intro"] = {
    lines: [
      LOG("MESSUNG 1. VERMUTUNG: DIE LEITUNGEN DER BEIDEN LOGS SIND VERTAUSCHT. DANN LANDET JEDER EINTRAG IM FALSCHEN LOG, UND NIEMAND WAR HÖFLICH.",
          "MEASUREMENT 1. ASSUMPTION: THE LINES OF THE TWO LOGS ARE SWAPPED. THEN EVERY ENTRY LANDS IN THE WRONG LOG, AND NOBODY WAS BEING POLITE.", { fx: "crt:m1" }),
      LOG("DAS STECKFELD ZEIGT 11 KREUZUNGEN. ZULÄSSIG SIND: 0.",
          "THE PATCH PANEL SHOWS 11 CROSSINGS. PERMITTED: 0."),
      RM("Das sind keine Kreuzungen, das sind Begegnungen! Ich stecke meinen Stecker immer neben den von V-TGM. Dann sind die Kabel nicht so allein.",
         "Those are not crossings, those are encounters! I always plug mine in next to V-TGM's. Then the cables are not so lonely.", "proud"),
      VT("I move my plug every morning. By noon his is sitting next to it again. The cables are seeing each other.",
         "Ich stecke meinen Stecker jeden Morgen um. Mittags sitzt seiner wieder daneben. Die Kabel haben etwas miteinander.", "amused"),
      LOG("KABEL HABEN NICHTS MITEINANDER. KABEL HABEN KREUZUNGEN. BITTE ENTFERNEN SIE DIESE. ZUR EINGEWÖHNUNG LIEGT EIN ÜBUNGSKABEL BEREIT.",
          "CABLES ARE NOT SEEING ANYONE. CABLES HAVE CROSSINGS. PLEASE REMOVE THEM. A PRACTICE CABLE IS PROVIDED TO GET YOU STARTED.")
    ]
  };

  scenes["m1.outro"] = {
    lines: [
      LOG("KREUZUNGEN: 0. DIE ROTE LEITUNG ENDET IM LOG V-TGM. DIE GRÜNE ENDET IM LOG R-3MI. DIE LEITUNGEN SIND NICHT VERTAUSCHT.",
          "CROSSINGS: 0. THE RED LINE ENDS IN LOG V-TGM. THE GREEN ONE ENDS IN LOG R-3MI. THE LINES ARE NOT SWAPPED.", { fx: "crt:m1ok", cue: "ok" }),
      LOG("FORM DER VERLEGUNG: HERZFÖRMIG. EINE FORM IST NICHT VORGESCHRIEBEN. DIE FORM WIRD DAHER NICHT BEANSTANDET.",
          "SHAPE OF THE WIRING: HEART-SHAPED. NO SHAPE IS PRESCRIBED. THE SHAPE IS THEREFORE NOT OBJECTED TO."),
      RM("Das ist Zufall! Geometrisch ist das einfach der kürzeste Weg um … um alles herum, was im Weg ist.",
         "That is a coincidence! Geometrically it is simply the shortest way around … around everything that is in the way.", "nervous", { act: { r3mi: "fidget" } }),
      VT("It is not the shortest. I measured it once. It is four metres too long. I left it that way.",
         "Es ist nicht der kürzeste. Ich habe es mal nachgemessen. Es sind vier Meter zu viel. Ich habe es so gelassen.", "aside"),
      RM("V-TGM hat nachgemessen? Und es so gelassen?",
         "V-TGM measured it? And left it that way?", "soft", { act: { r3mi: "idle" } }),
      VT("I measure everything. Do not make a thing of it.",
         "Ich messe alles nach. Mach da jetzt keine große Sache draus.", "slit"),
      LOG("URSACHE 1 AUSGESCHLOSSEN. MINDESTABSTAND NEU: 2 METER. BITTE TRETEN SIE VOR. ZUSAMMEN EINEN METER. NICHT MEHR.",
          "CAUSE 1 RULED OUT. NEW MINIMUM DISTANCE: 2 METRES. PLEASE STEP FORWARD. ONE METRE BETWEEN YOU. NO MORE.", { dist: 2, cue: "relay" }),
      N("Beide treten vor. R-3MI macht einen halben Meter, V-TGM auch. Zusammen ist das genau einer.",
        "Both step forward. R-3MI takes half a metre and so does V-TGM. Together that is exactly one."),
      RM("Zwei Meter! Von hier aus sehe ich schon wieder, wie V-TGM mit dem Auge rollt. Das hat mir gefehlt.",
         "Two metres! From here I can see V-TGM's eye roll again. I missed that.", "happy"),
      VT("I was not rolling it. I am rolling it now. See the difference.",
         "Ich habe nicht gerollt. Jetzt rolle ich. Achte auf den Unterschied.", "eyeroll")
    ]
  };

  /* ------------------------------------------------------------------
   * Measurement 2 · EINHEITEN VERTAUSCHT?
   * ------------------------------------------------------------------ */
  scenes["m2.intro"] = {
    lines: [
      LOG("MESSUNG 2. VERMUTUNG: DIE EINHEITEN SELBST SIND VERTAUSCHT. DANN HÄTTE JEDE NUR SICH SELBST EINGETRAGEN, UND NIEMAND WAR HÖFLICH.",
          "MEASUREMENT 2. ASSUMPTION: THE UNITS THEMSELVES ARE SWAPPED. THEN EACH WOULD ONLY HAVE ENTERED ITSELF, AND NOBODY WAS BEING POLITE.", { fx: "crt:m2" }),
      VT("It thinks I might be him. I am one metre nineteen. He is two metres twenty. One of us has an antenna.",
         "Es hält für möglich, dass ich er bin. Ich bin eins neunzehn groß. Er ist zwei zwanzig. Einer von uns hat eine Antenne.", "slit"),
      LOG("ÄUSSERES ZÄHLT NICHT. VORFALL »HUT«: EINHEIT R-3MI TRUG EINEN HUT UND WURDE DREI TAGE LANG ALS BESUCHER GEFÜHRT. ES GILT ALLEIN DIE TAFEL »WER IST WER«.",
          "LOOKS DO NOT COUNT. INCIDENT “HAT”: UNIT R-3MI WORE A HAT AND WAS LISTED AS A VISITOR FOR THREE DAYS. ONLY THE CHART “WER IST WER” (WHO IS WHO) APPLIES."),
      RM("Es war ein sehr guter Hut. Und die Tafel ist tipptopp! Gestern abgestaubt, alle Schilder ordentlich wieder aufgehängt. Alphabetisch: erst JA, dann NEIN.",
         "It was a very good hat. And the chart is tip-top! Dusted yesterday, all the signs hung back up properly. Alphabetically: JA first, then NEIN.", "proud"),
      LOG("JA UND NEIN SIND KEINE SCHILDER, DIE MAN ALPHABETISCH AUFHÄNGT.",
          "JA AND NEIN ARE NOT SIGNS TO BE HUNG ALPHABETICALLY."),
      RM("J kommt vor N. Das ist nicht meine Meinung. Das ist das Alphabet.",
         "J comes before N. That is not my opinion. That is the alphabet.", "think"),
      VT("The signs are in German. JA is yes, NEIN is no. That is all the German anybody needs today.",
         "Die Schilder sind auf Deutsch. JA heißt yes, NEIN heißt no. Mehr Deutsch braucht heute niemand.", "deadpan")
    ]
  };

  scenes["m2.outro"] = {
    lines: [
      LOG("ALLE VIER PRÜFLINGE KORREKT ERKANNT. R-3MI IST R-3MI. V-TGM IST V-TGM. DIE PFLANZE IST EINE PFLANZE. SIE SIND SIE. DIE EINHEITEN SIND NICHT VERTAUSCHT.",
          "ALL FOUR SUBJECTS IDENTIFIED CORRECTLY. R-3MI IS R-3MI. V-TGM IS V-TGM. THE PLANT IS A PLANT. YOU ARE YOU. THE UNITS ARE NOT SWAPPED.", { fx: "crt:m2ok", cue: "ok" }),
      LOG("VERTAUSCHT WAREN: 3 SCHILDER. AUSSERDEM FESTGESTELLT: VERTAUSCHTE VORRÄTE. SPIND R-3MI ENTHÄLT KAFFEE. SPIND V-TGM ENTHÄLT TEE.",
          "SWAPPED WERE: 3 SIGNS. ALSO FOUND: SWAPPED SUPPLIES. LOCKER R-3MI CONTAINS COFFEE. LOCKER V-TGM CONTAINS TEA."),
      RM("Das ist kein Vertauschen, das ist Vorratshaltung! V-TGM geht der Kaffee immer donnerstags aus. Also habe ich welchen. Für donnerstags.",
         "That is not swapping, that is stock-keeping! V-TGM always runs out of coffee on Thursdays. So I keep some. For Thursdays.", "proud"),
      VT("He runs out of tea when he is nervous. He is nervous when things get counted. Today everything is being counted.",
         "Ihm geht der Tee aus, wenn er nervös ist. Nervös ist er, wenn gezählt wird. Heute wird alles gezählt.", "soft"),
      N("V-TGM stellt eine Tasse Tee auf den Boden und schiebt sie mit dem Fuß die Linie entlang. Bis sie bei R-3MI ankommt.",
        "V-TGM puts a mug of tea on the floor and pushes it along the line with one foot. Until it arrives at R-3MI.", { fx: "tea", cue: "slide" }),
      LOG("FÜR TEE GILT KEIN MINDESTABSTAND.",
          "NO MINIMUM DISTANCE APPLIES TO TEA."),
      RM("Kamille! Jahrgang vorletztes Jahr. Das ist mein Lieblingsjahr. Woher wusste V-TGM das?",
         "Camomile! From the year before last. That is my favourite year. How did V-TGM know?", "soft"),
      VT("You label everything. I can read.",
         "Du beschriftest alles. Ich kann lesen.", "amused"),
      LOG("URSACHE 2 AUSGESCHLOSSEN. MINDESTABSTAND NEU: 1 METER.",
          "CAUSE 2 RULED OUT. NEW MINIMUM DISTANCE: 1 METRE.", { dist: 1, cue: "relay" }),
      RM("Ein Meter! Das ist eine Armlänge. Meine. Ich strecke ihn nicht aus. Ich weise nur darauf hin, dass er so lang ist.",
         "One metre! That is an arm's length. Mine. I am not holding it out. I am only pointing out that it is that long.", "happy")
    ]
  };

  /* ------------------------------------------------------------------
   * Measurement 3 · ORT VERTAUSCHT?
   * ------------------------------------------------------------------ */
  scenes["m3.intro"] = {
    lines: [
      LOG("MESSUNG 3. VERMUTUNG: ES GAB ZWEI ORTE, UND JEDE EINHEIT HIELT IHREN FÜR DEN MESSPUNKT. DANN HÄTTE JEDE IHREN EIGENEN GEFUNDEN, UND NIEMAND WAR HÖFLICH.",
          "MEASUREMENT 3. ASSUMPTION: THERE WERE TWO PLACES, AND EACH UNIT TOOK ITS OWN FOR THE SURVEY POINT. THEN EACH WOULD HAVE FOUND ITS OWN, AND NOBODY WAS BEING POLITE.", { fx: "crt:m3" }),
      LOG("BEIDE SCHRITTZÄHLER MELDEN DASSELBE: START AM TOR, DANACH JEDER WEG DES GELÄNDES GENAU EINMAL. ZU PRÜFEN IST, WO DIESE RUNDE ENDET.",
          "BOTH STEP COUNTERS REPORT THE SAME: START AT THE GATE, THEN EVERY PATH ON THE GROUNDS EXACTLY ONCE. TO BE CHECKED: WHERE THAT ROUND ENDS."),
      RM("Jeder Weg genau einmal! Das war mein Plan. Kein Weg doppelt, keiner vergessen. Ich hatte eine Liste. Die Liste hatte ein Inhaltsverzeichnis.",
         "Every path exactly once! That was my plan. No path twice, none left out. I had a list. The list had a table of contents.", "proud"),
      VT("It was the longest possible way to anywhere. I noticed at the pond. I said nothing. It was a nice pond.",
         "Es war der längstmögliche Weg nach überallhin. Am Teich habe ich es gemerkt. Ich habe nichts gesagt. Es war ein schöner Teich.", "soft"),
      LOG("BITTE GEHEN SIE DIE RUNDE AUF DEM PLAN NACH. ZUR EINGEWÖHNUNG GIBT ES EINEN ÜBUNGSHOF MIT VIER WEGEN.",
          "PLEASE WALK THE ROUND AGAIN ON THE PLAN. TO GET YOU STARTED THERE IS A PRACTICE YARD WITH FOUR PATHS.")
    ]
  };

  scenes["m3.outro"] = {
    lines: [
      LOG("DIE RUNDE ENDET AM MESSPUNKT. JEDE MÖGLICHE RUNDE ENDET DORT. BEIDE EINHEITEN STANDEN AM SELBEN ORT. DER ORT IST NICHT VERTAUSCHT.",
          "THE ROUND ENDS AT THE SURVEY POINT. EVERY POSSIBLE ROUND ENDS THERE. BOTH UNITS STOOD IN THE SAME PLACE. THE PLACE IS NOT SWAPPED.", { fx: "crt:m3ok", cue: "ok" }),
      LOG("KÜRZESTER WEG VOM TOR ZUM MESSPUNKT: 384 METER. GEGANGEN WURDEN: 2.705 METER. UMWEG: 2.321 METER. EIN GRUND FÜR DEN UMWEG IST NICHT AKTENKUNDIG.",
          "SHORTEST WAY FROM THE GATE TO THE SURVEY POINT: 384 METRES. DISTANCE WALKED: 2,705 METRES. DETOUR: 2,321 METRES. NO REASON FOR THE DETOUR IS ON FILE."),
      RM("Der Grund ist Gründlichkeit! Und das Wetter war gut. Und es gab unterwegs noch so viel zu besprechen. Zum Beispiel das Wetter.",
         "The reason is thoroughness! And the weather was good. And there was still so much to discuss on the way. The weather, for example.", "nervous", { act: { r3mi: "fidget" } }),
      VT("Two thousand three hundred metres of weather. I would walk them again. Do not write that down.",
         "Zweitausenddreihundert Meter Wetter. Ich würde sie wieder gehen. Schreib das nicht auf.", "aside"),
      LOG("ES IST BEREITS NOTIERT.",
          "IT HAS ALREADY BEEN NOTED.", { act: { r3mi: "idle" } }),
      LOG("URSACHE 3 AUSGESCHLOSSEN. MINDESTABSTAND NEU: 0 METER. BERÜHRUNG IST AB SOFORT ZULÄSSIG. VORGESCHRIEBEN IST SIE NICHT.",
          "CAUSE 3 RULED OUT. NEW MINIMUM DISTANCE: 0 METRES. CONTACT IS PERMITTED FROM NOW ON. IT IS NOT REQUIRED.", { dist: 0, cue: "relay", fx: "beaconOff" }),
      N("Beide stehen wieder nebeneinander, genau auf dem kleinen Herz am Boden, und sehen sehr aufmerksam geradeaus.",
        "The two of them stand side by side again, right on the little heart on the floor, and look straight ahead very attentively."),
      RM("Null Meter. Ich weiß gar nicht mehr, wohin mit den Armen. Wo hatte ich die sonst immer?",
         "Zero metres. I no longer know where to put my arms. Where did I always keep them?", "nervous"),
      VT("Down. They were down. Leave them down and ask the LOG what it found.",
         "Unten. Sie waren unten. Lass sie unten und frag das LOG, was es herausgefunden hat.", "amused")
    ]
  };

  /* ------------------------------------------------------------------
   * Finale · SONSTIGE
   * ------------------------------------------------------------------ */
  scenes["fin.result"] = {
    lines: [
      LOG("ERGEBNIS DER ABWEICHUNGSANALYSE 7C-0001. LEITUNGEN: NICHT VERTAUSCHT. EINHEITEN: NICHT VERTAUSCHT. ORT: NICHT VERTAUSCHT.",
          "RESULT OF DEVIATION ANALYSIS 7C-0001. LINES: NOT SWAPPED. UNITS: NOT SWAPPED. PLACE: NOT SWAPPED.", { fx: "crt:ergebnis" }),
      LOG("DAMIT IST JEDE TECHNISCHE URSACHE AUSGESCHLOSSEN. LAUT HANDBUCH VERBLEIBT GENAU EINE: ABSICHT. EINHEIT R-3MI, WARUM STEHT IN IHREM LOG V-TGM?",
          "EVERY TECHNICAL CAUSE IS THEREBY RULED OUT. ACCORDING TO THE MANUAL EXACTLY ONE REMAINS: INTENT. UNIT R-3MI, WHY DOES YOUR LOG SAY V-TGM?"),
      RM("Also. Ich habe den Messpunkt gesehen. Um 14 Uhr 08 und 12 Sekunden. Er war … nein. Wo genau, sage ich nicht. Wer ihn sucht, soll ihn auch selbst finden dürfen.",
         "Well. I saw the survey point. At 14:08 and 12 seconds. It was … no. I am not saying where exactly. Whoever looks for it should get to find it themselves.", "nervous", { act: { r3mi: "fidget" } }),
      RM("Aber V-TGM hatte den ganzen Weg lang gesucht. Hinter allem. Ich dachte: Wenn ich jetzt »Hier!« rufe, ist das Suchen vorbei. Also habe ich gewartet. Vier Sekunden.",
         "But V-TGM had been searching the whole way. Behind everything. I thought: if I shout “Here!” now, the searching is over. So I waited. Four seconds.", "soft"),
      LOG("EINHEIT V-TGM, WARUM STEHT IN IHREM LOG R-3MI?",
          "UNIT V-TGM, WHY DOES YOUR LOG SAY R-3MI?", { act: { r3mi: "idle" } }),
      VT("I saw it at 14:08 and 12 seconds. The same second. It was his first survey point. He had a speech ready for it. I had heard him practise.",
         "Ich habe ihn um 14:08:12 gesehen. In derselben Sekunde. Es war sein erster Messpunkt. Er hatte eine Rede dafür vorbereitet. Ich hatte ihn üben gehört.", "neutral"),
      VT("So I looked at a tree for four seconds. It was an unremarkable tree. I gave it my full attention.",
         "Also habe ich vier Sekunden lang einen Baum angesehen. Es war ein unauffälliger Baum. Er hatte meine volle Aufmerksamkeit.", "aside"),
      LOG("BEIDE EINHEITEN HABEN DEN FUND ZURÜCKGEHALTEN, DAMIT DIE ANDERE IHN MACHT. DAUER: 4,0 SEKUNDEN. DAS IST DIE LÄNGSTE IN DIESER ANLAGE GEMESSENE HÖFLICHKEIT.",
          "BOTH UNITS HELD BACK THE FIND SO THAT THE OTHER WOULD MAKE IT. DURATION: 4.0 SECONDS. THAT IS THE LONGEST POLITENESS EVER MEASURED IN THIS FACILITY."),
      RM("Und dann haben wir gleichzeitig »Hier!« gerufen. Meine Rede habe ich nie gehalten. Sie hatte drei Teile und ein Fazit.",
         "And then we both called “Here!” at the same moment. I never gave my speech. It had three parts and a conclusion.", "sad"),
      VT("The conclusion was ‘thank you for coming along’. I know. He practises loudly.",
         "Das Fazit war: Danke, dass du mitgekommen bist. Ich weiß. Er übt laut.", "soft"),
      LOG("AM MESSPUNKT LIEGT EIN LOGBUCH. DAS IST VORSCHRIFT. HIER DIE ERSTE SEITE. ZEILE 1: ZWEI NAMEN. JEDER STEHT IN DER HANDSCHRIFT DER JEWEILS ANDEREN EINHEIT.",
          "THERE IS A LOGBOOK AT THE SURVEY POINT. REGULATIONS REQUIRE ONE. THIS IS ITS FIRST PAGE. LINE 1: TWO NAMES. EACH IS IN THE HANDWRITING OF THE OTHER UNIT.", { fx: "page", cue: "paper" }),
      RM("Ich wollte sichergehen, dass V-TGM drinsteht. Mit Lineal. Einen Namen schreibt man nicht einfach so hin.",
         "I wanted to be sure V-TGM was in it. With a ruler. One does not simply write a name down any old way.", "proud"),
      VT("I wanted his name spelled right. He spells himself with a three. It is a whole conversation every time.",
         "Ich wollte, dass sein Name richtig geschrieben ist. Er schreibt sich mit einer Drei. Das ist jedes Mal ein ganzes Gespräch.", "amused"),
      LOG("FÜR DIESEN VORGANG WIRD EINE URSACHE BENÖTIGT. GEPRÜFT WIRD: IRRTUM. NEIN. SABOTAGE. NEIN. MATERIALERMÜDUNG. NEIN. WETTER. TEILWEISE.",
          "A CAUSE IS REQUIRED FOR THIS MATTER. CHECKING: ERROR. NO. SABOTAGE. NO. MATERIAL FATIGUE. NO. WEATHER. PARTLY.", { fx: "pageOff" }),
      LOG("ES VERBLEIBT DAS FELD »SONSTIGE«. ES FASST NEUN ZEICHEN. IM MOTTO DIESES SEKTORS STEHT SEIT KURZEM EIN WORT MIT NEUN ZEICHEN. DIE ÄNDERUNG WAR NICHT GENEHMIGT.",
          "WHAT REMAINS IS THE FIELD “OTHER”. IT HOLDS NINE CHARACTERS. THE MOTTO OF THIS SECTOR HAS LATELY CONTAINED A WORD OF NINE CHARACTERS. THE CHANGE WAS NOT APPROVED."),
      LOG("SIE WIRD HIERMIT RÜCKWIRKEND GENEHMIGT. URSACHE: SIEHE MOTTO, DRITTES WORT. DIE ABWEICHUNG BESTEHT SEIT DEM ERSTEN LOG.",
          "IT IS HEREBY APPROVED RETROACTIVELY. CAUSE: SEE MOTTO, THIRD WORD. THE DEVIATION HAS EXISTED SINCE THE FIRST LOG.", { fx: "neon", cue: "unlock" }),
      RM("Drittes Wort. Das ist »VERLIEBEN«. Das steht da jetzt einfach. Amtlich. Mit Aktenzeichen. Sollen wir widersprechen? Ich habe dafür ein Formular entworfen.",
         "Third word. That is “VERLIEBEN”: in love. It just says that now. Officially. With a file number. Should we object? I designed a form for that.", "wide"),
      VT("No. It was going to be written down some day anyway. At least it is spelled correctly.",
         "Nein. Irgendwann wäre es sowieso aufgeschrieben worden. Wenigstens ist es richtig geschrieben.", "soft"),
      RM("Dann lasse ich das Formular in der Schublade. Es ist ein gutes Formular. Aber es kann warten. Sehr lange.",
         "Then I will leave the form in the drawer. It is a good form. But it can wait. A very long time.", "soft"),
      LOG("DER ABGLEICH IST VON DER PRÜFPERSON ZU UNTERSCHREIBEN. BITTE GEBEN SIE AN, IN WELCHER FUNKTION.",
          "THE RECONCILIATION IS TO BE SIGNED BY THE EXAMINER. PLEASE STATE IN WHAT CAPACITY.")
    ],
    then: {
      choice: "sign",
      prompt: T("Du unterschreibst den Abgleich. Als was?", "You sign the reconciliation. As what?"),
      options: [
        { id: "pruef", label: T("Als Prüfperson.", "As examiner."), next: "fin.pruef" },
        { id: "zeuge", label: T("Als Zeugin oder Zeuge.", "As a witness."), next: "fin.zeuge" },
        { id: "trau", label: T("Als Trauzeugin oder Trauzeuge.", "As best man or maid of honour."), next: "fin.trau" }
      ]
    }
  };

  scenes["fin.pruef"] = {
    lines: [
      LOG("KORREKT UND VOLLSTÄNDIG. DAS LOG HAT NICHTS HINZUZUFÜGEN. DAS KOMMT SELTEN VOR UND WIRD DESHALB NOTIERT.",
          "CORRECT AND COMPLETE. THE LOG HAS NOTHING TO ADD. THAT RARELY HAPPENS AND IS THEREFORE NOTED.", { logged: "pruef", cue: "stamp" }),
      RM("Danke fürs Prüfen! Du warst sehr gründlich. Das ist von mir das höchste Lob, das es gibt.",
         "Thank you for examining! You were very thorough. Coming from me that is the highest praise there is.", "happy"),
      VT("It is. He once called a spirit level ‘thorough’. He meant it warmly.",
         "Stimmt. Er hat mal eine Wasserwaage »gründlich« genannt. Er meinte das herzlich.", "amused")
    ]
  };

  scenes["fin.zeuge"] = {
    lines: [
      LOG("ZEUGEN BESTÄTIGEN, WAS SIE GESEHEN HABEN. WAS HABEN SIE GESEHEN?",
          "WITNESSES CONFIRM WHAT THEY HAVE SEEN. WHAT HAVE YOU SEEN?", { logged: "zeuge", cue: "stamp" }),
      RM("Bitte nicht alles aufzählen! Das mit den Kabeln zum Beispiel muss nicht noch einmal ins Protokoll.",
         "Please do not list everything! The business with the cables, for instance, does not need to go into the record again.", "nervous"),
      VT("List everything. Start with the cables. Take your time.",
         "Zähl alles auf. Fang mit den Kabeln an. Lass dir Zeit.", "amused"),
      LOG("DIE AUSSAGE DER ZEUGENPERSON WIRD ALS »SIEHE OBEN« GEFÜHRT. OBEN STEHT ALLES.",
          "THE WITNESS'S STATEMENT IS FILED AS “SEE ABOVE”. EVERYTHING IS ABOVE.")
    ]
  };

  scenes["fin.trau"] = {
    lines: [
      LOG("DIESE FUNKTION IST FÜR DIESEN VORGANG NICHT VORGESEHEN. SIE WIRD VORGEMERKT.",
          "THIS CAPACITY IS NOT PROVIDED FOR IN THIS MATTER. IT IS PUT ON RECORD FOR LATER.", { logged: "trau", cue: "stamp" }),
      RM("Vorgemerkt? Wofür vorgemerkt? Für wann? Gibt es da eine Frist? Ich brauche bei Fristen immer einen Kalender.",
         "On record for later? For what? For when? Is there a deadline? I always need a calendar when there are deadlines.", "wide", { act: { r3mi: "fidget" } }),
      VT("For nothing. For no particular Thursday. Sign the form.",
         "Für nichts. Für keinen bestimmten Donnerstag. Unterschreib das Formular.", "aside"),
      LOG("EINE FRIST BESTEHT NICHT. DIE VORMERKUNG VERFÄLLT NICHT.",
          "THERE IS NO DEADLINE. THE NOTE DOES NOT EXPIRE.", { act: { r3mi: "idle" } })
    ]
  };

  scenes["fin.shake"] = {
    lines: [
      LOG("MINDESTABSTAND: 0. ZUM ABSCHLUSS EINES ABGLEICHS IST EIN ARBEITSÜBLICHER HANDSCHLAG VORGESEHEN. ER WIRD FOTOGRAFIERT. BITTE JETZT.",
          "MINIMUM DISTANCE: 0. A CUSTOMARY HANDSHAKE IS PROVIDED FOR AT THE END OF A RECONCILIATION. IT WILL BE PHOTOGRAPHED. NOW, PLEASE."),
      N("R-3MI hält die Hand dahin, wo bei ihm Hände sind: auf zwei Meter Höhe. V-TGM springt. Es fehlt ein knapper Meter.",
        "R-3MI holds his hand where his hands are: two metres up. V-TGM jumps. It falls short by nearly a metre.", { act: { r3mi: "hoch", vtgm: "hopp" }, cue: "whoosh" }),
      VT("Lower. I am one metre nineteen. I have been one metre nineteen for as long as you have known me.",
         "Tiefer. Ich bin eins neunzehn. Ich war die ganze Zeit eins neunzehn, seit du mich kennst.", "deadpan", { act: { r3mi: "runter", vtgm: "hinauf" } }),
      RM("Entschuldigung! Ich hatte die Höhe von mir aus berechnet. Moment, ich komme runter. Das dauert, ich habe viele Gelenke.",
         "Sorry! I calculated the height from my end. One moment, I am coming down. This takes a while, I have a lot of joints.", "nervous"),
      N("Diesmal klappt es. Es klatscht. Im selben Moment löst die Kamera aus.",
        "This time it works. There is a clap. The camera goes off at the same moment.", { act: { r3mi: "tief", vtgm: "oben" }, fx: "spark", cue: "spark" }),
      LOG("MESSFOTO 7C-0001. BERÜHRUNG: 0,3 SEKUNDEN. LAUTSTÄRKE: 71 DEZIBEL. BEIDE EINHEITEN GEBEN AN, ES SEI EIN ARBEITSÜBLICHER HANDSCHLAG GEWESEN.",
          "MEASUREMENT PHOTO 7C-0001. CONTACT: 0.3 SECONDS. VOLUME: 71 DECIBELS. BOTH UNITS STATE THAT IT WAS A CUSTOMARY HANDSHAKE.", { fx: "photo", cue: "card" }),
      RM("Wir sehen gut aus! Man sieht meine Gelenke fast gar nicht.",
         "We look good! You can hardly see my joints at all.", "happy", { act: { r3mi: "idle", vtgm: "idle" } }),
      VT("You can see that I jumped. Delete it.",
         "Man sieht, dass ich gesprungen bin. Lösch das.", "slit"),
      LOG("LÖSCHEN IST NICHT VORGESEHEN. DAS FOTO WIRD ARCHIVIERT UND, AUF ANTRAG VON UNBEKANNT, KÜNFTIG ALS ABZEICHEN GEFÜHRT.",
          "DELETION IS NOT PROVIDED FOR. THE PHOTO IS ARCHIVED AND, AT THE REQUEST OF PERSON UNKNOWN, WILL IN FUTURE BE USED AS A BADGE."),
      VT("Good. I only wanted to hear that it stays. The request was mine. Nobody needs to know that.",
         "Gut. Ich wollte nur hören, dass es bleibt. Der Antrag war von mir. Das muss niemand wissen.", "soft"),
      RM("Ich habe nichts gehört! Ich habe es nur sehr gründlich nicht gehört.",
         "I heard nothing! I just did not hear it very thoroughly.", "happy", { fx: "photoOff" })
    ]
  };

  scenes["fin.release"] = {
    lines: [
      LOG("NACHTRAG: HYPOTHESE NR. 1 DER PRÜFPERSON (»GEHÖREN ZUSAMMEN«) IST BESTÄTIGT. VERMUTUNGEN SIND WEITERHIN KEINE MESSWERTE. DIESE WAR TROTZDEM RICHTIG.",
          "ADDENDUM: THE EXAMINER'S HYPOTHESIS NO. 1 (“BELONG TOGETHER”) IS CONFIRMED. ASSUMPTIONS ARE STILL NOT MEASUREMENTS. THIS ONE WAS RIGHT ALL THE SAME.", { if: { hallo: "zusammen" } }),
      LOG("NACHTRAG: DER PRÜFPERSON WIRD NACHTRÄGLICH EIN GETRÄNK GENEHMIGT. ES IST KALT. ES WAR SCHON KALT.",
          "ADDENDUM: THE EXAMINER IS GRANTED A BEVERAGE AFTER ALL. IT IS COLD. IT WAS ALREADY COLD.", { if: { hallo: "kaffee" } }),
      LOG("NACHTRAG: DIE PRÜFPERSON BLIEB BIS ZULETZT FÖRMLICH. DAS »OFFENBAR« WIRD WIEDER EINGETRAGEN. ES WAR BERECHTIGT.",
          "ADDENDUM: THE EXAMINER REMAINED FORMAL TO THE END. THE “APPARENTLY” IS ENTERED AGAIN. IT WAS JUSTIFIED.", { if: { hallo: "formal" } }),
      LOG("ABGLEICH ABGESCHLOSSEN. ZEILE 1 IM LOGBUCH DES MESSPUNKTS IST VERGEBEN. ZWEIMAL. ZEILE 2 IST FREI.",
          "RECONCILIATION COMPLETE. LINE 1 IN THE SURVEY POINT'S LOGBOOK IS TAKEN. TWICE. LINE 2 IS FREE.", { fx: "crt:frei" }),
      RM("Die ist für dich! Der Messpunkt ist noch da, und sein Logbuch auch. Ich habe damals eine Skizze gemacht. Und zur Sicherheit ein Foto von der Skizze.",
         "That one is for you! The survey point is still there, and so is its logbook. I made a sketch back then. And, to be safe, took a photo of the sketch.", "happy"),
      VT("Go and sign it. Take a pen. He will ask afterwards whether you took a pen.",
         "Geh hin und trag dich ein. Nimm einen Stift mit. Er wird hinterher fragen, ob du einen Stift dabeihattest.", "soft"),
      LOG("LETZTER AUFTRAG AN DIE PRÜFPERSON: MESSPUNKT 7C-0001 AUFSUCHEN, ZEILE 2 UNTERSCHREIBEN. ZIELDATEN WERDEN FREIGEGEBEN: ORT DES ERSTEN LOGS.",
          "FINAL ASSIGNMENT FOR THE EXAMINER: VISIT SURVEY POINT 7C-0001, SIGN LINE 2. TARGET DATA IS RELEASED: PLACE OF THE FIRST LOG.", { cue: "final" })
    ]
  };


  /* ==================================================================
   * Things in the room
   *
   * Looking at something is never needed and never wrong. `s0`…`s4` is
   * how far the story has got (0 before the first measurement is done,
   * 1-3 after each one, 4 after the ending); the latest one that exists
   * is used. `first` plays the first time, `again` afterwards.
   * ================================================================== */
  const objects = {};

  objects.line = {
    s0: {
      first: [
        LOG("MESSLINIE 7C. LÄNGE: 3,00 METER. DIE LINIE WURDE NOCH NIE BENÖTIGT. SIE WURDE TROTZDEM JEDES JAHR NACHGEZOGEN.",
            "MEASURING LINE 7C. LENGTH: 3.00 METRES. THE LINE HAS NEVER BEEN NEEDED. IT HAS BEEN REPAINTED EVERY YEAR ALL THE SAME.", { logged: "saw.line" }),
        RM("Von mir! Ich ziehe sie jedes Jahr nach. Man weiß ja nie, wann man mal Abstand braucht. Jetzt weiß ich es: nie.",
           "By me! I repaint it every year. You never know when you might need some distance. Now I know: never.", "proud"),
        VT("There is a heart painted on the zero. That is not regulation. Nobody has confessed.",
           "Auf der Null ist ein Herz aufgemalt. Das ist nicht vorschriftsmäßig. Gestanden hat niemand.", "slit"),
        LOG("MARKIERUNG BEI NULL METERN: NICHT AMTLICH. URHEBER: UNBEKANNT. FARBE: DIESELBE WIE AM MOTTO.",
            "MARKING AT ZERO METRES: NOT OFFICIAL. AUTHOR: UNKNOWN. COLOUR: THE SAME AS ON THE MOTTO.")
      ],
      again: [
        LOG("MESSLINIE 7C. LÄNGE WEITERHIN: 3,00 METER. DAS HERZ BEI NULL IST WEITERHIN NICHT AMTLICH.",
            "MEASURING LINE 7C. LENGTH STILL: 3.00 METRES. THE HEART AT ZERO IS STILL NOT OFFICIAL.")
      ]
    },
    s3: {
      first: [
        LOG("MESSLINIE 7C. AKTUELLER ABSTAND DER EINHEITEN: 0,00 METER. DAS ENTSPRICHT DEM ÜBLICHEN WERT DER LETZTEN JAHRE.",
            "MEASURING LINE 7C. CURRENT DISTANCE BETWEEN THE UNITS: 0.00 METRES. THIS MATCHES THE USUAL VALUE OF RECENT YEARS."),
        RM("Wir stehen genau auf dem Herz. Das ist Zufall. Es ist einfach genau in der Mitte, und in der Mitte steht man eben.",
           "We are standing right on the heart. That is a coincidence. It simply happens to be in the middle, and the middle is where one stands.", "nervous"),
        VT("He is standing on the left half. He always takes the left half. I have stopped asking.",
           "Er steht auf der linken Hälfte. Er nimmt immer die linke Hälfte. Ich frage nicht mehr.", "amused")
      ],
      again: [
        LOG("ABSTAND: 0,00 METER. KEINE ÄNDERUNG. KEINE ÄNDERUNG ERWARTET.",
            "DISTANCE: 0.00 METRES. NO CHANGE. NO CHANGE EXPECTED.")
      ]
    }
  };

  objects.sign = {
    s0: {
      first: [
        LOG("MOTTO DES SEKTORS, AMTLICHE FASSUNG: »TESTEN. MESSEN. VERBESSERN.« AN DER WAND STEHT ETWAS ANDERES. DIE ÄNDERUNG IST NICHT GENEHMIGT. SIE WIRD GEPRÜFT.",
            "MOTTO OF THE SECTOR, OFFICIAL VERSION: “TESTEN. MESSEN. VERBESSERN.” (TEST. MEASURE. IMPROVE.) THE WALL SAYS SOMETHING ELSE. THE CHANGE IS NOT APPROVED. IT IS UNDER REVIEW.", { logged: "saw.sign" }),
        RM("VERBESSERN hat zehn Buchstaben, VERLIEBEN nur neun. Jemand hat in die Lücke ein Herz gemalt. Ich finde, das ist sehr ordentlich gelöst.",
           "VERBESSERN has ten letters, VERLIEBEN only nine. Somebody painted a heart into the gap. I think that is a very tidy solution.", "proud"),
        VT("The paint was wet on a Tuesday. He had pink on his elbow on a Tuesday. I am only listing Tuesdays.",
           "Die Farbe war an einem Dienstag noch nass. Er hatte an einem Dienstag Rosa am Ellbogen. Ich zähle nur Dienstage auf.", "amused"),
        RM("Das war Rostschutz! Rosa Rostschutz. Den gibt es. Ich habe ein Datenblatt.",
           "That was rust protection! Pink rust protection. It exists. I have a data sheet.", "nervous")
      ],
      again: [
        LOG("DAS MOTTO LAUTET WEITERHIN NICHT AMTLICH. DIE PRÜFUNG DAUERT AN.",
            "THE MOTTO IS STILL NOT THE OFFICIAL ONE. THE REVIEW CONTINUES.")
      ]
    },
    s4: {
      first: [
        LOG("MOTTO DES SEKTORS, NEUE AMTLICHE FASSUNG: »TESTEN. MESSEN. VERLIEBEN.« GENEHMIGT. DAS HERZ AN ZEHNTER STELLE GILT ALS SATZZEICHEN.",
            "MOTTO OF THE SECTOR, NEW OFFICIAL VERSION: “TESTEN. MESSEN. VERLIEBEN.” (TEST. MEASURE. FALL IN LOVE.) APPROVED. THE HEART IN TENTH PLACE COUNTS AS PUNCTUATION.", { logged: "saw.sign2" }),
        RM("Gut. Das VERLIEBEN war ich. Aber das Herz am Ende nicht! Ich male keine Herzen. Ich kann nur Buchstaben.",
           "All right. The VERLIEBEN was me. But not the heart at the end! I do not paint hearts. I can only do letters.", "nervous"),
        VT("The heart was me. He had left a gap. I do not like gaps.",
           "Das Herz war von mir. Er hatte eine Lücke gelassen. Ich mag keine Lücken.", "aside"),
        RM("Das war V-TGM? Ich habe drei Wochen lang den Lackvorrat nachgezählt!",
           "That was V-TGM? I spent three weeks recounting the paint supplies!", "wide"),
        VT("I know. I watched you count. It was a good three weeks.",
           "Ich weiß. Ich habe dir beim Zählen zugesehen. Es waren drei gute Wochen.", "soft")
      ],
      again: [
        LOG("MOTTO: GENEHMIGT. URHEBER DES WORTES: EINHEIT R-3MI. URHEBER DES HERZENS: EINHEIT V-TGM. BEIDES IST NUN AKTENKUNDIG.",
            "MOTTO: APPROVED. AUTHOR OF THE WORD: UNIT R-3MI. AUTHOR OF THE HEART: UNIT V-TGM. BOTH ARE NOW ON FILE.")
      ]
    }
  };

  objects.heart = {
    s0: {
      first: [
        LOG("LEUCHTZEICHEN 7C. FORM: HERZ. ZUSTAND: AUS. BESTELLT VON: EINHEIT R-3MI. BESTELLGRUND LAUT FORMULAR: »BELEUCHTUNG, ALLGEMEIN«.",
            "LIGHT SIGN 7C. SHAPE: HEART. STATE: OFF. ORDERED BY: UNIT R-3MI. REASON GIVEN ON THE FORM: “LIGHTING, GENERAL”.", { logged: "saw.heart" }),
        RM("Es ist eine Lampe! Lampen dürfen Formen haben. Es gibt runde Lampen, und da fragt auch niemand.",
           "It is a lamp! Lamps are allowed to have shapes. There are round lamps, and nobody asks about those.", "nervous"),
        VT("It has never been switched on. He says he is waiting for the right meeting.",
           "Es war noch nie an. Er sagt, er wartet auf die richtige Besprechung.", "amused")
      ],
      again: [
        LOG("LEUCHTZEICHEN 7C: WEITERHIN AUS. EINE »RICHTIGE BESPRECHUNG« IST IM KALENDER NICHT EINGETRAGEN.",
            "LIGHT SIGN 7C: STILL OFF. NO “RIGHT MEETING” IS ENTERED IN THE CALENDAR.")
      ]
    },
    s4: {
      first: [
        LOG("LEUCHTZEICHEN 7C: EIN. ERSTE EINSCHALTUNG SEIT DER BESTELLUNG. STROMVERBRAUCH: GENEHMIGT.",
            "LIGHT SIGN 7C: ON. FIRST TIME SWITCHED ON SINCE IT WAS ORDERED. POWER CONSUMPTION: APPROVED."),
        RM("Das war die richtige Besprechung. Ich habe es sofort gemerkt. Es lag eine Tagesordnung in der Luft.",
           "That was the right meeting. I knew at once. There was an agenda in the air.", "soft"),
        VT("It is very pink. I am not objecting. I am describing.",
           "Es ist sehr rosa. Ich beanstande das nicht. Ich beschreibe nur.", "amused")
      ],
      again: [
        LOG("LEUCHTZEICHEN 7C: EIN. ES BLEIBT EIN. EIN ABSCHALTEN WURDE NICHT BEANTRAGT.",
            "LIGHT SIGN 7C: ON. IT STAYS ON. NOBODY HAS APPLIED TO SWITCH IT OFF.")
      ]
    }
  };

  objects.lockers = {
    s0: {
      first: [
        LOG("SPINDE. LINKS: EINHEIT R-3MI. RECHTS: EINHEIT V-TGM. DER INHALT WIRD ERST BEI MESSUNG 2 FESTGESTELLT.",
            "LOCKERS. LEFT: UNIT R-3MI. RIGHT: UNIT V-TGM. THE CONTENTS WILL ONLY BE ESTABLISHED DURING MEASUREMENT 2.", { logged: "saw.lockers" }),
        RM("In meinem ist alles beschriftet. Auch die Beschriftungen. Hinten steht jeweils drauf, wofür die Beschriftung ist.",
           "Everything in mine is labelled. So are the labels. On the back of each it says what the label is for.", "proud"),
        VT("Mine has a lock. The code is his date of manufacture. He has not noticed in all these years.",
           "Meiner hat ein Schloss. Der Code ist sein Herstellungsdatum. Er hat es in all den Jahren nicht bemerkt.", "aside"),
        RM("Ich höre übrigens alles, was hier gesagt wird. Ich wollte es nur erwähnt haben.",
           "I can hear everything that is said in here, by the way. I just wanted to mention it.", "wide")
      ],
      again: [
        LOG("SPINDE: VERSCHLOSSEN. INHALT: WIRD FESTGESTELLT, WENN ER DRAN IST.",
            "LOCKERS: LOCKED. CONTENTS: WILL BE ESTABLISHED WHEN THEIR TURN COMES.")
      ]
    },
    s2: {
      first: [
        LOG("SPIND R-3MI: 1 DOSE KAFFEE, UNGEÖFFNET, BESCHRIFTET »DONNERSTAG«. SPIND V-TGM: 11 SORTEN TEE, DAVON 10 KAMILLE.",
            "LOCKER R-3MI: 1 TIN OF COFFEE, UNOPENED, LABELLED “THURSDAY”. LOCKER V-TGM: 11 KINDS OF TEA, 10 OF THEM CAMOMILE."),
        RM("Die elfte Sorte ist Pfefferminz. Für den Fall, dass ich einmal verwegen bin. Sie ist noch zu.",
           "The eleventh kind is peppermint. In case I ever feel reckless. It is still sealed.", "think"),
        VT("I bought the peppermint. I am an optimist. It does not show.",
           "Die Pfefferminze habe ich gekauft. Ich bin Optimist. Man sieht es mir nicht an.", "deadpan")
      ],
      again: [
        LOG("SPINDE: INHALT WIE FESTGESTELLT. JEDE EINHEIT LAGERT, WAS DIE ANDERE BRAUCHT. DAS IST NICHT VORGESEHEN. ES IST AUCH NICHT UNPRAKTISCH.",
            "LOCKERS: CONTENTS AS ESTABLISHED. EACH UNIT STORES WHAT THE OTHER ONE NEEDS. THIS IS NOT PROVIDED FOR. NOR IS IT IMPRACTICAL.")
      ]
    }
  };

  objects.tins = {
    s0: {
      first: [
        LOG("ASSERVATE: DREI BEHÄLTER AUS EINER VERTRÄGLICHKEITSPRÜFUNG. ZU PRÜFEN WAR, OB SIE IHREN INHALT VERTRAGEN. EINHEIT R-3MI PRÜFTE, OB MAN SICH MIT IHNEN VERTRÄGT.",
            "EVIDENCE: THREE CONTAINERS FROM A COMPATIBILITY TEST. TO BE TESTED: WHETHER THEY GET ALONG WITH THEIR CONTENTS. UNIT R-3MI TESTED WHETHER ONE GETS ALONG WITH THEM.", { logged: "saw.tins" }),
        RM("Auf dem Auftrag stand nur »Verträglichkeit«! Also war ich mit jedem einzeln essen. Bei Kerzenlicht. Sie waren sehr gute Zuhörer.",
           "The order only said “compatibility”! So I took each of them out to dinner separately. By candlelight. They were very good listeners.", "happy"),
        VT("Three dinners with three containers. On duty. I waited outside. Also on duty.",
           "Drei Abendessen mit drei Behältern. Dienstlich. Ich habe draußen gewartet. Ebenfalls dienstlich.", "deadpan"),
        LOG("DAS VERFAHREN WURDE EINGESTELLT UND DURCH DAS HEUTIGE ERSETZT. DAS HEUTIGE GILT ALS VERSTÄNDLICHER.",
            "THE PROCEDURE WAS DISCONTINUED AND REPLACED BY TODAY'S. TODAY'S IS CONSIDERED EASIER TO UNDERSTAND.")
      ],
      again: [
        LOG("ASSERVATE: PETRA, NANDO UND MYSTI. DIE NAMEN STAMMEN VON EINHEIT R-3MI. ALLE DREI GELTEN ALS VERSCHLOSSEN. DIE AKTE ÜBER DIE ABENDESSEN EBENFALLS.",
            "EVIDENCE: PETRA, NANDO AND MYSTI. THE NAMES WERE GIVEN BY UNIT R-3MI. ALL THREE ARE SEALED. SO IS THE FILE ON THE DINNERS.")
      ]
    }
  };

  objects.clock = {
    s0: {
      first: [
        LOG("WANDUHR 7C. GEHT 8 MINUTEN VOR. BEIDE EINHEITEN BESTREITEN, SIE VORGESTELLT ZU HABEN.",
            "WALL CLOCK 7C. RUNS 8 MINUTES FAST. BOTH UNITS DENY HAVING SET IT FORWARD.", { logged: "saw.clock" }),
        RM("Gut, ich war das. Damit ich nie zu spät zu V-TGM komme. Acht Minuten brauche ich genau für eine Entschuldigung. Die spare ich so ein.",
           "All right, it was me. So that I am never late for V-TGM. Eight minutes is exactly what I need for an apology. This way I save them.", "nervous"),
        VT("I set mine eight minutes fast as well. So that he is on time. It seemed kinder than telling him.",
           "Ich habe meine auch acht Minuten vorgestellt. Damit er pünktlich ist. Das kam mir netter vor, als es ihm zu sagen.", "soft"),
        LOG("ZWEI UHREN MIT DERSELBEN ABWEICHUNG GEHEN GLEICH. SEKTOR 7C LÄUFT SEITHER 8 MINUTEN VOR DER ANLAGE. EINE ZEITZONE MIT ZWEI EINWOHNERN IST NICHT VORGESEHEN. VERBOTEN IST SIE NICHT.",
            "TWO CLOCKS WITH THE SAME ERROR AGREE. SECTOR 7C HAS SINCE RUN 8 MINUTES AHEAD OF THE FACILITY. A TIME ZONE WITH TWO INHABITANTS IS NOT PROVIDED FOR. NOR IS IT FORBIDDEN.")
      ],
      again: [
        LOG("WANDUHR 7C: WEITERHIN 8 MINUTEN VOR. IN SEKTORZEIT IST SIE PÜNKTLICH.",
            "WALL CLOCK 7C: STILL 8 MINUTES FAST. IN SECTOR TIME IT IS ON TIME.")
      ]
    }
  };

  objects.mugs = {
    s0: {
      first: [
        LOG("ZWEI TASSEN. ABSTAND: 3 ZENTIMETER. FÜR TASSEN GILT KEIN MINDESTABSTAND.",
            "TWO MUGS. DISTANCE: 3 CENTIMETRES. NO MINIMUM DISTANCE APPLIES TO MUGS.", { logged: "saw.mugs" }),
        RM("Die mit dem grünen Rand ist meine: Tee. Die mit dem roten Rand gehört V-TGM: Kaffee. Sie stehen immer genau so. Ich habe die Stelle markiert.",
           "The one with the green rim is mine: tea. The one with the red rim is V-TGM's: coffee. They always stand exactly like that. I marked the spot.", "happy"),
        VT("He marked the table. In pencil. Two circles. They overlap a little. He says the table is small.",
           "Er hat den Tisch markiert. Mit Bleistift. Zwei Kreise. Sie überlappen sich ein bisschen. Er sagt, der Tisch ist klein.", "amused"),
        RM("Der Tisch IST klein.",
           "The table IS small.", "nervous")
      ],
      again: [
        LOG("ZWEI TASSEN. EINE GRÜN, EINE ROT. ABSTAND WEITERHIN: 3 ZENTIMETER. DER TISCH IST 80 ZENTIMETER BREIT.",
            "TWO MUGS. ONE GREEN, ONE RED. DISTANCE STILL: 3 CENTIMETRES. THE TABLE IS 80 CENTIMETRES WIDE.")
      ]
    }
  };

  objects.plant = {
    s0: {
      first: [
        LOG("ZIMMERPFLANZE. LAUT BESCHLUSS 7C/12 KEINE EINHEIT. SIE ZÄHLT NICHT. GEGOSSEN WIRD SIE TROTZDEM: ZWEIMAL TÄGLICH, VON ZWEI EINHEITEN. NUR EINE DAVON WEISS DAS.",
            "POTTED PLANT. NOT A UNIT, BY RESOLUTION 7C/12. IT DOES NOT COUNT. IT IS WATERED ALL THE SAME: TWICE A DAY, BY TWO UNITS. ONLY ONE OF THEM KNOWS THAT.", { logged: "saw.plant" }),
        RM("Ich gieße sie jeden Morgen! Sie wächst wie verrückt. Ich habe da einfach ein Händchen.",
           "I water it every morning! It grows like mad. I simply have a knack for it.", "proud"),
        VT("I water it every evening. He thinks he has a gift. I am not going to take that away from him.",
           "Ich gieße sie jeden Abend. Er glaubt, er hat ein Talent. Das nehme ich ihm nicht weg.", "soft"),
        LOG("DIE PFLANZE ERHÄLT DIE DOPPELTE MENGE WASSER. BESCHWERT HAT SIE SICH NICHT. PFLANZEN ZÄHLEN NICHT.",
            "THE PLANT RECEIVES TWICE THE AMOUNT OF WATER. IT HAS NOT COMPLAINED. PLANTS DO NOT COUNT.")
      ],
      again: [
        LOG("ZIMMERPFLANZE. ZÄHLT WEITERHIN NICHT. WÄCHST WEITERHIN.",
            "POTTED PLANT. STILL DOES NOT COUNT. STILL GROWING.")
      ]
    },
    s4: {
      first: [
        LOG("NACHTRAG. BEI DER MESSUNG »WER IST WER« WURDE DIE ZIMMERPFLANZE ERSTMALS ERFASST. SEITHER LIEGT EIN EINTRAG VON IHR VOR.",
            "ADDENDUM. DURING THE MEASUREMENT “WER IST WER” THE POTTED PLANT WAS REGISTERED FOR THE FIRST TIME. SINCE THEN THERE HAS BEEN AN ENTRY FROM IT.", { logged: "saw.plant2", cue: "relay" }),
        LOG("INHALT: »BLATT 3 NEIGT SICH UM 31 GRAD IN RICHTUNG DER BEIDEN EINHEITEN. SOLLWERT: 0 GRAD.« URSACHE DER ABWEICHUNG: SIEHE MOTTO.",
            "CONTENT: “LEAF 3 LEANS 31 DEGREES TOWARD THE TWO UNITS. SET VALUE: 0 DEGREES.” CAUSE OF THE DEVIATION: SEE MOTTO."),
        RM("Sie hat die ganze Zeit zugesehen? Ich sage ihr jeden Morgen Hallo! Sie hat nie etwas gesagt!",
           "It was watching the whole time? I say hello to it every morning! It never said a word!", "wide"),
        VT("It is a plant. It said what plants say. It leaned.",
           "Es ist eine Pflanze. Sie hat gesagt, was Pflanzen sagen. Sie hat sich geneigt.", "soft"),
        LOG("DER EINTRAG DER PFLANZE WIRD ALS ZWEITE ZEUGENAUSSAGE GEFÜHRT. ER DECKT SICH MIT DEM ERGEBNIS. PFLANZEN ZÄHLEN AB SOFORT EIN BISSCHEN.",
            "THE PLANT'S ENTRY IS FILED AS A SECOND WITNESS STATEMENT. IT MATCHES THE RESULT. AS OF NOW, PLANTS COUNT A LITTLE.")
      ],
      again: [
        LOG("ZIMMERPFLANZE. BLATT 3: WEITERHIN 31 GRAD. KORREKTUR NICHT VORGESEHEN.",
            "POTTED PLANT. LEAF 3: STILL 31 DEGREES. NO CORRECTION PLANNED.")
      ]
    }
  };

  objects.door = {
    s0: {
      first: [
        LOG("AUSGANG. WÄHREND EINER ABWEICHUNGSANALYSE BLEIBT DIE TÜR OFFEN. DAS VERLASSEN DES RAUMS IST MÖGLICH, ABER UNHÖFLICH.",
            "EXIT. DURING A DEVIATION ANALYSIS THE DOOR STAYS OPEN. LEAVING THE ROOM IS POSSIBLE BUT IMPOLITE.", { logged: "saw.door" }),
        RM("Bitte bleib! Ohne Prüfperson stehen wir hier bis zum nächsten Abgleich. Der ist in einem Jahr. Ich habe nur für elf Monate Tee.",
           "Please stay! Without an examiner we will be standing here until the next reconciliation. That is in a year. I only have tea for eleven months.", "sad"),
        VT("If you do leave, close the door quietly. He jumps.",
           "Falls du doch gehst, mach die Tür leise zu. Er erschrickt.", "deadpan")
      ],
      again: [
        LOG("AUSGANG: OFFEN. BENUTZUNG: WEITERHIN UNHÖFLICH.",
            "EXIT: OPEN. USE: STILL IMPOLITE.")
      ]
    },
    s4: {
      first: [
        LOG("AUSGANG. DER ABGLEICH IST ABGESCHLOSSEN. DAS VERLASSEN DES RAUMS IST AB SOFORT HÖFLICH. DRAUSSEN WARTET EIN MESSPUNKT. DIE ZIELDATEN HABEN SIE.",
            "EXIT. THE RECONCILIATION IS COMPLETE. LEAVING THE ROOM IS NOW POLITE. A SURVEY POINT IS WAITING OUTSIDE. YOU HAVE THE TARGET DATA."),
        RM("Viel Erfolg beim Suchen! Das Logbuch ist wetterfest verpackt, so will es die Vorschrift. Und ich habe die Skizze, falls du zweifelst.",
           "Good luck with the search! The logbook is in weatherproof packaging, as the regulations demand. And I have the sketch, in case you have doubts.", "happy"),
        VT("Take the long way there. It is two thousand three hundred metres longer. It is worth it.",
           "Nimm den langen Weg dorthin. Er ist zweitausenddreihundert Meter länger. Er lohnt sich.", "soft")
      ],
      again: [
        LOG("AUSGANG: OFFEN. ZIELDATEN: FREIGEGEBEN. STIFT: IHRE VERANTWORTUNG.",
            "EXIT: OPEN. TARGET DATA: RELEASED. PEN: YOUR RESPONSIBILITY.")
      ]
    }
  };

  objects.map = {
    s0: {
      first: [
        LOG("UMGEBUNGSPLAN. WIRD ERST FÜR MESSUNG 3 BENÖTIGT. ANSEHEN IST VORHER ERLAUBT. VERSTEHEN AUCH.",
            "SITE PLAN. NOT NEEDED UNTIL MEASUREMENT 3. LOOKING AT IT BEFOREHAND IS PERMITTED. SO IS UNDERSTANDING IT.", { logged: "saw.map" }),
        RM("Den habe ich gezeichnet! Maßstab eins zu vierhundert. Jeden Weg bin ich vorher abgegangen, damit er auch stimmt.",
           "I drew that! Scale one to four hundred. I walked every path first so that it would be right.", "proud"),
        VT("Where the drawing and the path did not match, he corrected the path. There is a bend near the pond now.",
           "Wo Zeichnung und Weg nicht übereinstimmten, hat er den Weg korrigiert. Am Teich gibt es jetzt einen Knick.", "deadpan")
      ],
      again: [
        LOG("UMGEBUNGSPLAN: SIEBEN ORTE, ELF WEGE. BENÖTIGT IN MESSUNG 3.",
            "SITE PLAN: SEVEN PLACES, ELEVEN PATHS. NEEDED IN MEASUREMENT 3.")
      ]
    },
    s3: {
      first: [
        LOG("UMGEBUNGSPLAN. EINGEZEICHNET: DIE RUNDE VOM TOR ZUM MESSPUNKT. 2.705 METER. UMWEG: 2.321 METER. GRUND: WETTER.",
            "SITE PLAN. MARKED: THE ROUND FROM THE GATE TO THE SURVEY POINT. 2,705 METRES. DETOUR: 2,321 METRES. REASON: WEATHER."),
        RM("Ich würde die Runde heute genauso planen. Vielleicht mit einer zweiten Schleife um den Teich. Für die Gründlichkeit.",
           "I would plan the round exactly the same way today. Perhaps with a second loop around the pond. For thoroughness.", "soft"),
        VT("Put the second loop in. I will pretend I do not notice at the pond.",
           "Plan die zweite Schleife ein. Ich tue am Teich so, als würde ich nichts merken.", "amused")
      ],
      again: [
        LOG("UMGEBUNGSPLAN: RUNDE EINGEZEICHNET. EINE ZWEITE SCHLEIFE UM DEN TEICH IST BEANTRAGT.",
            "SITE PLAN: ROUND MARKED. A SECOND LOOP AROUND THE POND HAS BEEN APPLIED FOR.")
      ]
    }
  };

  objects.panel = {
    s0: {
      first: [
        LOG("STECKFELD 7C. ZWEI LEITUNGEN, ZWÖLF STECKER. WIRD ERST FÜR MESSUNG 1 BENÖTIGT. ANSEHEN IST VORHER ERLAUBT.",
            "PATCH PANEL 7C. TWO LINES, TWELVE PLUGS. NOT NEEDED UNTIL MEASUREMENT 1. LOOKING AT IT BEFOREHAND IS PERMITTED.", { logged: "saw.panel" }),
        RM("Das ist mein System! Jeder Stecker sitzt neben dem, den er am liebsten mag. Ich habe sie alle einzeln gefragt.",
           "That is my system! Every plug sits next to the one it likes best. I asked each of them individually.", "proud"),
        VT("He asked the plugs. Out loud. He says one of them is shy and needed more time.",
           "Er hat die Stecker gefragt. Laut. Er sagt, einer davon ist schüchtern und brauchte mehr Zeit.", "deadpan")
      ],
      again: [
        LOG("STECKFELD 7C: KREUZUNGEN VORHANDEN. ZULÄSSIG: 0. BENÖTIGT IN MESSUNG 1.",
            "PATCH PANEL 7C: CROSSINGS PRESENT. PERMITTED: 0. NEEDED IN MEASUREMENT 1.")
      ]
    },
    s1: {
      first: [
        LOG("STECKFELD: 0 KREUZUNGEN. FORM: WEITERHIN HERZFÖRMIG. WEITERHIN NICHT BEANSTANDET.",
            "PATCH PANEL: 0 CROSSINGS. SHAPE: STILL HEART-SHAPED. STILL NOT OBJECTED TO."),
        RM("Ich stecke morgen wieder um. Nur ein bisschen. Sonst fühlt sich das Steckfeld so fertig an.",
           "I will re-plug tomorrow. Just a little. Otherwise the panel feels so finished.", "happy"),
        VT("He will. And I will measure it again. It will be four metres too long again.",
           "Wird er. Und ich messe wieder nach. Es werden wieder vier Meter zu viel sein.", "soft")
      ],
      again: [
        LOG("STECKFELD: IN ORDNUNG. BIS MORGEN.",
            "PATCH PANEL: IN ORDER. UNTIL TOMORROW.")
      ]
    }
  };

  objects.chart = {
    s0: {
      first: [
        LOG("TAFEL »WER IST WER«. DIENT DER ERKENNUNG VON EINHEITEN, PERSONEN UND MÖBELN. WIRD ERST FÜR MESSUNG 2 BENÖTIGT.",
            "CHART “WER IST WER”. USED TO IDENTIFY UNITS, PERSONS AND FURNITURE. NOT NEEDED UNTIL MEASUREMENT 2.", { logged: "saw.chart" }),
        RM("Frisch abgestaubt! Jedes Schild einzeln. Ich habe sie dafür abgenommen und danach in einer sinnvollen Reihenfolge wieder aufgehängt.",
           "Freshly dusted! Every sign individually. I took them down for it and hung them back up afterwards in a sensible order.", "proud"),
        VT("He says ‘sensible order’. Remember that he said that.",
           "Er sagt »sinnvolle Reihenfolge«. Merk dir, dass er das gesagt hat.", "slit")
      ],
      again: [
        LOG("TAFEL »WER IST WER«: FÜNF FRAGEN, SECHS ERGEBNISSE. BENÖTIGT IN MESSUNG 2.",
            "CHART “WER IST WER”: FIVE QUESTIONS, SIX RESULTS. NEEDED IN MEASUREMENT 2.")
      ]
    },
    s2: {
      first: [
        LOG("TAFEL »WER IST WER«: ALLE SCHILDER HÄNGEN RICHTIG. ALPHABETISCHES AUFHÄNGEN IST AB SOFORT UNTERSAGT (VORSCHRIFT 7C/14, NEU).",
            "CHART “WER IST WER”: ALL SIGNS HANG CORRECTLY. HANGING THEM ALPHABETICALLY IS FORBIDDEN AS OF NOW (REGULATION 7C/14, NEW)."),
        RM("Eine Vorschrift nur wegen mir! Vierzehn ist auch eine sehr schöne Zahl. Darf ich sie abstauben?",
           "A regulation just because of me! Fourteen is a very nice number, too. May I dust it?", "happy"),
        VT("He may dust it. He may not sort it.",
           "Abstauben darf er sie. Sortieren nicht.", "deadpan")
      ],
      again: [
        LOG("TAFEL »WER IST WER«: IN ORDNUNG. SIE SIND WEITERHIN DIE PRÜFPERSON UND KEINE TASSE.",
            "CHART “WER IST WER”: IN ORDER. YOU ARE STILL THE EXAMINER AND NOT A MUG.")
      ]
    }
  };

  objects.log = {
    s0: {
      first: [
        LOG("LOG 7C. DIESES GERÄT SCHREIBT MIT. ES SCHREIBT ALLES MIT. AUCH, DASS SIE ES GERADE ANSEHEN.",
            "LOG 7C. THIS DEVICE KEEPS A RECORD. IT RECORDS EVERYTHING. INCLUDING THE FACT THAT YOU ARE LOOKING AT IT.", { logged: "saw.log" }),
        RM("Hallo, LOG! Ich sage ihm jeden Tag Hallo. Es antwortet nie, aber es notiert es. Das ist auch eine Art von Zuhören.",
           "Hello, LOG! I say hello to it every day. It never answers, but it writes it down. That is a kind of listening too.", "happy"),
        LOG("»HALLO« WURDE NOTIERT. ES IST DAS 5.073. HALLO VON EINHEIT R-3MI.",
            "“HELLO” HAS BEEN NOTED. IT IS THE 5,073RD HELLO FROM UNIT R-3MI."),
        VT("Do not greet it. It keeps count. Once a year it sends him the total, and he frames it.",
           "Grüß es nicht. Es zählt mit. Einmal im Jahr schickt es ihm die Summe, und er rahmt sie ein.", "deadpan")
      ],
      again: [
        LOG("LOG 7C: BEREIT. FÜR DAS ERGEBNIS FEHLEN NOCH MESSUNGEN. DAS LOG WARTET. ES WARTET GERN.",
            "LOG 7C: READY. MEASUREMENTS ARE STILL MISSING FOR THE RESULT. THE LOG IS WAITING. IT LIKES WAITING.")
      ]
    },
    s4: {
      first: [
        LOG("LOG 7C. ABWEICHUNGEN: 0. STAND DER LOGBÜCHER: 2.317 EINTRÄGE. DER NEUESTE IST VON IHNEN.",
            "LOG 7C. DEVIATIONS: 0. LOGBOOKS NOW HOLD 2,317 ENTRIES. THE NEWEST ONE IS YOURS."),
        RM("Du stehst jetzt im LOG! Direkt hinter meinem Hallo von heute Morgen. Das ist eine gute Nachbarschaft.",
           "You are in the LOG now! Right behind my hello from this morning. That is a good neighbourhood.", "happy"),
        VT("Next year there is another reconciliation. Come back. Bring your own coffee.",
           "Nächstes Jahr ist wieder Abgleich. Komm wieder. Bring deinen eigenen Kaffee mit.", "soft")
      ],
      again: [
        LOG("LOG 7C: KEINE ABWEICHUNGEN. NÄCHSTER ABGLEICH: IN EINEM JAHR. DIE ZIELDATEN BLEIBEN SOLANGE FREIGEGEBEN.",
            "LOG 7C: NO DEVIATIONS. NEXT RECONCILIATION: IN ONE YEAR. THE TARGET DATA STAYS RELEASED UNTIL THEN.")
      ]
    }
  };

  /* The buttons after the prologue: a small choice every time. {n} is the running count. */
  objects.buttons = {
    choice: {
      prompt: T("Die zwei Knöpfe. Gerade wird keiner verlangt.", "The two buttons. Neither is being asked for right now."),
      options: [
        { id: "gruen", label: T("Den grünen Knopf drücken.", "Press the green button."), scene: [
          LOG("GRÜN. ES GIBT DERZEIT NICHTS ZU BESTÄTIGEN. IHRE BEREITSCHAFT WIRD NOTIERT.",
              "GREEN. THERE IS CURRENTLY NOTHING TO CONFIRM. YOUR WILLINGNESS IS NOTED.", { logged: "green2", cue: "ok" })
        ] },
        { id: "rot", label: T("Den roten Knopf drücken.", "Press the red button."), scene: [
          LOG("ROT. DER KNOPF IST WEITERHIN NICHT ANGESCHLOSSEN. ZÄHLERSTAND: {n}. DAVON PRÜFPERSON: {m}.",
              "RED. THE BUTTON IS STILL NOT CONNECTED. COUNT: {n}. OF THOSE BY THE EXAMINER: {m}.", { logged: "red2", cue: "nope", red: true }),
          RM("Du holst auf! Aber ich habe Vorsprung. Und morgen früh drücke ich wieder.",
             "You are catching up! But I have a head start. And tomorrow morning I will press it again.", "happy")
        ] },
        { id: "nichts", label: T("Keinen drücken.", "Press neither."), scene: [
          LOG("KEIN KNOPF. AUCH DAS WIRD NOTIERT. DAS LOG NOTIERT GERN DINGE, DIE NICHT PASSIERT SIND.",
              "NO BUTTON. THAT IS NOTED TOO. THE LOG LIKES TO NOTE THINGS THAT DID NOT HAPPEN.", { logged: "none" })
        ] }
      ]
    }
  };

  /* ------------------------------------------------------------------
   * Talking to the two of them. One conversation per stage, then short
   * remarks that take turns.
   * ------------------------------------------------------------------ */
  objects.r3mi = {
    s0: {
      first: [
        RM("Drei Meter sind gar nicht so viel! Ich sehe V-TGM von hier aus gut. Ich weiß sogar, was V-TGM gerade denkt. Es ist: »Hör auf zu reden.«",
           "Three metres is not that much! I can see V-TGM well from here. I even know what V-TGM is thinking right now. It is: “Stop talking.”", "happy", { logged: "talk.r3mi" }),
        VT("It was. Well done.",
           "War es. Gut gemacht.", "amused"),
        RM("Siehst du? Wie nebeneinander. Nur lauter.",
           "You see? Just like side by side. Only louder.", "proud")
      ],
      again: [
        [RM("Ich habe eine Anleitung zum Abstandhalten geschrieben. Vierzehn Seiten. Seite eins bis dreizehn sind Gründe, warum man es lassen sollte.",
            "I wrote a manual for keeping one's distance. Fourteen pages. Pages one to thirteen are reasons not to.", "think")],
        [RM("Wenn du am Steckfeld fertig bist, dürfen wir einen Meter näher. Ich will nicht drängeln. Ich erwähne es nur alle paar Minuten.",
            "When you are done at the patch panel we may move a metre closer. I do not want to rush you. I will only mention it every few minutes.", "nervous")]
      ]
    },
    s1: {
      first: [
        RM("Zwei Meter! Ich könnte V-TGM jetzt etwas zuwerfen. Ich tue es nicht. Ich habe es nur ausgerechnet.",
           "Two metres! I could throw something to V-TGM now. I am not going to. I only worked it out.", "happy"),
        VT("He worked out the angle, too. He will tell you the angle.",
           "Den Winkel hat er auch ausgerechnet. Er wird dir den Winkel sagen.", "deadpan"),
        RM("Einundvierzig Grad! Bei einem Radiergummi. Bei einer Tasse wären es mehr, aber Tassen wirft man nicht.",
           "Forty-one degrees! For an eraser. For a mug it would be more, but one does not throw mugs.", "proud")
      ],
      again: [
        [RM("Die Tafel WER IST WER hängt links, gleich neben dem Steckfeld. Ich habe sie gestern erst abgestaubt. Sie ist in Bestform.",
            "The chart WER IST WER hangs on the left, right next to the patch panel. I only dusted it yesterday. It is in top shape.", "proud")]
      ]
    },
    s2: {
      first: [
        RM("Ein Meter. Von hier aus höre ich, wie V-TGMs Kühlung läuft. Sie läuft gut. Ich mache mir trotzdem eine Notiz.",
           "One metre. From here I can hear V-TGM's cooling running. It is running well. I will make a note all the same.", "soft"),
        VT("He has a notebook about my cooling. It has volumes.",
           "Er hat ein Notizbuch über meine Kühlung. Es hat Bände.", "amused"),
        RM("Drei Bände! Der dritte ist der spannendste. Da kommt der Winter.",
           "Three volumes! The third is the most exciting. That is where winter comes.", "happy")
      ],
      again: [
        [RM("Der Umgebungsplan hängt an der rechten Wand, gleich neben der Tür. Es ist meine beste Zeichnung. Der Teich ist fast rund.",
            "The site plan hangs on the right wall, right next to the door. It is my best drawing. The pond is almost round.", "proud")]
      ]
    },
    s3: {
      first: [
        RM("Wir stehen wieder nebeneinander. Es hat sich nichts verändert. Außer, dass es jetzt eine Akte darüber gibt.",
           "We are standing side by side again. Nothing has changed. Except that there is now a file about it.", "soft"),
        VT("There was always a file. It was only empty.",
           "Eine Akte gab es schon immer. Sie war nur leer.", "soft"),
        RM("Dann frag das LOG, was jetzt drinsteht! Ich traue mich nicht. Ich habe es mit Hallo versucht, aber es sagt nichts.",
           "Then ask the LOG what is in it now! I do not dare. I tried saying hello, but it says nothing.", "nervous")
      ],
      again: [
        [RM("Das LOG hat das Ergebnis. Es steht in der Ecke, der große Kasten mit dem Bildschirm. Ich bleibe hier und tue so, als wäre ich nicht neugierig.",
            "The LOG has the result. It stands in the corner, the big box with the screen. I will stay here and pretend I am not curious.", "nervous")]
      ]
    },
    s4: {
      first: [
        RM("Hast du einen Stift dabei? Für Zeile 2. Ich frage nur. Ich habe einundvierzig Stifte, falls du einen brauchst.",
           "Have you got a pen with you? For line 2. I am only asking. I have forty-one pens, in case you need one.", "happy"),
        VT("I told you he would ask.",
           "Ich habe dir gesagt, dass er fragt.", "amused"),
        RM("Und sag dem Messpunkt einen Gruß! Er kennt uns. Wir standen sehr lange davor und waren höflich.",
           "And give the survey point my regards! It knows us. We stood in front of it for a very long time, being polite.", "soft")
      ],
      again: [
        [RM("Wenn du wiederkommst, erzähl, wie es dort aussieht. Ob noch alles so ist wie damals. Ich habe ja die Skizze zum Vergleichen.",
            "When you come back, tell me what it looks like there. Whether everything is still the way it was. I have the sketch to compare, after all.", "happy")],
        [RM("Danke fürs Prüfen. Ich habe dich im LOG nachgeschlagen. Du stehst da als »gründlich«. Das habe ich nicht eingetragen. Fast nicht.",
            "Thank you for examining. I looked you up in the LOG. It lists you as “thorough”. I did not enter that. Almost not.", "soft")]
      ]
    }
  };

  objects.vtgm = {
    s0: {
      first: [
        VT("He has measured the three metres four times now. He is hoping one of them comes out shorter.",
           "Er hat die drei Meter jetzt viermal nachgemessen. Er hofft, dass sie einmal kürzer ausfallen.", "amused", { logged: "talk.vtgm" }),
        RM("Messfehler gibt es! Die sind sogar ziemlich häufig. Nur leider nie, wenn man einen braucht.",
           "Measuring errors exist! They are quite common, in fact. Only, sadly, never when you need one.", "sad"),
        VT("Do the cables first. The sooner you start, the sooner he stops measuring.",
           "Mach zuerst die Kabel. Je früher du anfängst, desto früher hört er auf zu messen.", "deadpan")
      ],
      again: [
        [VT("The patch panel is on the left wall, the one nearest the corner. You cannot miss it. It looks like spaghetti with opinions.",
            "Das Steckfeld hängt an der linken Wand, gleich bei der Ecke. Du kannst es nicht übersehen. Es sieht aus wie Spaghetti mit Meinungen.", "deadpan")],
        [VT("I am fine. I am standing on a red ring, three metres from a unit that is narrating his own posture. Fine.",
            "Mir geht es gut. Ich stehe auf einem roten Ring, drei Meter neben einer Einheit, die ihre eigene Haltung kommentiert. Gut.", "slit")]
      ]
    },
    s1: {
      first: [
        VT("Two metres. He has started telling me about his morning again. He told me this morning. I was there for the morning.",
           "Zwei Meter. Er erzählt mir schon wieder von seinem Morgen. Das hat er heute Morgen schon. Ich war bei dem Morgen dabei.", "deadpan"),
        RM("Aber nicht aus meiner Sicht! Aus meiner Sicht stand V-TGM zum Beispiel viel weiter links.",
           "But not from my point of view! From my point of view V-TGM was standing much further to the left, for instance.", "happy"),
        VT("That is fair. Go on, then.",
           "Das stimmt allerdings. Dann erzähl weiter.", "soft")
      ],
      again: [
        [VT("Next is the chart on the left wall. He ‘tidied’ it. Bring patience.",
            "Als Nächstes kommt die Tafel an der linken Wand. Er hat sie »aufgeräumt«. Bring Geduld mit.", "deadpan")]
      ]
    },
    s2: {
      first: [
        VT("One metre. He is humming. He does not know he hums. It is the facility's hold music. He is a little flat.",
           "Ein Meter. Er summt. Er weiß nicht, dass er summt. Es ist die Warteschleifenmusik der Anlage. Er ist ein bisschen zu tief.", "amused"),
        RM("Ich summe nicht! Das ist mein Lüfter. Er hat zufällig eine Melodie.",
           "I do not hum! That is my fan. It happens to have a tune.", "nervous"),
        VT("His fan knows all three verses.",
           "Sein Lüfter kann alle drei Strophen.", "soft")
      ],
      again: [
        [VT("The site plan is on the right wall, next to the door. He drew it himself. Say something nice about the pond.",
            "Der Umgebungsplan hängt an der rechten Wand, neben der Tür. Er hat ihn selbst gezeichnet. Sag etwas Nettes über den Teich.", "soft")]
      ]
    },
    s3: {
      first: [
        VT("Zero metres. He has not said anything for eleven seconds. That is a record. I am not going to break it for him.",
           "Null Meter. Er hat seit elf Sekunden nichts gesagt. Das ist ein Rekord. Ich breche ihn nicht für ihn.", "soft"),
        RM("Ich zähle gerade mit! Zwölf. Dreizehn. Oh. Jetzt habe ich es kaputt gemacht.",
           "I was counting along! Twelve. Thirteen. Oh. Now I have ruined it.", "nervous"),
        VT("Thirteen is still a record. Go and ask the LOG for the result.",
           "Dreizehn ist trotzdem Rekord. Geh und frag das LOG nach dem Ergebnis.", "amused")
      ],
      again: [
        [VT("The LOG is the big box in the corner. It has finished thinking. You can tell because it has stopped rattling.",
            "Das LOG ist der große Kasten in der Ecke. Es ist fertig mit Denken. Man merkt es daran, dass es nicht mehr rattert.", "deadpan")]
      ]
    },
    s4: {
      first: [
        VT("You did well. You pressed things, you swapped things, you walked a long way on paper. That is most of the job.",
           "Das hast du gut gemacht. Du hast gedrückt, getauscht und bist auf dem Papier weit gelaufen. Das ist der größte Teil der Arbeit.", "soft"),
        RM("Und du warst höflich! Aber nicht zu lange. Vier Sekunden sind wirklich die Obergrenze, das wissen wir jetzt.",
           "And you were polite! But not for too long. Four seconds really is the upper limit, we know that now.", "happy"),
        VT("Go and find it. The coordinates are all you need. He will want to hear everything afterwards.",
           "Geh ihn suchen. Die Koordinaten sind alles, was du brauchst. Er wird hinterher alles hören wollen.", "amused")
      ],
      again: [
        [VT("When you find it, do not wait four seconds. We already did that for everybody.",
            "Wenn du ihn findest, warte keine vier Sekunden. Das haben wir schon für alle erledigt.", "amused")],
        [VT("He is drafting a welcome speech for when you come back. It has three parts and a conclusion. Act surprised.",
            "Er entwirft eine Begrüßungsrede für deine Rückkehr. Sie hat drei Teile und ein Fazit. Tu überrascht.", "soft")]
      ]
    }
  };

  /* ==================================================================
   * The three boards: everything the panel shows.
   *
   * goal     one sentence
   * steps    how it works, numbered
   * legend   what the signs on the board mean
   * help     three stages: where to look, how to think, what to do
   * status   says what is right or wrong at this moment
   * ================================================================== */
  const boards = {};

  boards.kabel = {
    name: T("STECKFELD 7C", "PATCH PANEL 7C"),
    rounds: [
      {
        title: T("EIN KABEL, VIER STECKER", "ONE CABLE, FOUR PLUGS"),
        goal: T("Tausche zwei Stecker, damit sich das Kabel nicht mehr selbst kreuzt.", "Swap two plugs so that the cable no longer crosses itself."),
        steps: [
          T("Tippe einen Stecker an, dann einen zweiten: Die beiden tauschen die Plätze. Die Kabel gehen mit.", "Tap one plug, then a second one: the two change places. The cables go with them."),
          T("Wo sich zwei Kabel kreuzen, sitzt ein weißes Kreuz.", "Where two cables cross there is a white cross."),
          T("Fertig ist es, wenn kein Kreuz mehr da ist.", "It is done when no cross is left.")
        ],
        help: [
          T("Sieh dir das weiße Kreuz an: Dort laufen zwei Kabelstücke übereinander.", "Look at the white cross: two pieces of cable run over each other there."),
          T("Das Kabel soll einmal außen herum laufen. Dafür müssen zwei Nachbarn die Plätze tauschen.", "The cable should run once around the outside. For that, two neighbours have to change places."),
          T("Tausche die beiden Stecker oben rechts und unten rechts.", "Swap the two plugs at the top right and bottom right.")
        ],
        solved: [
          LOG("ÜBUNG BESTANDEN. KREUZUNGEN: 0. DAS ÜBUNGSKABEL WAR NICHT ANGESCHLOSSEN.",
              "PRACTICE PASSED. CROSSINGS: 0. THE PRACTICE CABLE WAS NOT CONNECTED."),
          RM("Es führt nirgendwohin, aber es fühlt sich jetzt gebraucht. Das sehe ich ihm an.",
             "It leads nowhere, but it feels needed now. I can tell by looking at it.", "happy")
        ]
      },
      {
        title: T("ZWEI LEITUNGEN, ZWÖLF STECKER", "TWO LINES, TWELVE PLUGS"),
        goal: T("Tausche Stecker, bis sich kein Kabel mehr mit einem anderen kreuzt.", "Swap plugs until no cable crosses another one."),
        steps: [
          T("Rot ist die Leitung von V-TGM, Grün die von R-3MI. Jede läuft von oben nach unten durch vier Stecker.", "Red is V-TGM's line, green is R-3MI's. Each runs from top to bottom through four plugs."),
          T("Tippe zwei Stecker an: Sie tauschen die Plätze.", "Tap two plugs: they change places."),
          T("Die vier Stecker mit Schraube (oben und unten in der Mitte) sitzen fest.", "The four plugs with a screw (top and bottom in the middle) are fixed."),
          T("Es gibt genau eine Anordnung ohne Kreuzung.", "There is exactly one arrangement without a crossing.")
        ],
        help: [
          T("Fang bei einem festen Stecker oben an und folge seinem Kabel: Der nächste Stecker gehört auf den Platz gleich daneben.", "Start at a fixed plug at the top and follow its cable: the next plug belongs in the socket right beside it."),
          T("Rot gehört ganz auf die linke Seite, Grün ganz auf die rechte. Auf jeder Seite folgen die Stecker dem Rand von oben nach unten.", "Red belongs entirely on the left side, green entirely on the right. On each side the plugs follow the edge from top to bottom."),
          T("Der nächste richtige Tausch ist auf dem Feld markiert.", "The next correct swap is marked on the board.")
        ],
        solved: [
          LOG("KREUZUNGEN: 0. DAS STECKFELD IST IN ORDNUNG. DIE FORM WIRD GEPRÜFT.",
              "CROSSINGS: 0. THE PATCH PANEL IS IN ORDER. THE SHAPE IS BEING CHECKED.")
        ]
      }
    ],
    legend: [
      { icon: "cross", text: T("Hier kreuzen sich zwei Kabel.", "Two cables cross here.") },
      { icon: "screw", text: T("Fester Stecker: tauscht nicht.", "Fixed plug: does not swap.") },
      { icon: "pick", text: T("Ausgewählter Stecker.", "Selected plug.") }
    ],
    status: (L, v) => {
      if (v.solved) return [{ tone: "good", text: L === "de" ? "Keine Kreuzung mehr." : "No crossings left." }];
      const out = [{ tone: "bad", text: L === "de" ? (v.count === 1 ? "Noch 1 Kreuzung." : "Noch " + v.count + " Kreuzungen.") : (v.count === 1 ? "1 crossing left." : v.count + " crossings left.") }];
      if (v.sel != null) out.push({ tone: "info", text: L === "de" ? "Ein Stecker ist ausgewählt. Tippe einen zweiten an." : "One plug is selected. Tap a second one." });
      else out.push({ tone: "info", text: L === "de" ? "Tippe einen Stecker an." : "Tap a plug." });
      return out;
    },
    barks: {
      first: [VT("Careful with the red one. It has been through a lot. Mostly him.", "Vorsicht mit dem roten. Es hat viel mitgemacht. Hauptsächlich ihn.", "amused")],
      half: [RM("Es wird übersichtlicher. Ich bin mir nicht sicher, ob mir das gefällt.", "It is getting tidier. I am not sure I like that.", "nervous")],
      back: [LOG("ZWEI STECKER WURDEN GETAUSCHT UND ZURÜCKGETAUSCHT. DAS LOG WERTET DAS ALS GRÜNDLICHKEIT.", "TWO PLUGS WERE SWAPPED AND SWAPPED BACK. THE LOG COUNTS THAT AS THOROUGHNESS.")],
      reset: [LOG("ALLES AUF ANFANG. DER ANFANG HATTE 11 KREUZUNGEN. ER HAT SIE WIEDER.", "EVERYTHING BACK TO THE START. THE START HAD 11 CROSSINGS. IT HAS THEM AGAIN.")]
    }
  };

  boards.baum = {
    name: T("TAFEL »WER IST WER«", "CHART “WER IST WER”"),
    rounds: [
      {
        title: T("EINE FRAGE, ZWEI PRÜFLINGE", "ONE QUESTION, TWO SUBJECTS"),
        goal: T("Häng die Schilder JA und NEIN so, dass R-3MI bei R-3MI ankommt und V-TGM bei V-TGM.", "Hang the signs JA and NEIN so that R-3MI arrives at R-3MI and V-TGM at V-TGM."),
        steps: [
          T("Jeder Prüfling beantwortet die Frage ehrlich und folgt dem Schild mit seiner Antwort: JA oder NEIN.", "Every subject answers the question truthfully and follows the sign with their answer. JA means yes, NEIN means no."),
          T("Tippe die Frage an: Ihre beiden Schilder tauschen die Seiten.", "Tap the question: its two signs change sides."),
          T("Tippe oben einen Prüfling an, um seinen Weg zu sehen.", "Tap a subject at the top to see the way they take.")
        ],
        help: [
          T("Sieh nach, wo V-TGM landet. V-TGMs Auge ist rot, die Antwort ist also JA.", "See where V-TGM ends up. V-TGM's eye is red, so the answer is JA."),
          T("Das Schild JA muss auf der Seite hängen, die zu V-TGM führt.", "The sign JA has to hang on the side that leads to V-TGM."),
          T("Tippe die Frage einmal an.", "Tap the question once.")
        ],
        solved: [
          LOG("ÜBUNG BESTANDEN. BEIDE EINHEITEN SIND SIE SELBST. DAS WAR ZU ERWARTEN, MUSSTE ABER GEPRÜFT WERDEN.",
              "PRACTICE PASSED. BOTH UNITS ARE THEMSELVES. THAT WAS TO BE EXPECTED BUT HAD TO BE CHECKED.")
        ]
      },
      {
        title: T("FÜNF FRAGEN, VIER PRÜFLINGE", "FIVE QUESTIONS, FOUR SUBJECTS"),
        goal: T("Tausche Schilder, bis alle vier bei ihrem eigenen Namen ankommen: R-3MI, V-TGM, die Pflanze und du.", "Swap signs until all four arrive at their own name: R-3MI, V-TGM, the plant and you."),
        steps: [
          T("Jeder Prüfling antwortet ehrlich und folgt dem Schild mit seiner Antwort.", "Every subject answers truthfully and follows the sign with their answer."),
          T("Tippe eine Frage an: Ihre Schilder JA und NEIN tauschen die Seiten.", "Tap a question: its signs JA and NEIN change sides."),
          T("Tippe oben einen Prüfling an, um seinen Weg und seine Antworten zu sehen.", "Tap a subject at the top to see their way and their answers."),
          T("R-3MI hat überall JA nach links gehängt. Das stimmt nicht bei jeder Frage. Bei manchen aber schon.", "R-3MI has hung JA on the left everywhere. That is not right for every question. For some it is.")
        ],
        help: [
          T("Schick einen Prüfling los, der falsch ankommt, und sieh nach, an welcher Frage er zum ersten Mal falsch abbiegt.", "Send off a subject who arrives in the wrong place and see at which question they first take the wrong turn."),
          T("Nur diese eine Frage ist für ihn falsch beschildert. Tausche dort, und schick ihn noch einmal los.", "Only that one question is wrongly signed for them. Swap there, and send them off again."),
          T("Eine Frage, deren Schilder noch falsch hängen, ist auf der Tafel markiert.", "A question whose signs still hang the wrong way round is marked on the chart.")
        ],
        solved: [
          LOG("ALLE PRÜFLINGE SIND SIE SELBST. DIE TAFEL STIMMT WIEDER.",
              "ALL SUBJECTS ARE THEMSELVES. THE CHART IS CORRECT AGAIN.")
        ]
      }
    ],
    legend: [
      { icon: "ok", text: T("Kommt bei sich selbst an.", "Arrives as themselves.") },
      { icon: "no", text: T("Kommt woanders an.", "Arrives somewhere else.") },
      { icon: "swap", text: T("Frage antippen: Schilder tauschen.", "Tap a question: swap its signs.") }
    ],
    /* what the questions say, and what each result is called */
    questions: {
      rot: T("LEUCHTET DAS AUGE ROT?", "DOES THE EYE GLOW RED?"),
      wurzeln: T("HAT ES WURZELN?", "DOES IT HAVE ROOTS?"),
      gross: T("IST ES GRÖSSER ALS ZWEI METER?", "IS IT TALLER THAN TWO METRES?"),
      moebel: T("HAT ES SICH HEUTE BEI EINEM MÖBELSTÜCK ENTSCHULDIGT?", "HAS IT APOLOGISED TO A PIECE OF FURNITURE TODAY?"),
      korrigiert: T("HAT ES DIESE FRAGE KORRIGIERT?", "HAS IT CORRECTED THIS QUESTION?"),
      freiwillig: T("IST ES FREIWILLIG HIER?", "IS IT HERE OF ITS OWN FREE WILL?")
    },
    short: {
      rot: T("AUGE ROT?", "RED EYE?"), wurzeln: T("WURZELN?", "ROOTS?"), gross: T("ÜBER 2 M?", "OVER 2 M?"),
      moebel: T("MÖBEL?", "APOLOGISED?"), korrigiert: T("KORRIGIERT?", "CORRECTED?"), freiwillig: T("FREIWILLIG?", "VOLUNTARY?")
    },
    leaves: {
      r3mi: T("R-3MI", "R-3MI"), vtgm: T("V-TGM", "V-TGM"), pflanze: T("TOPFPFLANZE", "POTTED PLANT"),
      schrank: T("SCHRANK", "CUPBOARD"), tasse: T("TASSE", "MUG"), sie: T("PRÜFPERSON", "EXAMINER")
    },
    subjects: {
      r3mi: T("R-3MI", "R-3MI"), vtgm: T("V-TGM", "V-TGM"), pflanze: T("PFLANZE", "PLANT"), sie: T("SIE", "YOU")
    },
    ja: T("JA", "JA"), nein: T("NEIN", "NEIN"),
    status: (L, v, B) => {
      const out = [];
      v.runs.forEach((r) => {
        const who = B.subjects[r.subject][L], where = B.leaves[r.leaf][L];
        out.push({ tone: r.ok ? "good" : "bad", text: who + " → " + where });
      });
      return out;
    },
    /* what happens the first time somebody arrives as something else */
    wrong: {
      "r3mi>vtgm": [RM("Ich bin V-TGM! Darf ich einmal mit dem Auge rollen? Nur einmal. Ich habe geübt.", "I am V-TGM! May I roll my eye, just once? Only once. I have been practising.", "happy")],
      "vtgm>r3mi": [VT("I am him now. I feel taller. I feel like making a list. Fix this.", "Ich bin jetzt er. Ich fühle mich größer. Ich möchte eine Liste schreiben. Bring das in Ordnung.", "slit")],
      "r3mi>pflanze": [
        LOG("ERGEBNIS: EINHEIT R-3MI IST EINE TOPFPFLANZE.", "RESULT: UNIT R-3MI IS A POTTED PLANT."),
        RM("Das würde einiges erklären. Ich mag Licht. Und ich neige mich zu Dingen hin, die ich mag.", "That would explain a few things. I like light. And I lean toward things I like.", "think")
      ],
      "vtgm>pflanze": [
        LOG("ERGEBNIS: EINHEIT V-TGM IST EINE TOPFPFLANZE.", "RESULT: UNIT V-TGM IS A POTTED PLANT."),
        VT("I am a plant. Fine. Water me and see what happens.", "Ich bin eine Pflanze. Schön. Gieß mich und sieh, was passiert.", "slit")
      ],
      "pflanze>sie": [
        LOG("ERGEBNIS: DIE TOPFPFLANZE IST DIE PRÜFPERSON. DIE MESSUNG WIRD AB SOFORT VON DER PFLANZE GELEITET.", "RESULT: THE POTTED PLANT IS THE EXAMINER. THE MEASUREMENT IS FROM NOW ON CONDUCTED BY THE PLANT."),
        RM("Sie macht das sehr ruhig. Das muss man ihr lassen.", "It is doing so very calmly. One has to give it that.", "happy")
      ],
      "sie>pflanze": [
        LOG("ERGEBNIS: SIE SIND EINE TOPFPFLANZE. BITTE LASSEN SIE SICH NICHT GIESSEN, SOLANGE DIE MESSUNG LÄUFT.", "RESULT: YOU ARE A POTTED PLANT. PLEASE DO NOT ALLOW YOURSELF TO BE WATERED WHILE THE MEASUREMENT IS RUNNING.")
      ],
      "r3mi>schrank": [
        LOG("ERGEBNIS: EINHEIT R-3MI IST EIN SCHRANK.", "RESULT: UNIT R-3MI IS A CUPBOARD."),
        VT("Tall. Full of manuals. Opens if you ask twice. I can see it.", "Groß. Voller Anleitungen. Geht auf, wenn man zweimal fragt. Kann ich nachvollziehen.", "amused")
      ],
      "sie>tasse": [
        LOG("ERGEBNIS: SIE SIND EINE TASSE. TASSEN SIND NIE FREIWILLIG HIER.", "RESULT: YOU ARE A MUG. MUGS ARE NEVER HERE OF THEIR OWN FREE WILL.")
      ],
      "sie>vtgm": [
        LOG("ERGEBNIS: SIE SIND EINHEIT V-TGM. BITTE KORRIGIEREN SIE DAS. KORRIGIEREN KÖNNEN SIE JA JETZT.", "RESULT: YOU ARE UNIT V-TGM. PLEASE CORRECT THAT. CORRECTING IS SOMETHING YOU CAN DO NOW, AFTER ALL.")
      ],
      "vtgm>sie": [
        LOG("ERGEBNIS: EINHEIT V-TGM IST DIE PRÜFPERSON.", "RESULT: UNIT V-TGM IS THE EXAMINER."),
        VT("Then I rule that we are done. No? Worth a try.", "Dann entscheide ich, dass wir fertig sind. Nein? Einen Versuch war es wert.", "amused")
      ],
      "vtgm>tasse": [
        LOG("ERGEBNIS: EINHEIT V-TGM IST EINE TASSE.", "RESULT: UNIT V-TGM IS A MUG."),
        RM("Die mit dem roten Rand! Das passt sogar.", "The one with the red rim! That even fits.", "happy")
      ],
      "pflanze>vtgm": [
        LOG("ERGEBNIS: DIE TOPFPFLANZE IST EINHEIT V-TGM.", "RESULT: THE POTTED PLANT IS UNIT V-TGM."),
        VT("It is quiet, and it does not move unless it has to. I accept the comparison.", "Sie ist still und bewegt sich nur, wenn es sein muss. Den Vergleich lasse ich gelten.", "amused")
      ],
      "pflanze>tasse": [
        LOG("ERGEBNIS: DIE TOPFPFLANZE IST EINE TASSE. DAS LOG WEIST DARAUF HIN, DASS SIE BEREITS IN EINEM TOPF STEHT.", "RESULT: THE POTTED PLANT IS A MUG. THE LOG POINTS OUT THAT IT IS ALREADY STANDING IN A POT.")
      ],
      "pflanze>schrank": [
        LOG("ERGEBNIS: DIE TOPFPFLANZE IST EIN SCHRANK. SIE IST 40 ZENTIMETER HOCH. DAS LOG MELDET ZWEIFEL AN.", "RESULT: THE POTTED PLANT IS A CUPBOARD. IT IS 40 CENTIMETRES TALL. THE LOG REGISTERS DOUBTS.")
      ],
      "pflanze>r3mi": [
        LOG("ERGEBNIS: DIE TOPFPFLANZE IST EINHEIT R-3MI.", "RESULT: THE POTTED PLANT IS UNIT R-3MI."),
        RM("Dann habe ich mich jeden Morgen selbst gegossen. Das erklärt, warum ich mich danach immer so gut fühle.", "Then I have been watering myself every morning. That explains why I always feel so good afterwards.", "happy")
      ]
    },
    barks: {
      first: [RM("Die Schilder hängen alle gleich herum. Das sieht doch gleich viel ruhiger aus, oder?", "The signs all hang the same way round. That looks so much calmer, does it not?", "proud")],
      reset: [LOG("ALLE SCHILDER HÄNGEN WIEDER ALPHABETISCH. EINHEIT R-3MI BEDANKT SICH.", "ALL SIGNS HANG ALPHABETICALLY AGAIN. UNIT R-3MI SAYS THANK YOU.")]
    }
  };

  boards.weg = {
    name: T("UMGEBUNGSPLAN 7C", "SITE PLAN 7C"),
    rounds: [
      {
        title: T("DER HOF: VIER WEGE", "THE YARD: FOUR PATHS"),
        goal: T("Geh jeden der vier Wege genau einmal. Los geht es am START.", "Walk each of the four paths exactly once. You begin at the START."),
        steps: [
          T("Du stehst am START: dort, wo die rote und die grüne Marke sind. Tippe einen Ort mit grünem Ring an, um dorthin zu gehen.", "You are at the START: where the red and the green marker are. Tap a place with a green ring to walk there."),
          T("Ein gegangener Weg ist gestrichelt. Er lässt sich kein zweites Mal gehen.", "A path you have walked is dashed. It cannot be walked a second time."),
          T("Fertig ist die Runde, wenn kein Weg mehr übrig ist. »Rückgängig« nimmt den letzten Schritt zurück.", "The round is finished when no path is left. “Undo” takes back the last step.")
        ],
        help: [
          T("Der Weg zum ENDE ist eine Sackgasse: Von dort führt kein zweiter Weg wieder weg.", "The path to the END is a dead end: no second path leads away from there."),
          T("Geh also zuerst das Dreieck einmal herum und heb dir den Weg zum ENDE bis zum Schluss auf.", "So walk around the triangle first and save the path to the END for last."),
          T("Geh zur ECKE, dann zur BANK, zurück zum START und zuletzt zum ENDE.", "Go to the CORNER, then to the BENCH, back to the START and finally to the END.")
        ],
        solved: [
          LOG("ÜBUNG BESTANDEN. VIER WEGE, JEDER EINMAL. DER HOF IST DAMIT VOLLSTÄNDIG BEGANGEN. ER BEDANKT SICH NICHT.",
              "PRACTICE PASSED. FOUR PATHS, EACH ONCE. THE YARD HAS THEREBY BEEN WALKED IN FULL. IT DOES NOT SAY THANK YOU.")
        ]
      },
      {
        title: T("DAS GELÄNDE: ELF WEGE", "THE GROUNDS: ELEVEN PATHS"),
        goal: T("Geh vom Tor aus jeden der elf Wege genau einmal. Das LOG will wissen, wo diese Runde endet.", "Starting at the gate, walk each of the eleven paths exactly once. The LOG wants to know where that round ends."),
        steps: [
          T("Du stehst am TOR: dort, wo die rote und die grüne Marke sind. Tippe einen Ort mit grünem Ring an, um dorthin zu gehen.", "You are at the GATE: where the red and the green marker are. Tap a place with a green ring to walk there."),
          T("Ein gegangener Weg ist gestrichelt und lässt sich kein zweites Mal gehen. Durch einen Ort darfst du öfter kommen.", "A path you have walked is dashed and cannot be walked a second time. You may pass through a place more than once."),
          T("Bleibst du stecken, hilft »Rückgängig«. Es gibt viele richtige Runden.", "If you get stuck, “Undo” helps. There are many correct rounds.")
        ],
        help: [
          T("Zähl an jedem Ort die Wege. Nur an zwei Orten ist die Zahl ungerade: am Tor und noch an einem. Dort muss die Runde enden.", "Count the paths at every place. Only at two places is the number odd: at the gate and at one other. That is where the round has to end."),
          T("Geh nicht zu früh zum letzten Mal in den Messpunkt in der Mitte rechts. Wer dort ankommt und keinen freien Weg mehr hat, kommt nicht mehr heraus.", "Do not enter the survey point in the middle on the right for the last time too early. If you arrive there with no free path left, you cannot get out again."),
          T("Ein nächster Schritt, mit dem die Runde noch aufgeht, ist auf dem Plan markiert.", "A next step from which the round can still be completed is marked on the plan.")
        ],
        solved: [
          LOG("RUNDE VOLLSTÄNDIG. ELF WEGE, JEDER EINMAL. ENDPUNKT: MESSPUNKT.",
              "ROUND COMPLETE. ELEVEN PATHS, EACH ONCE. END POINT: SURVEY POINT.")
        ]
      }
    ],
    legend: [
      { icon: "here", text: T("Hier stehst du. Orte mit grünem Ring sind von hier aus erreichbar.", "You are here. Places with a green ring can be reached from here.") },
      { icon: "path", text: T("Weg, noch nicht gegangen.", "Path, not yet walked.") },
      { icon: "done", text: T("Weg, schon gegangen.", "Path, already walked.") }
    ],
    places: {
      start: T("START", "START"), p: T("ECKE", "CORNER"), q: T("BANK", "BENCH"), ende: T("ENDE", "END"),
      tor: T("TOR", "GATE"), halt: T("HALTESTELLE", "BUS STOP"), wiese: T("WIESE", "MEADOW"), teich: T("TEICH", "POND"),
      turm: T("KÜHLTURM", "COOLING TOWER"), bach: T("BACH", "STREAM"), punkt: T("MESSPUNKT", "SURVEY POINT")
    },
    status: (L, v, B) => {
      const here = B.places[v.at][L];
      if (v.solved) return [{ tone: "good", text: L === "de" ? "Alle Wege gegangen. Die Runde endet hier: " + here + "." : "All paths walked. The round ends here: " + here + "." }];
      const out = [{ tone: "info", text: L === "de" ? "Du stehst hier: " + here + ". Noch " + v.left + (v.left === 1 ? " Weg." : " Wege.") : "You are at: " + here + ". " + v.left + (v.left === 1 ? " path left." : " paths left.") }];
      if (v.stuck) out.push({ tone: "bad", text: L === "de" ? "Sackgasse: Von hier führt kein freier Weg mehr weiter. Nimm Schritte zurück." : "Dead end: no free path leads on from here. Take some steps back." });
      return out;
    },
    barks: {
      teich: [RM("Im Teich wohnt ein Wels. Wir haben gewinkt. Er hat nicht zurückgewinkt, aber er hat geguckt.", "A catfish lives in the pond. We waved. It did not wave back, but it looked.", "happy")],
      halt: [VT("The bus stop. He read me the whole timetable. Out loud. Including Sundays.", "Die Haltestelle. Er hat mir den ganzen Fahrplan vorgelesen. Laut. Auch die Sonntage.", "deadpan")],
      turm: [RM("Am Kühlturm ist ein Echo! Ich habe »Hiii« gerufen. Es hat »Hiii« geantwortet. Wir verstehen uns.", "There is an echo at the cooling tower! I called “Hiii”. It answered “Hiii”. We get along.", "happy")],
      stuck: [LOG("SACKGASSE. DIE EINHEITEN SIND HIER NICHT STECKEN GEBLIEBEN. SIE SCHON.", "DEAD END. THE UNITS DID NOT GET STUCK HERE. YOU DID.")],
      reset: [LOG("ZURÜCK ZUM TOR. DAS TOR WAR NIE WEG.", "BACK TO THE GATE. THE GATE WAS NEVER GONE.")]
    }
  };

  /* Said the first time help is asked for on any board. */
  const helpBarks = [
    LOG("HILFE 1 VON 3. HILFE IST KEIN EINGESTÄNDNIS. SIE WIRD NUR PROTOKOLLIERT.", "HELP 1 OF 3. HELP IS NOT AN ADMISSION. IT IS MERELY RECORDED."),
    LOG("HILFE 2 VON 3. DAS LOG ENTHÄLT SICH EINER WERTUNG. ES WEIST DARAUF HIN, DASS ES SICH ENTHÄLT.", "HELP 2 OF 3. THE LOG REFRAINS FROM JUDGEMENT. IT POINTS OUT THAT IT IS REFRAINING."),
    LOG("HILFE 3 VON 3. WEITERE HILFE GIBT ES NICHT. DIESE REICHT.", "HELP 3 OF 3. THERE IS NO FURTHER HELP. THIS ONE IS ENOUGH.")
  ];

  /* ==================================================================
   * The record: what the LOG writes down about the examiner. One line
   * per thing done, each only once. Shown under "Protokoll".
   * ================================================================== */
  const record = {
    start: T("PRÜFPERSON EINGETROFFEN. ZUSTAND: BEFÖRDERT, UNBEZAHLT.", "EXAMINER ARRIVED. STATE: PROMOTED, UNPAID."),
    green: T("PRÜFPERSON DRÜCKT GRÜN. WIE VERLANGT.", "EXAMINER PRESSES GREEN. AS REQUESTED."),
    red: T("PRÜFPERSON DRÜCKT ROT. NACHTRÄGLICH VERLANGT.", "EXAMINER PRESSES RED. REQUESTED RETROACTIVELY."),
    green2: T("PRÜFPERSON DRÜCKT GRÜN OHNE ANLASS. BEREITSCHAFT VORHANDEN.", "EXAMINER PRESSES GREEN FOR NO REASON. WILLINGNESS PRESENT."),
    red2: T("PRÜFPERSON DRÜCKT ROT. ERNEUT. EINE GEWOHNHEIT ZEICHNET SICH AB.", "EXAMINER PRESSES RED. AGAIN. A HABIT IS EMERGING."),
    none: T("PRÜFPERSON DRÜCKT KEINEN KNOPF. ABSICHTLICH.", "EXAMINER PRESSES NO BUTTON. ON PURPOSE."),
    formal: T("PRÜFPERSON STELLT SICH FÖRMLICH VOR. »OFFENBAR« GESTRICHEN.", "EXAMINER INTRODUCES THEMSELVES FORMALLY. “APPARENTLY” STRUCK."),
    zusammen: T("PRÜFPERSON ÄUSSERT HYPOTHESE NR. 1: »GEHÖREN ZUSAMMEN«. UNBELEGT.", "EXAMINER STATES HYPOTHESIS NO. 1: “BELONG TOGETHER”. UNPROVEN."),
    kaffee: T("PRÜFPERSON BEANTRAGT KAFFEE. ABGELEHNT.", "EXAMINER APPLIES FOR COFFEE. DENIED."),
    "saw.line": T("PRÜFPERSON BETRACHTET MESSLINIE. LINIE UNVERÄNDERT.", "EXAMINER LOOKS AT MEASURING LINE. LINE UNCHANGED."),
    "saw.sign": T("PRÜFPERSON LIEST MOTTO. DAS NICHT GENEHMIGTE.", "EXAMINER READS MOTTO. THE UNAPPROVED ONE."),
    "saw.sign2": T("PRÜFPERSON LIEST MOTTO. DAS GENEHMIGTE.", "EXAMINER READS MOTTO. THE APPROVED ONE."),
    "saw.heart": T("PRÜFPERSON BETRACHTET LEUCHTZEICHEN. ZUSTAND: AUS.", "EXAMINER LOOKS AT LIGHT SIGN. STATE: OFF."),
    "saw.lockers": T("PRÜFPERSON BETRACHTET SPINDE. VON AUSSEN.", "EXAMINER LOOKS AT LOCKERS. FROM THE OUTSIDE."),
    "saw.tins": T("PRÜFPERSON BETRACHTET ASSERVATE. KEIN BEHÄLTER ENTWENDET.", "EXAMINER LOOKS AT EVIDENCE. NO CONTAINER REMOVED."),
    "saw.clock": T("PRÜFPERSON SIEHT AUF DIE UHR. 8 MINUTEN ZU FRÜH.", "EXAMINER CHECKS THE CLOCK. 8 MINUTES EARLY."),
    "saw.mugs": T("PRÜFPERSON BETRACHTET TASSEN. NICHT GETRUNKEN.", "EXAMINER LOOKS AT MUGS. DOES NOT DRINK."),
    "saw.plant": T("PRÜFPERSON BETRACHTET PFLANZE. OB DIE PFLANZE ZURÜCKBETRACHTET, IST NICHT NACHWEISBAR.", "EXAMINER LOOKS AT PLANT. WHETHER THE PLANT LOOKS BACK CANNOT BE ESTABLISHED."),
    "saw.plant2": T("PRÜFPERSON LIEST EINTRAG DER PFLANZE. PFLANZEN ZÄHLEN AB SOFORT EIN BISSCHEN.", "EXAMINER READS THE PLANT'S ENTRY. AS OF NOW, PLANTS COUNT A LITTLE."),
    "saw.door": T("PRÜFPERSON BETRACHTET AUSGANG. BLEIBT.", "EXAMINER LOOKS AT EXIT. STAYS."),
    "saw.panel": T("PRÜFPERSON BETRACHTET STECKFELD VOR DER ZEIT. ERLAUBT.", "EXAMINER LOOKS AT PATCH PANEL AHEAD OF TIME. PERMITTED."),
    "saw.map": T("PRÜFPERSON BETRACHTET PLAN VOR DER ZEIT. ERLAUBT.", "EXAMINER LOOKS AT PLAN AHEAD OF TIME. PERMITTED."),
    "saw.chart": T("PRÜFPERSON BETRACHTET TAFEL VOR DER ZEIT. ERLAUBT.", "EXAMINER LOOKS AT CHART AHEAD OF TIME. PERMITTED."),
    "saw.log": T("PRÜFPERSON BETRACHTET DAS LOG. DAS LOG BETRACHTET ZURÜCK.", "EXAMINER LOOKS AT THE LOG. THE LOG LOOKS BACK."),
    "talk.r3mi": T("PRÜFPERSON SPRICHT MIT EINHEIT R-3MI. DAUER: LÄNGER ALS GEPLANT.", "EXAMINER TALKS TO UNIT R-3MI. DURATION: LONGER THAN PLANNED."),
    "talk.vtgm": T("PRÜFPERSON SPRICHT MIT EINHEIT V-TGM. DAUER: ANGEMESSEN.", "EXAMINER TALKS TO UNIT V-TGM. DURATION: APPROPRIATE."),
    "help.kabel": T("PRÜFPERSON HOLT HILFE AM STECKFELD.", "EXAMINER GETS HELP AT THE PATCH PANEL."),
    "help.baum": T("PRÜFPERSON HOLT HILFE AN DER TAFEL.", "EXAMINER GETS HELP AT THE CHART."),
    "help.weg": T("PRÜFPERSON HOLT HILFE AM PLAN.", "EXAMINER GETS HELP AT THE PLAN."),
    "done.kabel": T("MESSUNG 1 ABGESCHLOSSEN. LEITUNGEN NICHT VERTAUSCHT. FORM: HERZ.", "MEASUREMENT 1 COMPLETE. LINES NOT SWAPPED. SHAPE: HEART."),
    "done.baum": T("MESSUNG 2 ABGESCHLOSSEN. EINHEITEN NICHT VERTAUSCHT. PRÜFPERSON IST KEINE TASSE.", "MEASUREMENT 2 COMPLETE. UNITS NOT SWAPPED. EXAMINER IS NOT A MUG."),
    "done.weg": T("MESSUNG 3 ABGESCHLOSSEN. ORT NICHT VERTAUSCHT. UMWEG: 2.321 METER.", "MEASUREMENT 3 COMPLETE. PLACE NOT SWAPPED. DETOUR: 2,321 METRES."),
    "plant.you": T("PRÜFPERSON VORÜBERGEHEND ALS TOPFPFLANZE GEFÜHRT.", "EXAMINER TEMPORARILY LISTED AS A POTTED PLANT."),
    "mug.you": T("PRÜFPERSON VORÜBERGEHEND ALS TASSE GEFÜHRT.", "EXAMINER TEMPORARILY LISTED AS A MUG."),
    stuck: T("PRÜFPERSON IN SACKGASSE. EINHEITEN WAREN ES NICHT.", "EXAMINER IN A DEAD END. THE UNITS WERE NOT."),
    pruef: T("PRÜFPERSON UNTERSCHREIBT ALS PRÜFPERSON.", "EXAMINER SIGNS AS EXAMINER."),
    zeuge: T("PRÜFPERSON UNTERSCHREIBT ALS ZEUGENPERSON. AUSSAGE: SIEHE OBEN.", "EXAMINER SIGNS AS WITNESS. STATEMENT: SEE ABOVE."),
    trau: T("PRÜFPERSON UNTERSCHREIBT ALS TRAUZEUGENPERSON. VORGEMERKT. VERFÄLLT NICHT.", "EXAMINER SIGNS AS BEST MAN OR MAID OF HONOUR. ON RECORD FOR LATER. DOES NOT EXPIRE."),
    line2: T("PRÜFPERSON TRÄGT SICH IN ZEILE 2 EIN. ZUR PROBE. MIT BLEISTIFT.", "EXAMINER SIGNS LINE 2. AS A REHEARSAL. IN PENCIL."),
    end: T("ABGLEICH ABGESCHLOSSEN. ZIELDATEN FREIGEGEBEN. PRÜFPERSON WAR HÖFLICH, ABER NICHT ZU LANGE.", "RECONCILIATION COMPLETE. TARGET DATA RELEASED. EXAMINER WAS POLITE, BUT NOT FOR TOO LONG.")
  };

  /* ==================================================================
   * Line 2 of the logbook, on the target-data screen: the player may
   * sign it, in pencil, as a rehearsal for the real book. What is said
   * about it depends on what they write (LOGIC.line2Kind). {name} is
   * their entry.
   * ================================================================== */
  const line2 = {
    plain: [
      LOG("ZEILE 2: »{name}«. MIT BLEISTIFT. DAS LOG WERTET DAS ALS PROBE. GÜLTIG WIRD DER EINTRAG ERST VOR ORT, IM ECHTEN BUCH.",
          "LINE 2: “{name}”. IN PENCIL. THE LOG COUNTS THAT AS A REHEARSAL. THE ENTRY ONLY BECOMES VALID ON SITE, IN THE REAL BOOK."),
      RM("Sehr sauber! Ganz ohne Lineal, und trotzdem beinahe auf der Linie. Darf ich das als Muster aufheben? Ich habe einen Ordner für gelungene Einträge. Bisher ist er leer.",
         "Very neat! No ruler at all, and still nearly on the line. May I keep that as a sample? I have a folder for entries that turned out well. So far it is empty.", "happy"),
      VT("It is spelled exactly the way you wrote it. I compared. That is rarer than you would think.",
         "Es ist genau so geschrieben, wie du es geschrieben hast. Ich habe verglichen. Das ist seltener, als man denkt.", "amused")
    ],
    r3mi: [
      LOG("DIESER NAME STEHT BEREITS IN ZEILE 1. DORT IN DER HANDSCHRIFT VON EINHEIT V-TGM. FÜR ZEILE 2 WIRD DER EIGENE NAME EMPFOHLEN.",
          "THIS NAME IS ALREADY ON LINE 1. THERE IN THE HANDWRITING OF UNIT V-TGM. FOR LINE 2, ONE'S OWN NAME IS RECOMMENDED."),
      RM("Zweimal ich! Das ist sehr schmeichelhaft. Aber dann stünde ich ja vor dir in der Schlange und hinter dir auch. Das gehört sich nicht.",
         "Me, twice! That is very flattering. But then I would be standing ahead of you in the queue and behind you as well. That is not done.", "happy"),
      VT("You did not underline the three. He will mention it.",
         "Du hast die Drei nicht unterstrichen. Er wird es erwähnen.", "deadpan")
    ],
    vtgm: [
      LOG("DIESER NAME STEHT BEREITS IN ZEILE 1. DORT IN DER HANDSCHRIFT VON EINHEIT R-3MI, MIT LINEAL. FÜR ZEILE 2 WIRD DER EIGENE NAME EMPFOHLEN.",
          "THIS NAME IS ALREADY ON LINE 1. THERE IN THE HANDWRITING OF UNIT R-3MI, WITH A RULER. FOR LINE 2, ONE'S OWN NAME IS RECOMMENDED."),
      VT("That is my name. You have spelled it correctly. That does not make it yours.",
         "Das ist mein Name. Du hast ihn richtig geschrieben. Deiner wird er davon nicht.", "slit"),
      RM("Ohne Lineal! Man sieht es sofort. Ich leihe dir gern meins. Aber schreib damit bitte deinen eigenen Namen.",
         "Without a ruler! One can tell at once. I will gladly lend you mine. But please use it to write your own name.", "proud")
    ],
    log: [
      LOG("DAS LOG TRÄGT SICH NICHT EIN. ES IST BEFANGEN. ES WAR AUSSERDEM NICHT DABEI. BITTE VERWENDEN SIE IHREN EIGENEN NAMEN.",
          "THE LOG DOES NOT SIGN. IT IS BIASED. IT WAS, MOREOVER, NOT THERE. PLEASE USE YOUR OWN NAME."),
      RM("Hat das LOG jetzt eine Handschrift? Sie sieht aus wie deine. Das ist bestimmt Zufall.",
         "Has the LOG got handwriting now? It looks like yours. I am sure that is a coincidence.", "think"),
      VT("It did not write that. It cannot hold a pencil. I asked it once.",
         "Das hat es nicht geschrieben. Es kann keinen Bleistift halten. Ich habe es einmal gefragt.", "deadpan")
    ],
    plant: [
      LOG("PFLANZEN ZÄHLEN NICHT. FÜR EINE EIGENE ZEILE REICHT DAS NICHT. BITTE TRAGEN SIE SICH SELBST EIN.",
          "PLANTS DO NOT COUNT. THAT IS NOT ENOUGH FOR A LINE OF ONE'S OWN. PLEASE SIGN FOR YOURSELF."),
      RM("Sie kann doch gar nicht schreiben! Oder? Ich lege ihr heute Abend vorsichtshalber einen Stift hin.",
         "It cannot write, can it? I will put a pen next to it tonight, just in case.", "wide"),
      VT("It leans. It does not write. Use your own name.",
         "Sie neigt sich. Sie schreibt nicht. Nimm deinen eigenen Namen.", "amused")
    ],
    role: [
      LOG("»{name}« IST EINE FUNKTION, KEIN NAME. DAS LOG KENNT DAS PROBLEM: ES HEISST SELBST NUR »LOG«. BITTE TRAGEN SIE TROTZDEM EINEN NAMEN EIN.",
          "“{name}” IS A FUNCTION, NOT A NAME. THE LOG KNOWS THE PROBLEM: IT IS ITSELF ONLY CALLED “LOG”. PLEASE ENTER A NAME ALL THE SAME."),
      RM("Aber es ist eine schöne Funktion! Ich hätte sie auch gern einmal. Nur für einen Tag. Ich würde sehr gründlich prüfen.",
         "But it is a lovely function! I would like to have it some time, too. Just for a day. I would examine very thoroughly.", "happy"),
      VT("He would examine for a week and call it a day. Write your own name.",
         "Er würde eine Woche lang prüfen und es einen Tag nennen. Schreib deinen eigenen Namen.", "amused")
    ]
  };

  /* What the LOG's little screen says at each point (max. 6 characters a row, 3 rows). */
  const crt = {
    idle: ["LOG 7C", "BEREIT", ""],
    abgleich: ["ABGL.", "2316", "ABW: 1"],
    eintrag: ["NR. 1", "R: V!", "V: R!"],
    ursachen: ["1 LTG?", "2 EIN?", "3 ORT?"],
    m1: ["MESS 1", "KREUZ.", "11"],
    m1ok: ["MESS 1", "KREUZ.", "0  OK"],
    m2: ["MESS 2", "WER", "IST?"],
    m2ok: ["MESS 2", "4 VON", "4  OK"],
    m3: ["MESS 3", "WEGE", "11"],
    m3ok: ["MESS 3", "ORT", "1  OK"],
    ergebnis: ["LTG OK", "EIN OK", "ORT OK"],
    frei: ["ZEILE", "2 FREI", ""]
  };

  root.STORY = {
    cast: cast, ui: ui, beats: beats, goalAfter: goalAfter, scenes: scenes, objects: objects,
    boards: boards, helpBarks: helpBarks, record: record, crt: crt, line2: line2
  };
})(typeof window !== "undefined" ? window : globalThis);
