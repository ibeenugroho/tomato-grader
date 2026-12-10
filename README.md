# Tomato Grader

An offline-first phone app (installable web app) that grades tomato ripeness from a photo. Every tomato in the photo is outlined and labelled **Unripe** (USDA Green or Breakers), **Mid-ripe** (Turning, Pink or Light red) or **Ripe** (Red), with its USDA six-stage grade as well. All grading runs on the phone itself: no internet is needed after the first visit.

Built on the KAIMEA Collector shell (offline storage, Google Sheet sync, install card, consent, Bahasa Indonesia / English).

## What it does

- **Take or choose a photo.** The app finds each tomato, splits touching fruit apart, draws an outline and a label, and counts Unripe / Mid-ripe / Ripe.
- **Tap a fruit** to highlight it. Each fruit shows the model's three-stage label, its USDA stage and how sure the model is.
- **Your call (optional).** Tap your own grade for any fruit. The app records how often the model agrees with you, so testing on your phone builds a validation set.
- **Saves on the phone first** (IndexedDB). Records keep a small picture with the outlines; the photo itself is never sent.
- **Download CSV** per photo or per fruit from the Records tab.
- **Google Sheet sync (optional).** Works exactly like KAIMEA Collector, into its own `tomato_gradings` tab.
- **Models are frozen and checked.** Both model files are checked against their SHA-256 on load (Settings shows "verified").

## Models (frozen v1, 10 Dec 2026)

| File | What | Tested accuracy (fruit kept out of training) |
|---|---|---|
| `models/tomato_ripeness3_hgb_v1.json` | three stages | 89% correct; never unripe for ripe or ripe for unripe |
| `models/tomato_ripeness_hgb_v1.json` | USDA six stages | exact stage 65%, within one stage 98% |

Both were trained on 1,616 single fruit from the IEEE tomato maturity set (Roboflow export, CC BY 4.0). Outlining: 300 of 300 single fruit and 185 of 185 fruit in 40 multi-fruit photos found on plain backgrounds; it does not work on leafy greenhouse or field scenes (3–6% found). Accuracy on your own camera and lighting has not been measured yet: the "Your call" buttons are there to measure it.

## Best photos

Plain light background (white paper), even daylight or shade, no flash, fruit not overlapping, whole fruit in the frame.

## Setup

### 1. Host it (HTTPS is required for offline mode and installing)
**GitHub Pages:** create a repository, upload every file in this folder (keep the folders), then **Settings → Pages → Deploy from branch (main, / root)**. The app is at `https://<user>.github.io/<repo>/`. Netlify Drop or Cloudflare Pages also work.

### 2. Install on the phone
Open the link in Chrome, wait for it to load fully once (this saves the app and both models for offline use), then **⋮ → Install app / Add to Home screen**.

### 3. Google Sheet (optional)
Without it, gradings stay on the phone and you download CSVs. To send them to a sheet:
1. Create a new Google Sheet. **Extensions → Apps Script**, paste `google-apps-script/Code.gs`, save.
2. **Project Settings → Script properties**: add `FARMER_KEY` (a long random secret) and `TEAM_KEY` (another one, unused here).
3. **Deploy → New deployment → Web app**, *Execute as: Me*, *Who has access: Anyone*. Copy the `/exec` URL.
4. Put the URL and `FARMER_KEY` into `config.js`, then republish.

As in KAIMEA, anyone with the app link can read `config.js`; the key can only add rows, never read or change the sheet.

## Publishing updates
Bump `CACHE` in `sw.js` and `APP_VERSION` in `config.js`, then upload. Phones pick up the new version the next time the app is opened with signal; saved records are kept. Never edit the model files: a retrained model is a new file name (v2) with a new checksum in `app.js`.

## Files
`index.html` (layout and styles), `app.js` (app: storage, screens, sync), `grader.js` (fruit finder and models; copied unchanged from the tested grader page), `models/` (frozen models), `sw.js` (offline cache), `config.js`, `manifest.webmanifest`, `icons/`, `google-apps-script/Code.gs`.
