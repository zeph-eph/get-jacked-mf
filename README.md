# Get Jacked MF — installable nutrition journal

Get Jacked MF is a responsive, local-first web app with a black and neon-pink interface. It can be installed as a PWA on iOS and Android. Each browser keeps its own profile, food diary, planned foods, weigh-ins, workouts, and progress history. Records do not sync between people or devices.

## Features

- Personal calorie estimate from the Mifflin–St Jeor resting-energy formula, age, height, weight, chosen equation constant, average daily steps, and weekly training time by type. Existing profiles keep their previous activity-level estimate until the user saves the new movement inputs.
- Goal weight and duration are converted into an average weekly pace; loss plans allow up to 1 kg/week, with a warning and confirmation for rates faster than 0.5 kg/week. Gain plans remain limited to 0.5 kg/week.
- Optional direct daily calorie target recommended or reviewed by a qualified clinician; it overrides the profile estimate and can be cleared to resume it.
- Movement energy is estimated from daily steps and weekly training minutes using approximate per-step and exercise-intensity calculations. The step input should exclude structured workout steps when possible; logged workouts remain in the journal and charts without being added a second time to the baseline.
- High-protein, balanced, and high-carbohydrate macro plans calculated from the personalized daily calorie target; the chronological food timeline and ungrouped planned foods share one Food log tab.
- Food entries appear on a full-day timeline from 12:00 AM to 11:59 PM with an editable eaten time, defaulting to the current local time. Moving planned food into the log records the time it is logged.
- Preset splits are 40/30/30, 30/40/30, and 25/55/20 for protein/carbs/fat; gram goals use 4 kcal/g protein, 4 kcal/g carbs, and 9 kcal/g fat.
- Mobile camera barcode scan using native `BarcodeDetector` or the bundled ZXing browser decoder, with manual barcode entry as a fallback; product lookup uses Open Food Facts.
- Common-food search includes raw/cooked protein options, ground-meat lean percentages, egg preparations, staples, produce, dairy, and fats. Reference values are approximate per 100 g; package labels are preferred when available.
- Optional Gemini food-photo and description estimates through a separately hosted server-side Netlify Function. Capture a photo directly in the app or choose an existing image; review estimates before saving.
- Strength exercise sets/reps/weights, cardio type and duration, separate daily activity, optional AI routine-photo parsing, weekly weigh-ins, graphs, and a capped, optional weight-trend adjustment.
- Local browser storage, installable home-screen icon, and cached app shell for offline use.
- Dark theme by default with a device-saved light-mode toggle that uses a white background.

The Today screen emphasizes remaining calories, macro progress, and recent intake trends. Estimates are approximate and for personal tracking only, not medical advice. Resting energy is an estimate, not a hard floor for the personalized target. Movement and workout-energy estimates can be inaccurate.

## Deploy to GitHub Pages

The GitHub Pages workflow publishes the `static/` directory on pushes to `main`.

1. Create a GitHub repository and put the **contents of this project directory at the repository root**. The `.github/workflows/pages.yml` file must be at the repository root.
2. Push the `main` branch to GitHub.
3. In the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
4. Open the **Actions** tab and wait for **Deploy Get Jacked MF to GitHub Pages** to finish successfully.
5. GitHub will show the HTTPS site URL under **Settings → Pages**. Share that link with friends.

The workflow runs again on each push to `main`. Project sites such as `https://OWNER.github.io/REPOSITORY/` are supported. GitHub Pages only hosts static files; it cannot run the Gemini function.

## Optional Gemini estimates

The PWA works without AI configuration. To enable Gemini estimates on GitHub Pages, deploy the included `netlify/functions/estimate.mjs` as a Netlify site/function separately. Configure these Netlify environment variables:

- `GEMINI_API_KEY` — a server-side Google AI Studio key.
- `NOURISH_AI_ACCESS_TOKEN` — a long random passcode shared only with people allowed to use estimates.
- `NOURISH_ALLOWED_ORIGIN` — the exact GitHub Pages origin, for example `https://OWNER.github.io` (origin only; no repository path or trailing slash).

Redeploy the Netlify site after setting variables. Get Jacked MF uses `https://get-jacked-mf.netlify.app/api/estimate` by default; **My targets** also allows a different HTTPS proxy URL. The function uses Google's supported `gemini-3.5-flash-lite` model. A "configured" status only means the environment variables are present, not that Google accepts the key; estimation errors include the upstream HTTP status to help diagnose key access, model requests, or quota. Enter the shared access code once on each device; the app saves it in that device's browser storage. Browser storage is not encrypted, so only save the code on a device you trust. The Gemini key stays on the server and must never be embedded in the public app. Keep the access code private and rotate it if needed. Gemini use may incur charges; set provider limits.

## Install on a phone

- **iPhone/iPad:** open the HTTPS site in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open the HTTPS site in Chrome and choose **Install app** (or **Add to Home screen**).

The service worker and camera access require a secure context: `localhost` works for local development; deployed sites must use HTTPS.

## Try locally

The static frontend is in `static/`. A Python preview server is included:

```powershell
python app.py
```

Open `http://127.0.0.1:8765`. Python 3.10+ is recommended. On macOS/Linux, run `python3 app.py`. The local preview supports the journal and PWA shell; it does not host the Netlify Gemini function.

## Privacy and storage

Profile and journal records are stored in the browser's local storage on each device. They are not uploaded or synchronized and may be cleared if browser site data is removed. Export/backup and multi-device sync are not implemented.

- A barcode is sent to Open Food Facts only after a lookup is requested.
- A food description/photo or workout routine photo is sent to the configured Gemini proxy only after an estimate is requested. AI workout details are placed into an editable form and are not saved until reviewed.
- The Gemini API key remains in Netlify environment variables; the access code is saved in each device's browser storage after first entry, which is not encrypted.
- The service worker caches the application shell, not personal journal data.

## Project files

- `static/index.html`, `static/style.css`, `static/app.js`: responsive PWA interface and browser-local journal.
- `static/manifest.webmanifest`, `static/sw.js`, `static/icons/`: install metadata, offline shell, and app icons.
- `static/vendor/`: pinned ZXing Browser 0.1.5 decoder and its MIT license.
- `.github/workflows/pages.yml`: GitHub Pages deployment workflow.
- `netlify.toml`, `netlify/functions/estimate.mjs`: optional Gemini proxy.
- `app.py`, `test_app.py`: local Python preview and existing backend tests.

Check the Python preview/backend tests with:

```powershell
python -m unittest -v
```
