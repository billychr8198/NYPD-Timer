# Precinct 60

A 60/10/40 study timer with a New York heart, made by Billy Christopher.
Every hour you focus opens a true story from NYPD history and lights one of the
84 windows in the skyline. At 84 hours, New York is the best city in the world.

- **Hours 1 to 50, Case Files:** fifty landmark cases.
- **Hours 51 to 84, The Finest:** special units, people who changed the NYPD, icons and gear, and the big days.

No account, no server, no tracking. Progress is saved in the browser
(`localStorage`, key `precinct60.v3`, the same key as version one).

## Files

```
index.html                 all five pages
assets/css/style.css       design
assets/js/app.js           timer, unlocks, skyline, map, settings
assets/js/data-cases.js    files 1 to 50
assets/js/data-finest.js   files 51 to 84
assets/js/data-content.js  videos, questions, ranks, ribbons, mascot lines
assets/js/data-map.js      precinct shapes and guides
assets/img/finest/         file-NN.webp (large) and file-NN-s.webp (card)
assets/img/cases/          case-NN.jpg (large) and thumb/case-NN.webp (card)
```

After changing a CSS or JS file, raise the number in `?v=84` in `index.html`
so that returning visitors get the new version.

## Adding the two missing photos

Files 67 (Jack Maple) and 68 (Benjamin Ward) show a nameplate, because their
photo sources ask for a licence or permission before publishing.
Once you have permission:

1. Add `file-67.webp` and `file-67-s.webp` (or 68) to `assets/img/finest/`.
2. In `data-finest.js`, remove `photo:false` from that file and add a `credit`.

## Run it on your computer

```
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Credits

Photo credits are shown inside each file. Posters in The Finest are
AI-generated illustrations. Fonts are League Spartan and Public Sans (SIL OFL).
The sounds were made for this project.

This is a fan project. It is not connected to or approved by the New York City
Police Department.
