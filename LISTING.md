# Listing-Text zum Kopieren / Ready-to-paste listing text

Replace `LINK` with your published URL (GitHub Pages, or wherever you host it)
and `GC-CODE` with your cache's code. The HTML block at the bottom is what you
actually paste into the geocaching.com listing editor. The platform allows a
conservative subset of HTML, and this stays inside it.

Everything here is spoiler-free: it says what kind of game it is, not what
happens in it.

---

## Kurzbeschreibung / Short description

**DE**  Die Koordinaten oben sind nicht die Dose. Sektor 7C der
Kalibrierungsanlage hat ein Formular mit zwei Unterschriften und Platz für eine.
Drei Aufzeichnungen ablegen, zehn Ziffern bekommen.

**EN**  The posted coordinates are not the cache. Sector 7C of the Calibration
Facility has a form with two signatures and room for one. File three
recordings, get ten digits.

---

## Langbeschreibung — Deutsch

> **Die Listing-Koordinaten sind nicht die Dose.** Sie sind eine Wiese. Eine
> schöne Wiese, aber eine Wiese.
>
> In Sektor 7C der Kalibrierungsanlage liegt ein Wartungsprotokoll mit einem
> Problem: Zwei Einheiten haben es unterschrieben, und das Formular hat genau
> ein Feld dafür. **R-3MI** (groß, grünes Auge, spricht Deutsch) und
> **V-TGM** (kleiner, rotes Auge, spricht Englisch) sind beide überzeugt, dass
> das Feld ihnen gehört.
>
> Du bist das Archiv. Du sichtest drei Aufzeichnungen, schaust genau hin,
> spulst vor und zurück, triffst Entscheidungen und legst jede Aufzeichnung
> ab. Sind alle drei abgelegt, gibt die Anlage die Final-Koordinaten frei.
>
> Es gibt nichts zu verlieren: Jede Entscheidung verändert, was passiert und
> was gesagt wird, und jeder Weg endet mit den Koordinaten. Rund 20–30
> Minuten.
>
> Das Spiel läuft direkt im Browser, auf Handy wie Rechner, mit Maus, Touch
> oder Tastatur, auf Deutsch und Englisch, ohne Installation und ohne Konto.
> Es funktioniert auch offline: einmal laden, dann geht es auch dort, wo kein
> Netz ist. Ton ist aus, bis du ihn einschaltest.
>
> **▶ Hier spielen: LINK**
>
> Am Ende zeigt dir das Spiel die Koordinaten, die Quersumme aller zehn
> Ziffern zum Selbstkontrollieren, einen Kopier-Knopf und Kartenlinks. Die Dose
> liegt innerhalb der üblichen Entfernung zu den Listing-Koordinaten.
>
> Bitte einen **Stift** mitbringen. Der Stift ist immer das Problem.
>
> *Alle Figuren sind erfunden. Bitte verantwortungsvoll cachen und die Muggel
> nicht füttern.*

---

## Long description — English

> **The posted coordinates are not the cache.** They are a field. A nice field,
> but a field.
>
> In Sector 7C of the Calibration Facility there is a maintenance log with a
> problem: two units signed it, and the form has exactly one box for that.
> **R-3MI** (tall, green eye, speaks German) and **V-TGM** (shorter, red eye,
> speaks English) are each quite sure the box is theirs.
>
> You are the archive. You go through three recordings: look closely, scrub
> back and forth, make decisions and file each record. Once all three are
> filed, the facility releases the final coordinates.
>
> There is nothing to lose: every decision changes what happens and what gets
> said, and every path ends with the coordinates. About 20–30 minutes.
>
> It runs in the browser on phone or desktop, with mouse, touch or keyboard, in
> German and English, with no install and no account. It also works offline:
> load it once and it keeps working where the signal does not. Sound stays off
> until you turn it on.
>
> **▶ Play here: LINK**
>
> At the end you get the coordinates, the cross-sum of all ten digits as a
> self-check, a copy button and map links. The container is within the usual
> distance of the posted coordinates.
>
> Please bring a **pen**. The pen is always the problem.
>
> *All characters are fictional. Please cache responsibly and do not feed the
> Muggles.*

