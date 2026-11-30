# Helper instructions (about 5 minutes)

Thanks for helping record the demo. You need a **laptop or desktop** with Chrome — a phone won't work for the on-device part.

1. Open the demo link: `https://<user>.github.io/<repo>/` (or `http://localhost:8000/` if we are together).
2. Update Chrome: `chrome://settings/help`. Need version **139 or newer**.
3. Enable the flag: `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` → **Enabled** → **Relaunch**. (If that flag is missing, look for "Gemma 4 for Built-in AI" instead.)
4. Pre-download the model (this can take several minutes and ~4 GB):
   - Open DevTools (`F12`) → Console.
   - Run `await LanguageModel.availability()`. If it says `downloadable`, run `await LanguageModel.create()`.
   - Wait until it says `available`. Check progress at `chrome://on-device-internals` → Model Status.
5. Back on the page, click **Check this device**. It should say Ready.
6. The draft is pre-filled. Click **Check before sending** in **Hybrid** mode.
7. Record the screen from the moment you click. Show the **ON DEVICE** redaction step, then the **IN CLOUD** rewrite badge and the safe text.
8. Send the recording to me. Do not sign in to anything, and do not paste any keys or tokens into the recording.

If the model never becomes available, tell me — the app still works in cloud-only mode, but the on-device badge needs a working machine.
