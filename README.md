# Precinct 60 — Your Tour of Duty

A study and work timer with a New York accent. Work a 60-minute **patrol**, take a
10-minute **coffee run**, and after four patrols take a 40-minute **end of tour**.
Every full hour you focus unseals one real case from NYPD history. Reach fifty
hours, close all fifty cases, and the city hits its safest point on record.

Everything runs in the browser. No account, no server, no tracking.

---

## Putting it on GitHub Pages

1. Create a new repository on GitHub (public, so Pages is free).
2. Upload **everything in this folder** — `index.html`, the whole `assets/`
   folder, and `.nojekyll`. Keep the folder structure exactly as it is.
3. In the repo, go to **Settings → Pages**.
4. Under *Build and deployment*, set **Source** to `Deploy from a branch`,
   pick your branch (usually `main`) and the folder `/ (root)`. Save.
5. Wait a minute, then open `https://YOUR-USERNAME.github.io/YOUR-REPO/`.

Uploading by drag-and-drop: on the repo page use **Add file → Upload files**,
then drag the *contents* of this folder in — not the folder itself, or every
path will end up one level too deep and the images will 404.

**Do not delete `.nojekyll`.** Without it, GitHub's Jekyll build can ignore
files and folders it does not recognise.

### Running it on your own machine

Double-clicking `index.html` works for everything except the alarm, which needs
the audio files fetched over HTTP. To get the full thing, open a terminal in
this folder and run:

```
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

---

## What is in here

```
index.html                     the whole interface
.nojekyll                      tells GitHub Pages to serve files as-is
assets/
  css/
    style.css                  all styling
    fonts.css                  @font-face rules for the three self-hosted faces
  fonts/                       15 woff2 files (Oswald, Public Sans, IBM Plex Mono)
  js/
    app.js                     timer engine, state, all interface logic
    data-cases.js              the 50 case files, generated from your markdown
    data-map.js                precinct outlines + all 78 neighbourhood guides
    data-content.js            videos, questions, ranks, ribbons, mascot lines
  img/
    nypd-patch.svg             the patch you supplied — logo and favicon
    mascot.png                 Officer Nakajima
    favicon.png                browser tab icon
    cases/case-01.jpg … case-50.jpg
  audio/
    shift-complete.mp3         end of a patrol — two-tone radio page
    break-complete.mp3         end of a break
    case-unlock.mp3            a case file being stamped closed
    rank-up.mp3                promotion
    city-secured.mp3           the fifty-hour finish
    ui-click.mp3               button feedback
```

All six sounds were generated from scratch for this project, so there is nothing
to license and nothing to attribute.

---

## The five sections

**Roll Call** — the timer, your Memo Book of assignments, Officer Nakajima, the
city status gauges, and today's and this week's progress.

**Case Files** — fifty landmark NYPD cases from 1841 to the present, each with
background, the incident, the investigation and the aftermath. Sealed folders
show only a category and a one-line teaser until you earn them. Searchable and
filterable by era.

**Patrol Map** — all 78 precincts drawn from the official boundary data. Drag to
pan, scroll or pinch to zoom, click any shape or list entry for that precinct's
write-up. Your current post is highlighted in gold.

**Academy** — how to use the app, how the method works, eight practical habits,
nine NYPD videos, and a dozen common questions. Written in plain English.

**CompStat** — total hours, cases closed, streaks, a fortnight of daily bars, the
rank ladder from Recruit to Police Commissioner, a rack of service ribbons, and a
log of every block you have finished. Your data can be downloaded as JSON.

---

## About the timer

You mentioned timers running slow or stopping when the tab is minimised. That is
a real and very common problem: most web timers subtract one second from a
variable every time a browser tick fires, and browsers deliberately slow those
ticks down in background tabs — sometimes to once a minute. The variable falls
behind and the timer drifts.

This one does not count down. It records the exact moment the block will end, and
whenever it needs to display something it asks your device what time it is now
and subtracts. Throttling cannot make it wrong, because it never accumulates
anything to be wrong about. On top of that:

- A **Web Worker** drives the display, which browsers throttle far less than the
  main page.
- The alarm is **scheduled ahead of time on the audio hardware**, so it sounds at
  the right moment even while the tab is hidden.
- Switching back to the tab **forces an immediate resync**.
- A slow heartbeat catches the extreme case of a laptop lid closing.
- If you close the browser mid-shift, reopening it works out what happened. A
  block that would have finished while you were away is credited, as long as it
  was within about half a day — beyond that it assumes you walked away.

Verified in a headless browser: fifteen behavioural tests covering wall-clock
accuracy, hidden-tab completion, closed-browser recovery, stale-deadline
rejection, unlock thresholds and early-skip crediting.

---

## Settings

Open the gear icon at the top right. Everything is editable:

- Patrol, coffee run and end-of-tour lengths, plus how many patrols before a
  long break. Type a number or use the − and + buttons.
- Four quick presets, including the classic 25/5.
- Auto-start breaks and auto-start patrols.
- Alarm on/off, volume, how many times it repeats, and a test button.
- Desktop notifications.
- Your daily goal in hours.
- Reduce motion, which turns off the light bar and the larger animations.
- Reset all progress.

Keyboard: **Space** starts and pauses, **R** resets, **Escape** closes any panel,
and the **arrow keys** move between case files while one is open.

---

## Where your progress lives

In this browser's local storage on this device. That means:

- It survives closing the tab and restarting the computer.
- It does **not** follow you to another device or another browser.
- Clearing your browsing data will erase it.
- Private or incognito windows start fresh every time.

Use **Download my data** on the CompStat page to keep a copy.

---

## Two notes on the content

The case files are true accounts, and some are violent or upsetting. There is a
warning at the top of the Case File Room. One Academy video discusses sexual
assault and is flagged as such. Skip anything you would rather not read.

Precinct boundaries come from the city's published dataset, which has 77 shapes.
The written guide covers 78 precincts. The extra one is the **116th**, a newer
Queens command carved out of the 105th, which does not yet appear in the boundary
file. It is in the list with a note explaining why it has no shape on the map.

---

## Credits and status

The NYPD patch is the property of the City of New York and is used here for a
personal, non-commercial project. Case summaries and precinct guides are
educational writing, not reference material. Videos are embedded through
YouTube's no-cookie player and load only when you press play.

Not affiliated with, endorsed by, or connected to the New York City Police
Department.

Fonts are Oswald, Public Sans and IBM Plex Mono, all under the SIL Open Font
License, self-hosted so the site needs no external requests.
