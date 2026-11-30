export const InferenceMode = {
  ONLY_ON_DEVICE: "ONLY_ON_DEVICE",
  PREFER_IN_CLOUD: "PREFER_IN_CLOUD"
};

export class GoogleAIBackend {}
export class ReCaptchaEnterpriseProvider { constructor(key) { this.key = key; } }

export function initializeApp(config) { return { config }; }
export function initializeAppCheck() { return { mock: true }; }
export function getAI(app, options) { return { app, options }; }

function valueAfter(prompt, key) {
  const match = new RegExp(`^${key}: ([\\s\\S]*)$`, "m").exec(prompt);
  return match ? match[1] : "";
}

function redact(text) {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED email address]")
    .replace(/https?:\/\/[^\s]+/gi, "[REDACTED URL]")
    .replace(/(?:\+\d[\d\s().-]{7,}\d)/g, "[REDACTED phone number]");
}

export function getGenerativeModel(_ai, config) {
  const mode = config.mode;
  return {
    mode,
    async initializeDeviceModel(onProgress) {
      if (typeof onProgress === "function") onProgress(1);
    },
    async generateContent(prompt) {
      if (mode === InferenceMode.ONLY_ON_DEVICE) {
        const draft = valueAfter(prompt, "Draft");
        const redacted = redact(draft);
        const findings = redacted !== draft ? ["email address", "phone number"] : [];
        return {
          response: {
            inferenceSource: "ON_DEVICE",
            text: () => JSON.stringify({ findings, redacted })
          }
        };
      }
      const redacted = valueAfter(prompt, "Redacted draft");
      const safe = redacted
        .replace(/please send/gi, "please share through the secure channel")
        .replace(/call me on/gi, "reach me on the approved line")
        .replace(/\[REDACTED [^\]]+\]/g, "[identified internally]");
      return {
        response: {
          inferenceSource: "IN_CLOUD",
          text: () => JSON.stringify({
            safe: safe || "No text to rewrite.",
            changes: ["Removed direct identifiers", "Softened the request"]
          })
        }
      };
    }
  };
}
