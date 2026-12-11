# Tomato Grader

An offline-first phone app (installable web app) that grades tomato ripeness from a photo. Every tomato in the photo is outlined and labelled **Unripe** (USDA Green or Breakers), **Mid-ripe** (Turning, Pink or Light red) or **Ripe** (Red), with its USDA six-stage grade as well. All grading runs on the phone itself: no internet is needed after the first visit.

Built on the KAIMEA Collector shell (offline storage, Google Sheet sync, install card, consent, Bahasa Indonesia / English).

## What it does

- **Take or choose a photo.** A small neural network (v1.1) finds and outlines each tomato, including touching fruit in clusters on the plant; each outline is then graded and labelled, and the app counts Unripe / Mid-ripe / Ripe. If the network cannot load, the older colour rule outlines fruit instead.
- **Tap a fruit** to highlight it. Each fruit shows the model's three-stage label, its USDA stage and how sure the model is.
- **Your call (optional).** Tap your own grade for any fruit. The app records how often the model agrees with you, so testing on your phone builds a validation set.
- **Saves on the phone first** (IndexedDB). Records keep a small picture with the outlines; the photo itself is never sent.
- **Download CSV** per photo or per fruit from the Records tab.
- **Google Sheet sync (optional).** Works exactly like KAIMEA Collector, into its own `tomato_gradings` tab.
- **Models are frozen and checked.** All three model files are checked against their SHA-256 on load (Settings shows "verified").

## Models (frozen v1, 10 Dec 2026)

| File | What | Tested accuracy (fruit kept out of training) |
|---|---|---|
| `models/tomato_ripeness3_hgb_v2.json` | three stages (v2, 11 Dec 2026) | greenhouse (Laboro test, 1,981 fruit): 95% correct, 1 unripe called ripe; plain background (IEEE, grouped CV): 87% correct |
| `models/tomato_ripeness_hgb_v1.json` | USDA six stages | exact stage 65%, within one stage 98% |

The six-stage model was trained on 1,616 single fruit from the IEEE tomato maturity set (Roboflow export, CC BY 4.0). The three-stage v2 model was trained on those plus 7,759 greenhouse fruit from Laboro Tomato (CC BY-NC 4.0, non-commercial use only). Accuracy on your own camera and lighting has not been measured yet: the "Your call" buttons are there to measure it.

### Fruit outliner (v2 since app v1.3.0)

| File | What | Tested on photos kept out of training |
|---|---|---|
| `models/tomato_outline_yolo11n_v2.onnx` | finds and outlines fruit (YOLO11n-seg, 512 px; v2, 11 Dec 2026) | greenhouse (Laboro test, 161 photos, 1,996 fruit): 83% of labelled fruit found; 2.5% of outlines are not fruit (leaves, calyx/stalk, clips, hands), checked by eye, vs 3.2% for v1; plain background: 300/300 single fruit, 185/185 in 40 multi-fruit photos |

Fine-tuned from Ultralytics' COCO-pretrained YOLO11n-seg on the Laboro Tomato training photos plus 400 fruit-free tiles (leaves, stalks, plastic) cut from them, with copy-paste augmentation (CC BY-NC 4.0, so **non-commercial use only**). Runs on the phone with onnxruntime-web (MIT), about 0.3–0.5 s per photo on a laptop browser; phones are slower.

**Known limit:** with three-stage v2, labels on the Laboro greenhouse test photos agree 95% of the time (v1: 35%). Those photos come from the same greenhouse setup as the training photos, so expect lower on your farm; use the "Your call" buttons to measure it. The six-stage USDA stage is still v1 (plain-background photos only).

## Best photos

On the plant or on a table, even daylight or shade, no flash, close enough that each fruit is clear. Ripeness grading is most reliable on a plain light background. Do not photograph a screen: the stripes (moiré) disturb both outlines and colours.

## Setup

### 1. Host it (HTTPS is required for offline mode and installing)
**GitHub Pages:** create a repository, upload every file in this folder (keep the folders), then **Settings → Pages → Deploy from branch (main, / root)**. The app is at `https://<user>.github.io/<repo>/`. Netlify Drop or Cloudflare Pages also work.

### 2. Install on the phone
Open the link in Chrome, wait for it to load fully once (this saves the app and all models, about 26 MB, for offline use), then **⋮ → Install app / Add to Home screen**.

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
`index.html` (layout and styles), `app.js` (app: storage, screens, sync), `grader.js` (colour fruit finder and ripeness models, plus grading inside network outlines), `seg.js` (fruit outliner), `vendor/ort/` (onnxruntime-web, MIT), `models/` (frozen models), `sw.js` (offline cache), `config.js`, `manifest.webmanifest`, `icons/`, `google-apps-script/Code.gs`.
