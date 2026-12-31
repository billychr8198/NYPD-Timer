# Precinct 60

A 60/10/40 study timer with a New York heart, made by Billy Christopher.
Every hour you focus opens a true story from NYPD history and lights one of the
84 windows in the skyline. At 84 hours, New York is the best city in the world.

- **Hours 1 to 50, Case Files:** fifty landmark cases.
- **Hours 51 to 84, The Finest:** special units, people who changed the NYPD, icons and gear, and the big days.

No tracking. Progress is saved in the browser (`localStorage`, key
`precinct60-v4`). Hours from older versions move over by themselves.

## Together with The Magic of America

This timer also runs inside the Timer page of
[The Magic of America](https://billychr8198.github.io/magicamerica/), next to
Oranje Uurwerk. There you choose which timer you want.

- A finished patrol goes on the planner's calendar, under a task if you choose one.
- "General" keeps a patrol in your 84 hours here, but does not count it in the planner.
- Finishing all 84 hours pays 168 gems in the planner, once.
- One account opens all three sites. Without an account they still work together
  in the same browser.

Accounts use the Firebase project of The Magic of America. Hours are kept in
`precinct60/{uid}`. `firestore.rules` here is a copy of the file in the
`magicamerica` repository. Publish that one in the Firebase console (Firestore
Database, Rules), otherwise this timer cannot save to accounts.

## Files

```
index.html                 all five pages
assets/css/style.css       design
assets/js/app.js           timer, unlocks, skyline, map, settings
assets/js/link.js          the planner: tasks, calendar, account window
assets/js/cloud.js         saving to the account
assets/js/firebase-*.js    Firebase settings and library
assets/js/data-cases.js    files 1 to 50
assets/js/data-finest.js   files 51 to 84
assets/js/data-content.js  videos, questions, ranks, ribbons, mascot lines
assets/js/data-map.js      precinct shapes and guides
assets/img/finest/         file-NN.webp (large) and file-NN-s.webp (card)
assets/img/cases/          case-NN.jpg (large) and thumb/case-NN.webp (card)
```

After changing a CSS or JS file, raise the number in `?v=85` in `index.html`
so that returning visitors get the new version.

## Photos of files 67 and 68

The photo of Jack Maple (67) is from Getty Images, and the photo of Benjamin
Ward (68) is from the Lloyd Sealy Library. Both sources ask for a licence or
permission before publishing. To show a nameplate instead, add
`photo:false, plate:'MAPLE'` or `photo:false, plate:'WARD'` to that file in
`data-finest.js` and delete its two images from `assets/img/finest/`.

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