---

## HTML für den Listing-Editor / HTML for the listing editor

```html
<p><strong>Die Listing-Koordinaten sind nicht die Dose.</strong> Sie sind eine
Wiese. Eine sch&ouml;ne Wiese, aber eine Wiese.</p>

<p>In Sektor 7C der Kalibrierungsanlage liegt ein Wartungsprotokoll mit einem
Problem: Zwei Einheiten haben es unterschrieben, und das Formular hat genau ein
Feld daf&uuml;r. <strong>R-3MI</strong> (gro&szlig;, gr&uuml;nes Auge, spricht
Deutsch) und <strong>V-TGM</strong> (kleiner, rotes Auge, spricht Englisch)
sind beide &uuml;berzeugt, dass das Feld ihnen geh&ouml;rt.</p>

<p>Du bist das Archiv. Sichte drei Aufzeichnungen, triff Entscheidungen und
lege jede Aufzeichnung ab. Sind alle drei abgelegt, gibt die Anlage die
Final-Koordinaten frei. Es gibt nichts zu verlieren: Jeder Weg endet mit den
Koordinaten. Rund 20&ndash;30 Minuten.</p>

<p><a href="LINK"><strong>&#9654; Hier spielen / Play here</strong></a></p>

<p>L&auml;uft im Browser auf Handy und Rechner, mit Maus, Touch oder Tastatur,
auf Deutsch und Englisch, ohne Installation, ohne Konto, und auch offline. Am
Ende bekommst du die Koordinaten, die Quersumme aller zehn Ziffern zur
Selbstkontrolle, einen Kopier-Knopf und Kartenlinks.</p>

<hr>

<p><strong>The posted coordinates are not the cache.</strong> Two units signed
one maintenance log, and the form has room for one signature. You are the
archive: go through three recordings, make decisions, file all three, and the
facility releases the final coordinates. Every path ends with the coordinates.
About 20&ndash;30 minutes, in German and English, on phone or desktop.</p>

<p>Bitte einen Stift mitbringen. Der Stift ist immer das Problem. /
Please bring a pen. The pen is always the problem.</p>

<p><small>Alle Figuren sind erfunden. Bitte verantwortungsvoll cachen und die
Muggel nicht f&uuml;ttern. / All characters are fictional. Please cache
responsibly and do not feed the Muggles.</small></p>
```

---

## Hinweise für den Owner / Owner notes

- **Replace the demo final first.** The repository ships with a demo
  configuration. Run `tools/setup.html`, paste the block into `js/coords.js`
  and bump `CACHE` in `sw.js` (see the README).
- **Additional waypoints.** Set the parking / trailhead waypoints as usual. The
  game only produces the final.
- **Attributes.** Worth setting: *Available 24/7*, *Needs maintenance
  unlikely*, *Stealth required* if the final is muggle-adjacent, and whichever
  terrain attributes actually apply.
- **Checker.** Add a GeoCheck or Certitude checker and paste its URL into
  `checkerUrl` in `js/coords.js`. The game then shows a "Check solution"
  button next to the revealed coordinates.
- **Hint.** Put your hint in plain text into `tools/setup.html`. It is stored
  ROT13-encoded, exactly like a listing hint, and shown behind a disclosure
  next to the revealed coordinates.
- **Distance.** The final must be within the listing guideline distance of the
  posted coordinates (2 miles / ~3.2 km on geocaching.com). Set
  `distanceFromPostedMeters` if you would like the game to show solvers how far
  out it is.
- **Earlier players.** Anyone who already earned the final in the previous
  version of the game keeps it. Their saved progress is left untouched.
