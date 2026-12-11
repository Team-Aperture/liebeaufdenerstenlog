/* =====================================================================
 * story.js — every word of the game, in German and English.
 *
 * This file is pure data: no drawing and no input. The engine
 * (logic.js) walks it and game.js puts it on screen.
 *
 * SHAPE
 *   scenes[id]   a stable id, the room it plays in, its lines, then what
 *                happens next ({goto}, {choice}, {interaction} or {end}).
 *   asides[key]  short line runs an interaction plays while it stays
 *                open (inspecting an object, restoring a camera ...).
 *   L(who, de, en, extra)  one line. `who` is anlage | r3mi | vtgm | note.
 *
 * LANGUAGE
 *   R-3MI speaks German and V-TGM speaks English, whatever language the
 *   interface is set to; the other language rides underneath as a
 *   subtitle. The facility and the archive notes follow the interface.
 *   So for R-3MI `de` is what he says and `en` the subtitle, and the
 *   other way round for V-TGM.
 *
 * EXTRAS on a line
 *   if:   { sig | cam | note | souvenir | first: value or [values] }
 *         the line only plays on matching routes.
 *   view: changes to what the stage shows. They accumulate through a
 *         scene, so a reload mid-scene lands on the same picture.
 *   set:  { record: n } files a record when the line comes up.
 *   pose: { r3mi: "expr/pose", vtgm: "expr/pose" }
 *   cue:  a one-off sound or animation (printer, erase, fold ...).
 * ===================================================================== */
"use strict";

