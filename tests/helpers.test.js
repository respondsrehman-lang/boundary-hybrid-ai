import test from "node:test";
import assert from "node:assert/strict";
import { scanIdentifiers, extractJson } from "../helpers.js";

test("finds and redacts an email address", () => {
  const result = scanIdentifiers("Write to john.doe@example.com today.");
  assert.equal(result.findings[0], "email address");
  assert.match(result.redacted, /\[REDACTED email address\]/);
  assert.doesNotMatch(result.redacted, /john\.doe@example\.com/);
});

test("finds phone numbers and long numbers without double counting", () => {
  const result = scanIdentifiers("Call +1 415 555 0132 or 415-555-0199. Ref 1234567890.");
  assert.ok(result.findings.includes("phone number"));
  assert.ok(result.findings.includes("long number"));
  assert.equal(result.findings.filter((f) => f === "phone number").length, 2);
});

test("finds URLs", () => {
  const result = scanIdentifiers("See https://example.com/a/b for details.");
  assert.ok(result.findings.includes("URL"));
  assert.doesNotMatch(result.redacted, /https:\/\/example\.com/);
});

test("clean text is unchanged", () => {
  const result = scanIdentifiers("Please send the summary tomorrow.");
  assert.equal(result.findings.length, 0);
  assert.equal(result.redacted, "Please send the summary tomorrow.");
});

test("extractJson handles fenced and surrounding text", () => {
  const raw = 'Here you go:\n```json\n{"safe":"hello","changes":[]}\n```';
  assert.deepEqual(extractJson(raw), { safe: "hello", changes: [] });
});

test("extractJson returns null for malformed output", () => {
  assert.equal(extractJson("not json"), null);
});
