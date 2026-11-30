# Boundary

A pre-send privacy checker for `#BuildHybridAI 2026`. You paste a draft and a set of private rules; Boundary first runs on your own device to find identifiers and redact them, then uses Firebase AI Logic to rewrite the safe text in the cloud. The UI shows exactly which model handled each step.

## Architecture

- `index.html` / `styles.css` — static UI (liquid-glass cards, two semantic colours: teal = on device, violet = in cloud).
- `app.js` — flow, App Check, model instances, deterministic identifier fallback, history.
- `config.js` — public Firebase web config and reCAPTCHA v3 **site key** (safe to commit).
- `vendor/firebase.bundle.js` — prebuilt Firebase SDK (`app`, `ai`, `app-check`) from `src/firebase-entry.js`; no build step needed to deploy.
- `helpers.js` — pure identifier scan + JSON parser (unit tested).
- `tests/mock-firebase.js` — offline stub used with `?mock=1`.

Firebase AI Logic calls:
- Redaction: `getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE, generationConfig: { responseMimeType: "application/json" } })`.
- Rewrite: `getGenerativeModel(ai, { mode: InferenceMode.PREFER_IN_CLOUD, ... })`.
- `initializeDeviceModel()` is called on the button click (Chrome user-activation requirement) with a download-progress callback.
- `response.inferenceSource` drives the route badge and receipt.

If the on-device model is unavailable, a deterministic local regex scanner still performs the redaction on-device. No raw draft is sent to the cloud.

## Run locally

```bash
python3 -m http.server 8000
# open http://localhost:8000/
```

Use `http://localhost:8000/?mock=1` to exercise the whole UI without Firebase credentials.

## Firebase setup (project `debug-q`)

1. Enable AI Logic: `npx -y firebase-tools@latest init ailogic` from this folder after `firebase login`. This enables `generativelanguage.googleapis.com` and `firebasevertexai.googleapis.com` and allows the Firebase AI Logic API on the web key.
2. App Check is enforced for AI Logic by default. In Google Cloud → **Fraud Defense → reCAPTCHA**, enable the reCAPTCHA Enterprise API and create a **Web**-type score-based key for `respondsrehman-lang.github.io` (no checkbox challenge, no `localhost`). Put the **key** in `config.js`; register the same key at Firebase Console → **Security → App Check → Apps** with the **reCAPTCHA Enterprise** provider. Never commit a secret.
3. Open the app, paste the browser-console debug token into the "App Check debug token" panel, save and reload. Then register that token at Firebase Console → App Check → Apps → ⋮ → Manage debug tokens.
4. For a real hybrid demo use desktop Chrome 139+ with `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` enabled. Pre-download the model from DevTools console with `await LanguageModel.create()` (several minutes, ~4 GB). See `TESTER.md`.

## Deploy

Push this folder to a public GitHub repo with the Apache-2.0 `LICENSE` visible. In the repo, Settings → Pages → Source: deploy from branch `main` / root. The site is then at `https://<user>.github.io/<repo>/` — add that domain to your reCAPTCHA site and to the Firebase App Check web app.

## Develop

```bash
npm install
npm run build     # rebundle vendor/firebase.bundle.js after changing Firebase imports
npm run check     # syntax
npm test          # helper unit tests
```

`config.example.js` documents every required field. The web API key and reCAPTCHA site key are public by design; the App Check secret key and debug token are not.
