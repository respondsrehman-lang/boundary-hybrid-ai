# Devpost submission text (draft)

**Boundary — check before you send**

Boundary is a privacy-first pre-send checker. People share drafts containing names, phone numbers, client details and account identifiers without noticing what they are exposing. Boundary reads the draft on the user's own device first, finds and redacts identifiers against private rules the user types in, then sends only the redacted text to the cloud for a clean rewrite. The interface shows a route badge and a privacy receipt for every step, so the user can see exactly where their words went.

**How Firebase AI Logic is used**

Two model instances from the web SDK: one with `ONLY_ON_DEVICE` for redaction and private-rule checking (Gemini Nano via Chrome's Prompt API), and one with `PREFER_IN_CLOUD` for the rewrite. `initializeDeviceModel()` runs on the button click to satisfy Chrome's user-activation requirement, with download progress in the UI. `response.inferenceSource` determines the ON DEVICE / IN CLOUD badge and the receipt. App Check protects both paths. A deterministic on-device regex scanner keeps the redaction working when Nano is unavailable — the raw draft is never sent to the cloud.

**Value proposition**

Most privacy advice asks people to remember what not to type. Boundary puts the check at the moment of sending, on the device where the sensitive text already lives. It is for anyone who sends client, patient or family details over chat — small agencies, freelancers, support teams.

**What was built during the submission period**

New standalone web app: interface, hybrid inference flow, route badges, privacy receipt, local history, deterministic redaction fallback, test harness and submission docs. Visual language adapted from a prior demo (`objection/`) with permission; all application logic is new.

**Repository / demo**

`https://github.com/<user>/<repo>` · live demo: `https://<user>.github.io/<repo>/`

**Demo video script (≤3 min)**

- 0:00–0:20 — "This is Boundary. It checks a message before you send it — the sensitive part never leaves your machine. I'll paste a draft with an email, a phone number and a client name."
- 0:20–0:55 — Show the draft and private rules. Switch to "On-device only", click **Check before sending**. If the model is downloaded, show the ON DEVICE badge and the redacted text. Point at the receipt: "raw draft: never left this device."
- 0:55–1:35 — Switch to "Hybrid". Run again. Show the redaction happening on-device, then the IN CLOUD badge for the rewrite and the clean safe text. Emphasise: "only the redacted text went to the cloud."
- 1:35–2:00 — Show the "Check this device" preflight and explain Chrome 139+ / flag / model download for the on-device path.
- 2:00–2:30 — Show history, copy button, and the GitHub repo + LICENSE.
- 2:30–2:55 — Close on the idea: "a privacy check at the moment you send, with proof of where every word went."

The sample draft is synthetic. All model output in the video is from Firebase AI Logic; no other model API is called.

**Notes**

Judges can test at the live URL. If testing locally, follow `README.md`; the App Check debug token is accepted under the contest rules and is never present in the repo.