(function (root) {
  const L = (who, de, en, extra) => Object.assign({ who: who, text: { de: de, en: en } }, extra || {});
  const T = (de, en) => ({ de: de, en: en });

  /* ------------------------------------------------------------------
   * Cast
   * ------------------------------------------------------------------ */
  const cast = {
    anlage: { name: T("ANLAGE", "ANLAGE"), tint: "#7fdcff", system: true },
    r3mi:   { name: T("R-3MI", "R-3MI"), tint: "#5ee88a", host: "r3mi", speaks: "de" },
    vtgm:   { name: T("V-TGM", "V-TGM"), tint: "#ff8278", host: "vtgm", speaks: "en" },
    note:   { name: T("Archiv", "Archive"), tint: "#f0c27a", note: true }
  };

  /* ------------------------------------------------------------------
   * Interface text
   * ------------------------------------------------------------------ */
  const ui = {
    de: {
      cacheName: "Liebe auf den ersten Log",
      cacheNameLines: ["Liebe auf", "den ersten Log"],
      /* Read by the title badge (logo.js). */
      facility: "DIE KALIBRIERUNGSANLAGE",
      facilityTag: "EINRICHTUNG ZUR PRAEZISIONSKALIBRIERUNG",
      sectorTab: "7C",
      motto: "TESTEN. MESSEN. VERLIEBEN.",
      bootLines: [
        "KALIBRIERUNGSANLAGE - KALTSTART",
        "SEKTOR 7C ... ONLINE. WIE IMMER.",
        "ARCHIV 7C ... ENTSTAUBT",
        "DRUCKER ... PAPIER: JA. TONER: VIELLEICHT.",
        "MOBILE EINHEITEN ... R-3MI, V-TGM",
        "EIN VORGANG IST OFFEN. EINER ZU VIEL."
      ],
      sector: "SEKTOR 7C · ARCHIV",
      subtitle: "Zwei Einheiten. Ein Wartungsprotokoll. Ein Feld für eine Unterschrift. Du bist das Archiv.",
      titleNeed: "Rund 20–30 Minuten. Am Ende stehen die Final-Koordinaten.",
      start: "▶ Neues Spiel",
      resume: "▶ Weiterspielen",
      openFile: "▶ Akte öffnen",
      replay: "Akte neu aufrollen",
      legacyOpen: "Koordinaten ansehen",
      legacyNote: "Du hast das Final schon in einer früheren Fassung freigeschaltet. Die Koordinaten bleiben für dich offen. Die neue Geschichte kannst du trotzdem spielen.",
      freshNotice: "Diese Fassung erzählt eine neue Geschichte. Dein angefangener Spielstand aus der alten Fassung bleibt auf diesem Gerät gespeichert, passt aber nicht in die neue Akte. Du fängst deshalb von vorn an.",
      corruptNotice: "Der Spielstand war beschädigt. Eine Sicherung liegt daneben; du beginnst eine neue Akte.",
      noStorage: "Dieses Gerät erlaubt kein Speichern. Du kannst trotzdem spielen, der Fortschritt hält nur bis zum Schließen.",
      ok: "Verstanden",
      lang: "EN", langName: "English",
      sound: "Ton", on: "an", off: "aus",
      restart: "↻",
      restartLabel: "Akte von vorn beginnen",
      confirmReplay: "Die Akte von vorn beginnen? Freigeschaltete Koordinaten bleiben erhalten.",
      confirmReset: "Wirklich ALLES löschen – Fortschritt, Andenken und freigeschaltete Koordinaten?",
      resetAll: "Alles löschen",
      saved: "Fortschritt wird auf diesem Gerät gespeichert",
      offlineReady: "Offline spielbar",
      disclaimer: "Inoffizielles, nicht-kommerzielles Fanprojekt. Nicht mit Geocaching HQ / Groundspeak verbunden. Alle Figuren sind erfunden.",
      skip: "Text sofort zeigen",
      next: "Weiter",
      cont: "Weiter",
      hint: "Antippen, Enter oder Leertaste. Zahlen wählen Antworten.",
      stageLabel: "Bühne",
      /* the file panel */
      fileTitle: "AKTE 7C-0001",
      fileSub: "Wartungsprotokoll · Verantwortliche Einheit: ?",
      fileSubDone: "Wartungsprotokoll · Verantwortliche Einheit: 1",
      opening: "Unterschrift",
      records: ["Der erste gemeinsame Log", "Bitte warten", "Ein Feld für zwei"],
      recordN: "Aufzeichnung",
      filed: "abgelegt",
      open: "offen",
      sigNames: { r3mi: "R-3MI behalten, V-TGM als Zeugin", vtgm: "V-TGM behalten, R-3MI als Zeuge", fold: "Rand umgefaltet" },
      camNames: { his: "Erst Kamera R-3MI", hers: "Erst Kamera V-TGM" },
      noteNames: { shift: "Schichtwechsel", chair: "Defekter Stuhlsensor", picnic: "Unerlaubtes Picknick" },
      souvenirNames: { impression: "Stempelabdruck", paper: "Das Papier", sound: "Ablagegeräusch »Klonk«" },
      counter: "Druckzähler",
      copiesN: (n) => n + (n === 1 ? " Kopie" : " Kopien"),
      tray: "Postausgang",
      trayIdle: "leer",
      trayBlink: "blinkt",
      trayDest: "Empfänger: ▒▒-III",
      trayDone: "3 Belege",
      history: "Frühere Akten",
      /* chapter cards on the stage */
      chapterN: "AUFZEICHNUNG",
      /* reward */
      endingTitle: "FREIGABE",
      coordsLabel: "Final-Koordinaten",
      copy: "Koordinaten kopieren",
      copied: "Kopiert ✓",
      copyFailed: "Kopieren ging nicht – bitte markieren",
      openOsm: "OpenStreetMap",
      openGoogle: "Google Maps",
      openGeo: "In Karten-App öffnen",
      checker: "Lösung prüfen",
      hintLabel: "Hinweis (ROT13, antippen zum Entschlüsseln)",
      checksum: "Quersumme",
      posted: "Listing-Koordinaten",
      distance: "Entfernung vom Listing",
      inspectTray: "Postausgang prüfen",
      trayAria: "Postausgang prüfen – drei Belege",
      receipt: (n, to) => "Beleg " + n + " · An: " + to + " · 1 Kopie",
      unknown: "▒▒▒▒▒▒",
      inspectReceipt: "Beleg 3 ansehen",
      backToFile: "Zurück zur Akte",
      backToTitle: "Zum Titel",
      showAll: "Alle Zeilen zeigen",
      /* interactions */
      inspectPrompt: "Was fällt dir auf dem Foto auf? Antippen oder aus der Liste wählen.",
      inspectDone: "untersucht",
      cameraPrompt: "Welche Kamera zuerst wiederherstellen?",
      camHis: "Kamera R-3MI wiederherstellen",
      camHers: "Kamera V-TGM wiederherstellen",
      camShowHis: "Ansicht: Kamera R-3MI",
      camShowHers: "Ansicht: Kamera V-TGM",
      playPrompt: "Spiel die Nacht Schritt für Schritt ab. Stromkurve und Raumansicht lassen sich umschalten.",
      stepBack: "◀ Schritt zurück",
      stepFwd: "Schritt vor ▶",
      rewind: "⏮ Zurückspulen",
      showRoom: "Raumansicht zeigen",
      showTrace: "Stromkurve zeigen",
      momentOf: (i, n) => "Moment " + i + " von " + n,
      stampPrompt: "Wähle einen Stempel und setz ihn ins Feld. Die Reihenfolge ist egal.",
      stampA: "Stempel V-TGM (rot) nehmen",
      stampB: "Stempel R-3MI (grün) nehmen",
      stampSubs: {
        r3mi: { a: "aus dem Zeugenkästchen", b: "aus der Unterschrift" },
        vtgm: { a: "aus der Unterschrift", b: "aus dem Zeugenkästchen" },
        fold: { a: "durchs Papier gesehen", b: "durchs Papier gesehen" }
      },
      stampHeld: (who) => "In der Hand: Stempel " + who,
      stampNone: "Kein Stempel in der Hand",
      moveLeft: "◀", moveRight: "▶", moveUp: "▲", moveDown: "▼",
      moveLeftL: "Nach links", moveRightL: "Nach rechts", moveUpL: "Nach oben", moveDownL: "Nach unten",
      place: "Hier stempeln",
      undo: "↶ Rückgängig",
      reset: "Zurücksetzen",
      auto: "Automatisch ausrichten",
      position: (x, y) => "Spalte " + x + ", Reihe " + y,
      placedAt: (who, x, y) => "Stempel " + who + " gesetzt: Spalte " + x + ", Reihe " + y,
      stampKeys: "Pfeiltasten bewegen, Enter stempelt, U macht rückgängig.",
      souvenirPrompt: "Welches Andenken kommt in die Akte?"
    },
    en: {
      cacheName: "Love On The First Log",
      cacheNameLines: ["Love On", "The First Log"],
      facility: "DIE KALIBRIERUNGSANLAGE",
      facilityTag: "PRECISION CALIBRATION FACILITY",
      sectorTab: "7C",
      motto: "TESTEN. MESSEN. VERLIEBEN.",
      bootLines: [
        "CALIBRATION FACILITY - COLD START",
        "SECTOR 7C ... ONLINE. AS ALWAYS.",
        "ARCHIVE 7C ... DUSTED OFF",
        "PRINTER ... PAPER: YES. TONER: MAYBE.",
        "MOBILE UNITS ... R-3MI, V-TGM",
        "ONE CASE IS OPEN. ONE TOO MANY."
      ],
      sector: "SECTOR 7C · ARCHIVE",
      subtitle: "Two units. One maintenance log. One field for one signature. You are the archive.",
      titleNeed: "About 20–30 minutes. The final coordinates are waiting at the end.",
      start: "▶ New game",
      resume: "▶ Continue",
      openFile: "▶ Open the file",
      replay: "Reopen the case",
      legacyOpen: "View coordinates",
      legacyNote: "You already unlocked the final in an earlier version. The coordinates stay open for you. You can still play the new story.",
      freshNotice: "This version tells a new story. Your unfinished save from the old version stays stored on this device, but it does not fit the new file, so you start from the beginning.",
      corruptNotice: "The save was damaged. A backup was kept next to it; you are starting a new file.",
      noStorage: "This device does not allow saving. You can still play; progress lasts until you close the page.",
      ok: "Got it",
      lang: "DE", langName: "Deutsch",
      sound: "Sound", on: "on", off: "off",
      restart: "↻",
      restartLabel: "Start the file over",
      confirmReplay: "Start the file over? Unlocked coordinates stay unlocked.",
      confirmReset: "Really erase EVERYTHING – progress, keepsakes and unlocked coordinates?",
      resetAll: "Erase everything",
      saved: "Progress is saved on this device",
      offlineReady: "Playable offline",
      disclaimer: "Unofficial, non-commercial fan project. Not affiliated with Geocaching HQ / Groundspeak. All characters are fictional.",
      skip: "Show full text",
      next: "Next",
      cont: "Continue",
      hint: "Tap, Enter or Space. Number keys pick answers.",
      stageLabel: "Stage",
      fileTitle: "FILE 7C-0001",
      fileSub: "Maintenance log · Responsible unit: ?",
      fileSubDone: "Maintenance log · Responsible unit: 1",
      opening: "Signature",
      records: ["The First Shared Log", "Please Wait", "One Field for Two"],
      recordN: "Recording",
      filed: "filed",
      open: "open",
      sigNames: { r3mi: "Kept R-3MI, V-TGM as witness", vtgm: "Kept V-TGM, R-3MI as witness", fold: "Folded the margin" },
      camNames: { his: "R-3MI's camera first", hers: "V-TGM's camera first" },
      noteNames: { shift: "Shift change", chair: "Defective chair sensor", picnic: "Unauthorized picnic" },
      souvenirNames: { impression: "Stamp impression", paper: "The paper", sound: "Filing sound 'klonk'" },
      counter: "Printer counter",
      copiesN: (n) => n + (n === 1 ? " copy" : " copies"),
      tray: "Outgoing mail",
      trayIdle: "empty",
      trayBlink: "blinking",
      trayDest: "Recipient: ▒▒-III",
      trayDone: "3 receipts",
      history: "Earlier files",
      chapterN: "RECORDING",
      endingTitle: "RELEASED",
      coordsLabel: "Final coordinates",
      copy: "Copy coordinates",
      copied: "Copied ✓",
      copyFailed: "Copy failed – please select the text",
      openOsm: "OpenStreetMap",
      openGoogle: "Google Maps",
      openGeo: "Open in maps app",
      checker: "Check solution",
      hintLabel: "Hint (ROT13, tap to decode)",
      checksum: "Cross-sum",
      posted: "Posted coordinates",
      distance: "Distance from posted",
      inspectTray: "Inspect outgoing mail",
      trayAria: "Inspect outgoing mail – three receipts",
      receipt: (n, to) => "Receipt " + n + " · To: " + to + " · 1 copy",
      unknown: "▒▒▒▒▒▒",
      inspectReceipt: "Inspect receipt 3",
      backToFile: "Back to the file",
      backToTitle: "To the title",
      showAll: "Show all lines",
      inspectPrompt: "What stands out in the photo? Tap it or pick from the list.",
      inspectDone: "examined",
      cameraPrompt: "Which camera should be restored first?",
      camHis: "Restore R-3MI's camera",
      camHers: "Restore V-TGM's camera",
      camShowHis: "View: R-3MI's camera",
      camShowHers: "View: V-TGM's camera",
      playPrompt: "Step through the night. You can switch between the power trace and the room view.",
      stepBack: "◀ Step back",
      stepFwd: "Step forward ▶",
      rewind: "⏮ Rewind",
      showRoom: "Show room view",
      showTrace: "Show power trace",
      momentOf: (i, n) => "Moment " + i + " of " + n,
      stampPrompt: "Pick a stamp and press it into the field. Either order works.",
      stampA: "Take V-TGM's stamp (red)",
      stampB: "Take R-3MI's stamp (green)",
      stampSubs: {
        r3mi: { a: "from the witness box", b: "from the signature" },
        vtgm: { a: "from the signature", b: "from the witness box" },
        fold: { a: "seen through the paper", b: "seen through the paper" }
      },
      stampHeld: (who) => "In hand: " + who + "'s stamp",
      stampNone: "No stamp in hand",
      moveLeft: "◀", moveRight: "▶", moveUp: "▲", moveDown: "▼",
      moveLeftL: "Move left", moveRightL: "Move right", moveUpL: "Move up", moveDownL: "Move down",
      place: "Stamp here",
      undo: "↶ Undo",
      reset: "Reset",
      auto: "Align automatically",
      position: (x, y) => "Column " + x + ", row " + y,
      placedAt: (who, x, y) => who + "'s stamp placed: column " + x + ", row " + y,
      stampKeys: "Arrow keys move, Enter stamps, U undoes.",
      souvenirPrompt: "Which keepsake goes into the file?"
    }
  };

  /* ------------------------------------------------------------------
   * Scenes
   * ------------------------------------------------------------------ */
  const scenes = {

    /* ---------------- Opening: one line, two signatures ---------------- */
    "o.print": {
      room: "archive", music: "archive", chapter: 0,
      lines: [
        L("anlage", "Archiv Sektor 7C. Vorgang 7C-0001 wird wieder aufgenommen.",
          "Archive, Sector 7C. Reopening case 7C-0001.", { cue: "printer", view: { printing: 1 } }),
        L("anlage", "Gegenstand: ein Wartungsprotokoll. Im Feld »Verantwortliche Einheit« stehen zwei Unterschriften.",
          "Subject: one maintenance log. The field 'Responsible unit' holds two signatures.", { view: { paper: 1, printing: 0 }, cue: "paper" }),
        L("anlage", "Das Feld ist für eine Unterschrift ausgelegt. Bitte entfernen Sie die überflüssige Unterschrift.",
          "The field is rated for one signature. Please remove the redundant signature."),
        L("r3mi", "Ach so. Dann nimm meine.", "Oh, right. Then take mine.",
          { pose: { r3mi: "happy/present" } }),
        L("vtgm", "Nimm meine.", "Take mine.", { pose: { vtgm: "neutral/point" } }),
        L("anlage", "Der Vorgang hat jetzt keine verantwortliche Einheit.",
          "The case now has no responsible unit.", { view: { resp: 0 }, cue: "relay" }),
        L("vtgm", "Das ging schnell.", "That was quick.", { pose: { vtgm: "suspicious/crossed", r3mi: "panic/panic" } }),
        L("anlage", "Archivar. Bitte entscheiden Sie.", "Archivist. Please decide.",
          { view: { resp: 2 }, pose: { r3mi: "curious/think", vtgm: "curious/idle" } })
      ],
      then: {
        choice: "sig",
        prompt: T("Eine Unterschrift muss weg. Oder?", "One signature has to go. Or does it?"),
        options: [
          { id: "r3mi", label: T("R-3MIs Unterschrift behalten", "Keep R-3MI's signature"),
            sub: T("V-TGMs wird wegradiert.", "V-TGM's gets erased."), next: "o.keepR" },
          { id: "vtgm", label: T("V-TGMs Unterschrift behalten", "Keep V-TGM's signature"),
            sub: T("R-3MIs wird wegradiert.", "R-3MI's gets erased."), next: "o.keepV" },
          { id: "fold", label: T("Den Rand umfalten", "Fold the margin over"),
            sub: T("Keine wird wegradiert. Formal korrekt.", "Nobody gets erased. Technically correct."), next: "o.fold" }
        ]
      }
    },

    "o.keepR": {
      room: "archive", music: "archive", chapter: 0, view: { paper: 1, resp: 1 },
      lines: [
        L("note", "[Der Radiergummi arbeitet. V-TGMs Unterschrift verschwindet Strich für Strich.]",
          "[The eraser goes to work. V-TGM's signature disappears stroke by stroke.]", { cue: "erase" }),
        L("anlage", "Unterschrift V-TGM entfernt. Verantwortliche Einheiten: eine. Vorbildlich.",
          "Signature V-TGM removed. Responsible units: one. Exemplary."),
        L("vtgm", "Super. Ich stell mich dann hier hin. Wegradiert.",
          "Great. I'll just stand over here. Erased.", { pose: { vtgm: "annoyed/crossed", r3mi: "sad/idle" } }),
        L("r3mi", "Moment. Da ist noch was.", "Wait. Something's left.", { pose: { r3mi: "curious/point" } }),
        L("note", "[Unter den Radierkrümeln bleibt ein roter Abdruck zurück. Im Kästchen »Zeuge«.]",
          "[Under the eraser crumbs, a red imprint remains. In the box marked 'Witness'.]", { view: { witness: 1 }, cue: "stamp" }),
        L("anlage", "Die Einheit V-TGM wird als Zeugin geführt. Zeugen sind nicht verantwortlich. Zeugen sind anwesend.",
          "Unit V-TGM is listed as witness. Witnesses are not responsible. Witnesses are present."),
        L("vtgm", "Anwesend. Ich hab den Eimer gehalten.", "Present. I was holding the bucket.",
          { pose: { vtgm: "neutral/hips" } }),
        L("r3mi", "Sie hat den Eimer sehr gut gehalten. Fürs Protokoll.",
          "She held the bucket very well. For the record.", { pose: { r3mi: "happy/present" } })
      ],
      then: { goto: "o.review" }
    },

    "o.keepV": {
      room: "archive", music: "archive", chapter: 0, view: { paper: 1, resp: 1 },
      lines: [
        L("note", "[Der Radiergummi arbeitet. R-3MIs Unterschrift verschwindet. Sie hatte sehr viele Schnörkel.]",
          "[The eraser goes to work. R-3MI's signature disappears. It had a lot of flourishes.]", { cue: "erase" }),
        L("anlage", "Unterschrift R-3MI entfernt. Verantwortliche Einheiten: eine. Vorbildlich.",
          "Signature R-3MI removed. Responsible units: one. Exemplary."),
        L("r3mi", "Kein Problem. Wirklich. Ich war ja nur … da. Mit dem Werkzeug.",
          "No problem. Really. I was only … there. With the tools.", { pose: { r3mi: "sad/slump", vtgm: "curious/idle" } }),
        L("vtgm", "Schau mal. Unten in der Ecke.", "Look. Bottom corner.", { pose: { vtgm: "neutral/point" } }),
        L("note", "[Ein grüner Abdruck hat überlebt. Im Kästchen »Zeuge«.]",
          "[A green imprint survived. In the box marked 'Witness'.]", { view: { witness: 1 }, cue: "stamp" }),
        L("anlage", "Die Einheit R-3MI wird als Zeuge geführt. Zeugen sind nicht verantwortlich. Zeugen sind anwesend.",
          "Unit R-3MI is listed as witness. Witnesses are not responsible. Witnesses are present."),
        L("r3mi", "Zeuge! Ich hab noch nie etwas bezeugt. Muss ich dafür was unterschreiben?",
          "A witness! I've never witnessed anything. Do I have to sign something for that?", { pose: { r3mi: "proud/cheer" } }),
        L("vtgm", "Bitte nicht.", "Please don't.", { pose: { vtgm: "annoyed/crossed" } })
      ],
      then: { goto: "o.review" }
    },

    "o.fold": {
      room: "archive", music: "archive", chapter: 0, view: { paper: 1, resp: 0 },
      lines: [
        L("note", "[Du faltest den Rand nach hinten. Beide Unterschriften verschwinden unter dem Knick.]",
          "[You fold the margin back. Both signatures vanish under the crease.]", { cue: "fold", view: { fold: 1 } }),
        L("anlage", "Im Feld ist keine Unterschrift mehr sichtbar. Das ist formal korrekt. Ich bin beeindruckt. Das wird nicht protokolliert.",
          "No signature is visible in the field. This is formally correct. I am impressed. This will not be logged."),
        L("r3mi", "Auf der Rückseite ist was. Ein alter Stempel. Ein Kreis.",
          "There's something on the back. An old stamp. A circle.", { view: { oldStamp: 1 }, pose: { r3mi: "curious/point" } }),
        L("vtgm", "Der ist älter als wir beide. Jemand hatte genau dieses Problem schon mal.",
          "That's older than both of us. Somebody had this exact problem before.", { pose: { vtgm: "curious/think" } }),
        L("anlage", "Der Stempel ist in der Datenbank nicht verzeichnet. Er existiert daher nicht.",
          "The stamp is not listed in the database. It therefore does not exist."),
        L("r3mi", "Ich kann ihn aber sehen.", "But I can see it."),
        L("anlage", "Das ist Ihre Angelegenheit.", "That is your business.", { pose: { r3mi: "neutral/idle", vtgm: "happy/idle" } })
      ],
      then: { goto: "o.review" }
    },

    "o.review": {
      room: "archive", music: "archive", chapter: 0, view: { paper: 0 },
      lines: [
        L("anlage", "Zur Klärung der Verantwortung werden drei Aufzeichnungen geprüft.",
          "To settle responsibility, three recordings will be reviewed."),
        L("vtgm", "Drei? Es war ein Rohr.", "Three? It was one pipe.", { pose: { vtgm: "suspicious/hips" } }),
        L("anlage", "Aufzeichnung 1. Bitte werden Sie nicht nass.",
          "Recording 1. Please do not get wet.", { pose: { r3mi: "neutral/idle", vtgm: "neutral/idle" } })
      ],
      then: { goto: "m1.photo" }
    },

    /* ---------------- Recording 1: The First Shared Log ---------------- */
    "m1.photo": {
      room: "leak", music: "rain", chapter: 1, view: { card: 1 },
      lines: [
        L("note", "Aufzeichnung 1 · »Der erste gemeinsame Log«", "Recording 1 · 'The First Shared Log'", { cue: "card" }),
        L("anlage", "Zustand der Aufzeichnung: wasserbeschädigt. Erhalten ist ein Foto.",
          "Condition of the recording: water-damaged. One photograph survives.", { view: { card: 0 } }),
        L("anlage", "Laut Datenbank hat eine Einheit ein Rohrleck repariert. Die andere Einheit war »anwesend«.",
          "According to the database, one unit repaired a pipe leak. The other unit was 'present'."),
        L("vtgm", "Wir sind beide auf dem Foto. Im Regen. Neben einer völlig trockenen Stelle.",
          "We're both in the photo. In the rain. Next to a perfectly dry spot.", { pose: { vtgm: "curious/point" } }),
        L("r3mi", "Wir standen nicht im Trockenen. Warum standen wir nicht im Trockenen?",
          "We weren't standing in the dry. Why weren't we standing in the dry?", { pose: { r3mi: "curious/think" } }),
        L("anlage", "Bitte untersuchen Sie das Foto.", "Please examine the photograph.")
      ],
      then: { interaction: "inspect", next: "m1.camera" }
    },

    "m1.camera": {
      room: "leak", music: "rain", chapter: 1, view: { camera: 1 },
      lines: [
        L("anlage", "Zwei Kameras haben den Vorfall aufgezeichnet. Beide Speicher sind beschädigt.",
          "Two cameras recorded the incident. Both memories are damaged.", { cue: "relay" }),
        L("anlage", "Die Wiederherstellung dauert. Welche Kamera zuerst?",
          "Restoration takes time. Which camera first?")
      ],
      then: { interaction: "camera", next: "m1.filed" }
    },

    "m1.filed": {
      room: "archive", music: "archive", chapter: 1, view: { paper: 0 },
      lines: [
        L("r3mi", "Jetzt versteh ich den trockenen Fleck. Da lag meine Anleitung. Und da war ihre Ladebuchse.",
          "Now I get the dry spot. That's where my instructions were. And her charging port.", { if: { first: "his" }, pose: { r3mi: "curious/think" } }),
        L("r3mi", "Wir standen beide im Regen. Damit die Sachen vom anderen es nicht mussten.",
          "We both stood in the rain. So the other one's things didn't have to.", { if: { first: "his" }, pose: { r3mi: "happy/idle" } }),
        L("vtgm", "Das ist also der trockene Fleck. Seine Anleitung, meine Ladebuchse. Keiner von uns stand drin.",
          "So that's the dry spot. His instructions, my charging port. Neither of us stood in it.", { if: { first: "hers" }, pose: { vtgm: "curious/think" } }),
        L("vtgm", "Wir standen beide im Regen, damit die Sachen vom anderen es nicht mussten.",
          "We both stood in the rain so the other one's stuff didn't have to.", { if: { first: "hers" }, pose: { vtgm: "happy/idle" } }),
        L("note", "Die Reparatur dauerte vier Minuten. Die Einigung darüber, wem die Ehre gebührt, dauerte erheblich länger.",
          "The repair took four minutes. Agreeing on who deserved credit took considerably longer."),
        L("anlage", "Aufzeichnung 1 abgelegt.", "Recording 1 filed.", { set: { record: 1 }, cue: "file" }),
        L("note", "[Am Postausgang blinkt ein kleines Lämpchen.]", "[A small lamp blinks on the outgoing-mail tray.]",
          { view: { tray: "blink" }, cue: "relay" }),
        L("vtgm", "Für wen ist das?", "Who's that for?", { pose: { vtgm: "suspicious/point" } }),
        L("anlage", "Diese Information ist nicht vorgesehen.", "That information is not provided for."),
        L("anlage", "Aufzeichnung 2.", "Recording 2.", { pose: { vtgm: "neutral/idle", r3mi: "neutral/idle" } })
      ],
      then: { goto: "m2.intro" }
    },

    /* ---------------- Recording 2: Please Wait ---------------- */
    "m2.intro": {
      room: "charge", music: "wait", chapter: 2, view: { card: 2, moment: 0, mode: "trace" },
      lines: [
        L("note", "Aufzeichnung 2 · »Bitte warten«", "Recording 2 · 'Please Wait'", { cue: "card" }),
        L("anlage", "Raum 7C-14. Ladestation für zwei Einheiten. Funktionierende Steckdosen: eine.",
          "Room 7C-14. Charging station for two units. Working outlets: one.", { view: { card: 0 } }),
        L("anlage", "Laut Protokoll blieben beide Einheiten die ganze Nacht voll einsatzbereit. Beleg: diese Grafik.",
          "According to the log, both units remained fully operational all night. Evidence: this graph."),
        L("r3mi", "Eine sehr ordentliche Grafik.", "A very tidy graph.", { pose: { r3mi: "happy/idle" } }),
        L("vtgm", "Verdächtig ordentlich. An dieser Nacht war nichts ordentlich.",
          "Suspiciously tidy. Nothing about that night was tidy.", { pose: { vtgm: "suspicious/crossed" } }),
        L("anlage", "Bitte spielen Sie die Aufzeichnung ab.", "Please play back the recording.",
          { pose: { vtgm: "neutral/idle", r3mi: "neutral/idle" } })
      ],
      then: { interaction: "playback", next: "m2.annotate" }
    },

    "m2.annotate": {
      room: "charge", music: "wait", chapter: 2, view: { moment: 2, mode: "room" },
      lines: [
        L("anlage", "Bitte annotieren Sie den Vorfall. Die Annotation wird Teil der Akte.",
          "Please annotate the incident. The annotation becomes part of the file.")
      ],
      then: {
        choice: "note",
        prompt: T("Wie steht es in der Akte?", "How does it go in the file?"),
        options: [
          { id: "shift", label: T("Schichtwechsel", "Shift change"),
            sub: T("Ganz offiziell abgewechselt.", "Officially taking turns."), next: "m2.shift" },
          { id: "chair", label: T("Defekter Stuhlsensor", "Defective chair sensor"),
            sub: T("Der Stuhl ist schuld.", "Blame the chair."), next: "m2.chair" },
          { id: "picnic", label: T("Unerlaubtes Picknick", "Unauthorized picnic"),
            sub: T("Ohne Essen. Trotzdem.", "No food. Still."), next: "m2.picnic" }
        ]
      }
    },

    "m2.shift": {
      room: "charge", music: "wait", chapter: 2, view: { moment: 2, mode: "room" },
      lines: [
        L("note", "[An der Wand erscheint eine Stempeluhr. Sie hat schon auf dich gewartet.]",
          "[A time clock appears on the wall. It has been expecting you.]", { view: { clock: 1 }, cue: "stamp" }),
        L("anlage", "Schichtwechsel eingetragen. Ein Schichtplan wird erstellt. Rückwirkend.",
          "Shift change entered. A shift schedule is being created. Retroactively."),
        L("r3mi", "Ein Schichtplan! Mit Farben?", "A shift schedule! With colours?", { pose: { r3mi: "proud/cheer" } }),
        L("anlage", "Mit einer Farbe.", "With one colour.", { pose: { r3mi: "neutral/idle" } }),
        L("vtgm", "Wir haben also nach Plan getauscht. Wir wussten nur nicht, dass es einen gab.",
          "So we swapped chairs on schedule. We just didn't know there was one.", { pose: { vtgm: "happy/hips" } })
      ],
      then: { goto: "m2.quiet" }
    },

    "m2.chair": {
      room: "charge", music: "wait", chapter: 2, view: { moment: 2, mode: "room" },
      lines: [
        L("note", "[Am linken Stuhl hängt plötzlich ein Anhänger: DEFEKT.]",
          "[A tag suddenly hangs from the left chair: DEFECTIVE.]", { view: { tag: 1 }, cue: "paper" }),
        L("anlage", "Stuhlsensor als defekt gemeldet. Der Sensor meldet: »Ich bin nicht defekt.« Damit ist der Defekt bestätigt.",
          "Chair sensor reported as defective. The sensor reports: 'I am not defective.' This confirms the defect."),
        L("vtgm", "Der Stuhl ist der Einzige in diesem Raum, der nichts falsch gemacht hat.",
          "The chair is the only one in this room who did nothing wrong.", { pose: { vtgm: "annoyed/crossed" } }),
        L("r3mi", "Ich hab mich bei ihm entschuldigt. Er hat es gut aufgenommen.",
          "I apologised to it. It took it well.", { pose: { r3mi: "sad/present" } })
      ],
      then: { goto: "m2.quiet" }
    },

    "m2.picnic": {
      room: "charge", music: "wait", chapter: 2, view: { moment: 2, mode: "room" },
      lines: [
        L("note", "[Auf dem Boden liegt jetzt eine karierte Decke. Darauf eine Thermoskanne mit dem Aufkleber »MYSTI«.]",
          "[A checked blanket now lies on the floor. On it, a thermos with a sticker that says 'MYSTI'.]", { view: { blanket: 1 }, cue: "paper" }),
        L("anlage", "Unerlaubtes Picknick registriert. Lebensmittel wurden nicht festgestellt. Das Picknick war somit besonders unerlaubt.",
          "Unauthorized picnic registered. No food was detected. The picnic was therefore especially unauthorized."),
        L("vtgm", "Wir essen nicht.", "We don't eat.", { pose: { vtgm: "suspicious/crossed" } }),
        L("r3mi", "Wir hätten aber gekonnt. Rein theoretisch. Mit Decke.",
          "But we could have. Theoretically. With a blanket.", { pose: { r3mi: "happy/present" } }),
        L("anlage", "Für künftige Picknicks wird ein Klapptisch angefordert.",
          "A folding table has been requested for future picnics.")
      ],
      then: { goto: "m2.quiet" }
    },

    "m2.quiet": {
      room: "charge", music: "wait", chapter: 2, view: { moment: 2, mode: "room", quiet: 1 },
      lines: [
        L("note", "[05:52. Ein Kabel. Zwei Einheiten. Das letzte Bild der Aufzeichnung.]",
          "[05:52. One cable. Two units. The last frame of the recording.]", { pose: { r3mi: "neutral/idle", vtgm: "neutral/idle" } }),
        L("r3mi", "Du kannst ruhig schon fahren. Ich brauch noch acht Minuten.",
          "You can go ahead. I need another eight minutes."),
        L("vtgm", "Ich weiß.", "I know."),
        L("note", "[Sie klappt den zweiten Sitz aus.]", "[She unfolds the second seat.]", { view: { seat: 1 }, cue: "relay" }),
        L("anlage", "Aufzeichnung 2 abgelegt.", "Recording 2 filed.", { set: { record: 2 }, cue: "file" }),
        L("note", "[Am Postausgang erscheint ein Empfängerfeld: »AN: ▒▒-III«.]",
          "[A recipient field appears on the outgoing-mail tray: 'TO: ▒▒-III'.]", { view: { tray: "dest" }, cue: "relay" }),
        L("r3mi", "Kennst du die Adresse?", "Do you know that address?", { pose: { r3mi: "curious/point" } }),
        L("vtgm", "Nein. Und du hast jede Adresse in diesem Sektor sortiert.",
          "No. And you sorted every address in this sector.", { pose: { vtgm: "suspicious/idle" } }),
        L("r3mi", "Alphabetisch und nach Lieblingsfarbe. Die ist nicht dabei.",
          "Alphabetically and by favourite colour. That one isn't there.", { pose: { r3mi: "curious/think" } }),
        L("note", "[Das Feld wird wieder leer.]", "[The field goes blank again.]", { view: { tray: "blink" } }),
        L("anlage", "Aufzeichnung 3.", "Recording 3.", { pose: { r3mi: "neutral/idle", vtgm: "neutral/idle" } })
      ],
      then: { goto: "m3.form" }
    },

    /* ---------------- Recording 3: One Field for Two ---------------- */
    "m3.form": {
      room: "form", music: "form", chapter: 3, view: { card: 3 },
      lines: [
        L("note", "Aufzeichnung 3 · »Ein Feld für zwei«", "Recording 3 · 'One Field for Two'", { cue: "card" }),
        L("anlage", "Aufzeichnung 3 ist keine Aufzeichnung. Es ist das Formular.",
          "Recording 3 is not a recording. It is the form.", { view: { card: 0 } }),

        L("r3mi", "Da ist meine Unterschrift. Und da unten, ganz klein: Zeugin V-TGM.",
          "There's my signature. And down there, very small: witness V-TGM.", { if: { sig: "r3mi" }, pose: { r3mi: "happy/point" } }),
        L("vtgm", "Klein. Aber rechtlich anwesend.", "Small. But legally present.", { if: { sig: "r3mi" }, pose: { vtgm: "neutral/hips" } }),

        L("vtgm", "Meine Unterschrift. Und in der Ecke, sehr ordentlich: Zeuge R-3MI.",
          "My signature. And in the corner, very neat: witness R-3MI.", { if: { sig: "vtgm" }, pose: { vtgm: "happy/point" } }),
        L("r3mi", "Ich habe sehr gründlich bezeugt.", "I witnessed very thoroughly.", { if: { sig: "vtgm" }, pose: { r3mi: "proud/present" } }),

        L("r3mi", "Der Rand ist noch umgefaltet. Und der alte Kreis scheint durch.",
          "The margin's still folded. And the old circle shows through.", { if: { sig: "fold" }, pose: { r3mi: "curious/point" } }),
        L("vtgm", "Halt es gegen das Licht.", "Hold it up to the light.", { if: { sig: "fold" }, view: { light: 1 }, cue: "relay" }),
        L("note", "[Gegen das Licht liegen beide Unterschriften genau im alten Kreis. Links rot, rechts grün.]",
          "[Against the light, both signatures sit exactly inside the old circle. Red on the left, green on the right.]", { if: { sig: "fold" } }),
        L("anlage", "Gegenlicht ist im Verfahren nicht vorgesehen.", "Backlighting is not provided for in this procedure.",
          { if: { sig: "fold" }, view: { light: 0 } }),

        L("r3mi", "Laut Schichtplan sind wir gerade beide dran.", "According to the schedule, it's both our turns right now.",
          { if: { note: "shift" }, pose: { r3mi: "happy/point" } }),
        L("vtgm", "Das erste Mal, dass der Plan stimmt.", "First time that schedule's been right.", { if: { note: "shift" } }),
        L("vtgm", "Der Stuhl hat seinen Anhänger behalten. Er trägt ihn mit Würde.",
          "The chair kept its tag. It wears it with dignity.", { if: { note: "chair" }, pose: { vtgm: "neutral/point" } }),
        L("r3mi", "Ich hab ihm einen Platz am Fenster besorgt.", "I got it a window seat.", { if: { note: "chair" } }),
        L("anlage", "Der angeforderte Klapptisch ist eingetroffen. Lieferzeit: eine Aufzeichnung.",
          "The requested folding table has arrived. Delivery time: one recording.", { if: { note: "picnic" }, cue: "relay" }),
        L("r3mi", "Er ist sehr klein.", "It's very small.", { if: { note: "picnic" }, pose: { r3mi: "curious/idle" } }),
        L("vtgm", "Er hat genau Formulargröße.", "It's exactly the size of a form.", { if: { note: "picnic" } }),

        L("anlage", "Das Feld »Verantwortliche Einheit« fasst eine Unterschrift.",
          "The field 'Responsible unit' holds one signature.", { pose: { r3mi: "neutral/idle", vtgm: "neutral/idle" } }),
        L("vtgm", "Dann machen wir aus zwei eine.", "Then we make one out of two.", { pose: { vtgm: "neutral/point" } }),
        L("r3mi", "Zwei Stempel, ein Feld. Ich hab schon eine Anleitung geschrieben.",
          "Two stamps, one field. I've already written instructions.", { pose: { r3mi: "proud/present" } }),
        L("vtgm", "Wie viele Schritte?", "How many steps?", { pose: { vtgm: "suspicious/idle" } }),
        L("r3mi", "Vierzehn.", "Fourteen."),
        L("vtgm", "Gib mir den Stempel.", "Give me the stamp.", { pose: { vtgm: "neutral/hips", r3mi: "happy/idle" } })
      ],
      then: { interaction: "stamps", next: "m3.souvenir" }
    },

    "m3.souvenir": {
      room: "form", music: "form", chapter: 3, view: { joint: 1, sign: 1 },
      lines: [
        L("anlage", "Für die Akte wird ein Andenken archiviert. Bitte wählen Sie das Format.",
          "A keepsake will be archived with the file. Please choose the format.")
      ],
      then: {
        choice: "souvenir",
        prompt: T("Was kommt in die Akte?", "What goes into the file?"),
        options: [
          { id: "impression", label: T("Der Stempelabdruck", "The stamp impression"), next: "m3.s.imp" },
          { id: "paper", label: T("Das Papier", "The paper"), next: "m3.s.paper" },
          { id: "sound", label: T("Das Ablagegeräusch", "The filing sound"), next: "m3.s.sound" }
        ]
      }
    },

    "m3.s.imp": {
      room: "form", music: "form", chapter: 3, view: { joint: 1, sign: 1 },
      lines: [
        L("anlage", "Stempelabdruck archiviert. Er ist noch feucht. Bitte nicht pusten.",
          "Stamp impression archived. It is still wet. Please do not blow on it.", { cue: "stamp" }),
        L("note", "[R-3MI pustet.]", "[R-3MI blows on it.]", { pose: { r3mi: "happy/present" } }),
        L("vtgm", "Darauf hat er den ganzen Tag gewartet.", "He's been waiting all day to do that.", { pose: { vtgm: "happy/hips" } })
      ],
      then: { goto: "m3.copies" }
    },

    "m3.s.paper": {
      room: "form", music: "form", chapter: 3, view: { joint: 1, sign: 1 },
      lines: [
        L("anlage", "Papier archiviert. Mit Knick. Der Knick wird mitarchiviert.",
          "Paper archived. With crease. The crease is archived as well.", { if: { sig: "fold" }, cue: "paper" }),
        L("anlage", "Papier archiviert. Mit Radierkrümeln. Die Krümel werden mitarchiviert.",
          "Paper archived. With eraser crumbs. The crumbs are archived as well.", { if: { sig: ["r3mi", "vtgm"] }, cue: "paper" }),
        L("r3mi", "Ich hätte es auch gerahmt.", "I'd have framed it, too.", { pose: { r3mi: "happy/idle" } }),
        L("vtgm", "Wissen wir.", "We know.", { pose: { vtgm: "happy/idle" } })
      ],
      then: { goto: "m3.copies" }
    },

    "m3.s.sound": {
      room: "form", music: "form", chapter: 3, view: { joint: 1, sign: 1 },
      lines: [
        L("note", "[Klonk.]", "[Klonk.]", { cue: "file" }),
        L("anlage", "Ablagegeräusch archiviert: »Klonk«. Dauer: 0,4 Sekunden.",
          "Filing sound archived: 'klonk'. Duration: 0.4 seconds."),
        L("vtgm", "Das war ein gutes Klonk.", "That was a good klonk.", { pose: { vtgm: "happy/idle" } }),
        L("r3mi", "Das Klonk des Jahres.", "Klonk of the year.", { pose: { r3mi: "proud/cheer" } })
      ],
      then: { goto: "m3.copies" }
    },

    "m3.copies": {
      room: "archive", music: "archive", chapter: 3, view: { paper: 0, counter: 0 },
      lines: [
        L("anlage", "Es werden zwei Kopien erstellt. Eine pro Einheit.",
          "Two copies will be made. One per unit.", { cue: "copies", view: { copies: 1, counter: 2 }, pose: { r3mi: "neutral/idle", vtgm: "neutral/idle" } }),
        L("note", "[Beide schieben dem anderen ihre Kopie hin. Gleichzeitig. Eine Pause.]",
          "[Each slides their copy to the other. At the same time. A pause.]", { view: { slide: 1 }, cue: "paper", pose: { r3mi: "neutral/present", vtgm: "neutral/present" } }),

        L("r3mi", "Nimm du die. Da steht dein Name drauf. Als Zeugin.",
          "You take that one. Your name's on it. As witness.", { if: { sig: "r3mi" } }),
        L("vtgm", "Auf deiner steht mein Name auch. Nur kleiner.",
          "Yours has my name on it too. Just smaller.", { if: { sig: "r3mi" }, pose: { vtgm: "happy/present" } }),

        L("vtgm", "Nimm sie. Dein Name steht drauf. Unten in der Ecke.",
          "Take it. Your name's on it. Bottom corner.", { if: { sig: "vtgm" } }),
        L("r3mi", "Auf deiner auch. Ich hab nachgesehen. Zweimal.",
          "It's on yours too. I checked. Twice.", { if: { sig: "vtgm" }, pose: { r3mi: "happy/present" } }),

        L("r3mi", "Deine Falte ist schöner.", "Your crease is nicer.", { if: { sig: "fold" } }),
        L("vtgm", "Sie sind identisch.", "They're identical.", { if: { sig: "fold" } }),
        L("r3mi", "Eben.", "Exactly.", { if: { sig: "fold" }, pose: { r3mi: "happy/present" } }),

        L("note", "[Sie tauschen. Jede Einheit hält jetzt die Kopie der anderen. Die Kopien sind gleich.]",
          "[They swap. Each unit now holds the other's copy. The copies are the same.]", { view: { slide: 2 }, cue: "paper", pose: { r3mi: "happy/idle", vtgm: "happy/idle" } }),
        L("anlage", "Anzahl der verantwortlichen Einheiten — 1.", "Number of responsible units — 1.", { cue: "relay" }),
        L("r3mi", "Das lassen wir jetzt so, oder?", "We're leaving it like that, right?", { pose: { r3mi: "curious/idle" } }),
        L("vtgm", "Fass nichts an.", "Don't touch anything.", { pose: { vtgm: "neutral/crossed" } }),
        L("anlage", "Aufzeichnung 3 abgelegt.", "Recording 3 filed.", { set: { record: 3 }, cue: "file" }),
        L("note", "[Auf dem allerersten Formular steht jetzt im Feld »Verantwortliche Einheit« ein einziges Zeichen. Zwei Hände, die sich treffen.]",
          "[On the very first form, the field 'Responsible unit' now holds a single mark. Two hands meeting.]", { view: { paper: 1, joint: 1, slide: 0, copies: 0 }, cue: "paper" }),
        L("note", "[Der Druckerzähler zeigt: 3 Kopien.]", "[The printer counter reads: 3 copies.]",
          { view: { paper: 0, counter: 3 }, cue: "relay" }),
        L("vtgm", "Wir haben zwei gemacht.", "We made two.", { pose: { vtgm: "suspicious/point" } }),
        L("r3mi", "Der Zähler hat sich verzählt. Kommt vor. Bei Zählern.",
          "The counter miscounted. It happens. To counters.", { pose: { r3mi: "neutral/think" } })
      ],
      then: { goto: "end" }
    },

    /* ---------------- Ending ---------------- */
    "end": {
      room: "archive", music: "final", chapter: 4, view: { paper: 0, counter: 3, joint: 1, tray: "blink" },
      lines: [
        L("anlage", "Vorgang 7C-0001 abgeschlossen. Die Freigabe wird erteilt.",
          "Case 7C-0001 closed. Release granted.", { set: { finished: 1 }, cue: "unlock", pose: { r3mi: "proud/cheer", vtgm: "happy/highfive" } })
      ],
      then: { end: true }
    }
  };

  /* ------------------------------------------------------------------
   * Asides: what plays while an interaction stays open
   * ------------------------------------------------------------------ */
  const asides = {
    "inspect.bucket": [
      L("note", "[Ein verbeulter Eimer. Innen trocken. Außen klatschnass.]",
        "[A dented bucket. Dry on the inside. Soaked on the outside.]", { cue: "drip" }),
      L("vtgm", "Ich hab ihn verkehrt rum gehalten. Absichtlich. Schreib das auf.",
        "I held it upside down. On purpose. Write that down.", { pose: { vtgm: "neutral/point" } }),
      L("anlage", "Notiert: Eimer falsch bedient.", "Noted: bucket operated incorrectly.")
    ],
    "inspect.sign": [
      L("note", "[Das Schild »Vorsicht, nass!« ist zu einer Rinne gebogen. Es zeigt irgendwohin.]",
        "[The 'Caution: wet!' sign has been bent into a gutter. It points somewhere.]", { cue: "creak" }),
      L("r3mi", "Erst hat das Schild gewarnt. Dann hat es geholfen. Das nenne ich eine Karriere.",
        "First the sign warned. Then it helped. I call that a career.", { pose: { r3mi: "proud/present" } }),
      L("vtgm", "Du behältst das Schild, oder?", "You're keeping that sign, aren't you.", { pose: { vtgm: "suspicious/idle" } })
    ],
    "inspect.toolbox": [
      L("note", "[Ein Werkzeugkasten, perfekt sortiert. Obenauf eine handgeschriebene Anleitung. Vierzehn Schritte.]",
        "[A toolbox, perfectly sorted. On top, handwritten instructions. Fourteen steps.]", { cue: "paper" }),
      L("r3mi", "Schritt neun: »Nicht vergessen zu atmen.«", "Step nine: 'Don't forget to breathe.'", { pose: { r3mi: "proud/point" } }),
      L("vtgm", "Wir atmen nicht.", "We don't breathe."),
      L("r3mi", "Deswegen steht es ja da.", "Which is why it's written down.", { pose: { r3mi: "neutral/idle" } })
    ],

    "cam.his": [
      L("note", "[Kamera R-3MI. Blick von oben. V-TGM hält den Eimer verkehrt herum – über ein Blatt Papier.]",
        "[Camera R-3MI. View from above. V-TGM is holding the bucket upside down – over a sheet of paper.]", { cue: "relay" }),
      L("r3mi", "Ich dachte damals, sie hält den Eimer falsch.", "At the time I thought she was holding the bucket wrong.",
        { pose: { r3mi: "curious/think" } }),
      L("vtgm", "Deine Anleitung wurde nass. Vierzehn Schritte, sehr ordentliche Handschrift.",
        "Your instructions were getting wet. Fourteen steps of very neat handwriting.", { pose: { vtgm: "neutral/idle" } }),
      L("r3mi", "Du hast meine Anleitung beschützt.", "You protected my instructions."),
      L("vtgm", "Ich hab Schritt neun beschützt. Der schien dir wichtig.",
        "I protected step nine. It seemed important to you.", { pose: { vtgm: "happy/idle", r3mi: "happy/idle" } })
    ],
    "cam.hers": [
      L("note", "[Kamera V-TGM. Blick von unten. R-3MI hält das gebogene Schild in den Tropfen.]",
        "[Camera V-TGM. View from below. R-3MI is holding the bent sign into the drip.]", { cue: "relay" }),
      L("vtgm", "Meine Ladebuchse war offen. Anfängerfehler. Das Wasser lief direkt darauf zu.",
        "My charging port was open. Rookie mistake. The water was heading straight for it.", { pose: { vtgm: "sad/idle" } }),
      L("vtgm", "Er hat das Warnschild zu einer Rinne gebogen. Ohne ein Wort.",
        "He bent the warning sign into a gutter. Without a word."),
      L("r3mi", "Ich habe sehr viele Worte gesagt. Mein Mikrofon war nass.",
        "I said a great many words. My microphone was wet.", { pose: { r3mi: "panic/panic", vtgm: "happy/idle" } })
    ],
    "cam.both": [
      L("anlage", "Beide Aufzeichnungen widersprechen der Datenbank. Die Datenbank bleibt unverändert. Sie war zuerst da.",
        "Both recordings contradict the database. The database remains unchanged. It was here first.",
        { pose: { r3mi: "neutral/idle", vtgm: "annoyed/crossed" } })
    ],

    "play.discover": [
      L("vtgm", "Da. Das Kabel ist umgezogen. Wir haben getauscht.",
        "There. The cable moved. We swapped.", { pose: { vtgm: "curious/point" } }),
      L("r3mi", "Die Grafik misst gar nicht uns. Die misst die Steckdose.",
        "The graph isn't measuring us at all. It's measuring the outlet.", { pose: { r3mi: "curious/think" } }),
      L("anlage", "Die Steckdose war die ganze Nacht voll einsatzbereit. Die Aussage ist korrekt.",
        "The outlet was fully operational all night. The statement is correct."),
      L("vtgm", "Wir haben uns immer wieder abgewechselt. Voll geworden ist keiner von uns.",
        "We kept giving each other a turn. Neither of us ever got full.", { pose: { vtgm: "neutral/idle", r3mi: "neutral/idle" } })
    ],

    "stamp.firstA": [
      L("vtgm", "Ein halbes Logo. Sehr geheimnisvoll.", "Half a logo. Very mysterious.", { pose: { vtgm: "happy/highfive" } })
    ],
    "stamp.firstB": [
      L("r3mi", "Ich klatsche ab. Mit niemandem.", "High five. With nobody.", { pose: { r3mi: "neutral/highfive" } })
    ],
    "stamp.reversed": [
      L("vtgm", "Wir schauen voneinander weg. Sehr dramatisch.", "We're facing away from each other. Very dramatic.",
        { pose: { vtgm: "suspicious/crossed" } }),
      L("r3mi", "Wie zwei Buchstützen. Ohne Buch.", "Like two bookends. Without a book.", { pose: { r3mi: "curious/think" } })
    ],
    "stamp.overlap": [
      L("r3mi", "Jetzt stehen wir ineinander. Das ist sogar für uns zu nah.",
        "Now we're standing inside each other. That's too close, even for us.", { pose: { r3mi: "panic/panic" } }),
      L("vtgm", "Das ist kein Logo. Das ist ein Fleck.", "That's not a logo. That's a smudge.", { pose: { vtgm: "annoyed/hips" } })
    ],
    "stamp.apart": [
      L("vtgm", "Da passt ein ganzer Drucker zwischen uns.", "There's room for a whole printer between us.",
        { pose: { vtgm: "neutral/point" } }),
      L("r3mi", "Bitte keinen Drucker mehr.", "Please, no more printers.", { pose: { r3mi: "sad/idle" } })
    ],
    "stamp.offset": [
      L("r3mi", "Einer von uns schwebt.", "One of us is floating.", { pose: { r3mi: "curious/idle" } }),
      L("vtgm", "Du. Du siehst immer so aus.", "You. You always look like that.", { pose: { vtgm: "happy/hips" } })
    ],
    "stamp.assist": [
      L("anlage", "Automatische Ausrichtung durchgeführt. Sie wird als Ihre Leistung verbucht.",
        "Automatic alignment complete. It will be booked as your achievement.")
    ],
    "stamp.done": [
      L("note", "[Die Hände treffen sich genau in der Mitte. Klatsch. Es ist ein Zeichen.]",
        "[The hands meet exactly in the middle. Clap. It's a mark.]", { cue: "spark", pose: { r3mi: "neutral/highfive", vtgm: "neutral/highfive" } }),
      L("r3mi", "Oh.", "Oh."),
      L("vtgm", "Oh.", "Oh."),
      L("anlage", "Ein Zeichen in einem Feld. Formal ist das eine Unterschrift.",
        "One mark in one field. Formally, that is one signature.", { pose: { r3mi: "happy/idle", vtgm: "happy/idle" } }),
      L("r3mi", "Vorsicht, nass.", "Careful, it's wet.", { view: { sign: 1 }, cue: "creak", pose: { r3mi: "proud/present" } }),
      L("vtgm", "Du hast das Schild behalten.", "You kept the sign.", { pose: { vtgm: "happy/hips" } }),
      L("r3mi", "Es hat eine Karriere.", "It has a career.")
    ]
  };

  /* ------------------------------------------------------------------
   * Interaction content
   * ------------------------------------------------------------------ */
  const inspect = [
    { id: "bucket", label: T("Der verbeulte Eimer", "The dented bucket"), aside: "inspect.bucket" },
    { id: "sign", label: T("Das schiefe Schild", "The crooked sign"), aside: "inspect.sign" },
    { id: "toolbox", label: T("Der Werkzeugkasten", "The toolbox"), aside: "inspect.toolbox" }
  ];

  /* The charging night. Every moment is described in words as well as
   * drawn, so it reads without sound and without colour. */
  const moments = [
    { time: "22:00", cable: "r3mi", seats: ["r3mi", "vtgm"], charge: { r3mi: 31, vtgm: 24 },
      room: T("22:00 · Kabel bei R-3MI · V-TGM wartet auf dem zweiten Sitz · Lampe links an",
              "22:00 · Cable at R-3MI · V-TGM waits on the second seat · left lamp on"),
      trace: T("22:00 · Messpunkt Steckdose 1: 100 % · »voll einsatzbereit«",
               "22:00 · Sensor outlet 1: 100% · 'fully operational'") },
    { time: "01:30", cable: "vtgm", seats: ["vtgm", "r3mi"], charge: { r3mi: 63, vtgm: 29 },
      room: T("01:30 · Plätze getauscht · Kabel bei V-TGM · R-3MI wartet bei 63 %",
              "01:30 · Places swapped · Cable at V-TGM · R-3MI waits at 63%"),
      trace: T("01:30 · Messpunkt Steckdose 1: 100 % · »voll einsatzbereit«",
               "01:30 · Sensor outlet 1: 100% · 'fully operational'") },
    { time: "05:52", cable: "r3mi", seats: ["r3mi", null], charge: { r3mi: 92, vtgm: 88 },
      room: T("05:52 · Wieder getauscht · Kabel bei R-3MI · V-TGM steht, der zweite Sitz ist eingeklappt",
              "05:52 · Swapped back · Cable at R-3MI · V-TGM is standing, the second seat is folded up"),
      trace: T("05:52 · Messpunkt Steckdose 1: 100 % · »voll einsatzbereit«",
               "05:52 · Sensor outlet 1: 100% · 'fully operational'") }
  ];

  /* The post-credits lines. Only reachable from the third receipt. */
  const secret = [
    T("GEMEINSAME IDENTIFIKATION BESTÄTIGT", "JOINT IDENTIFICATION CONFIRMED"),
    T("EMPFÄNGER UNBEKANNT", "RECIPIENT UNKNOWN"),
    T("PROJEKT KA-III", "PROJECT KA-III"),
    T("DIE ÜBERGABE", "THE HANDOVER"),
    T("ZUGRIFF VERWEIGERT", "ACCESS DENIED")
  ];

  /* The opening scene and the first scene of each recording. */
  const chapters = ["o.print", "m1.photo", "m2.intro", "m3.form", "end"];

  root.STORY = {
    cast: cast,
    ui: ui,
    scenes: scenes,
    asides: asides,
    inspect: inspect,
    moments: moments,
    secret: secret,
    chapters: chapters,
    entry: "o.print"
  };
})(typeof window !== "undefined" ? window : globalThis);
