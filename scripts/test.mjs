// Unit tests for the rotation logic. Run: node --test scripts/test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pickNext, parseQuotes, lessonPayload, LESSON_INVITES, quoteId, alreadySent } from "./lib.mjs";

function run(items, days, bucket) {
  const out = [];
  for (let i = 0; i < days; i++) { const r = pickNext(items, bucket); out.push(r.item); bucket = r.bucket; }
  return { out, bucket };
}

test("3 stories over 3 days: 3 different, then a new cycle", () => {
  const { out, bucket } = run(["a", "b", "c"], 4, undefined);
  assert.deepEqual(out, ["a", "b", "c", "a"]);
  assert.equal(bucket.cycle, 2);
});

test("story added mid-cycle is sent before the cycle ends", () => {
  let { bucket } = run(["a", "c"], 1, undefined);          // a sent
  const r = run(["a", "b", "c"], 2, bucket);               // b added
  assert.deepEqual(r.out, ["b", "c"]);
  assert.equal(r.bucket.cycle, 1);
});

test("deleted or renamed story does not break the send", () => {
  let { bucket } = run(["a", "b", "c"], 2, undefined);     // a, b sent
  const r = run(["a", "c-renamed"], 2, bucket);            // b deleted, c renamed
  assert.deepEqual(r.out, ["c-renamed", "a"]);
  assert.equal(r.bucket.cycle, 2);
});

test("sentence parsing keeps list lines only", () => {
  assert.deepEqual(parseQuotes("# Title\n\nIntro text\n- One.\r\n-   Two.  \n* Three.\n"), ["One.", "Two.", "Three."]);
});

test("lesson invitations rotate and link to the story", () => {
  const p0 = lessonPayload("01-example", 0), p1 = lessonPayload("01-example", 1);
  assert.notEqual(p0.title, p1.title);
  assert.equal(lessonPayload("x", LESSON_INVITES.length).title, p0.title);
  assert.equal(p0.url, "./?s=01-example");
});

test("sentence fingerprint: stable, short, does not contain the text", () => {
  const q = "Don't worry, be happy.";
  assert.equal(quoteId(q), quoteId(q));
  assert.notEqual(quoteId(q), quoteId(q + " "));
  assert.match(quoteId(q), /^q[0-9a-f]{10}$/);
});

test("public repo: bank/ is git-ignored, state.json holds no sentence text", () => {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  assert.match(fs.readFileSync(path.join(root, ".gitignore"), "utf8"), /^bank\/$/m);
  const state = JSON.parse(fs.readFileSync(path.join(root, "state.json"), "utf8"));
  for (const id of state.quote?.done || []) assert.match(id, /^q[0-9a-f]{10}$/, "sentence text in state.json: " + id);
});

// --- Content checks on the real bank (run before pushing new content) ---
const BANK = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "bank");
const MAX_WORDS = 500; // English story + recipe, title and French part not counted
const FR = /^## En français\s*$/m;

test("bank stories: title, recipe line, at most 500 words, French part", () => {
  const dir = path.join(BANK, "stories");
  const files = fs.readdirSync(dir).filter(f => f.endsWith(".md"));
  assert.ok(files.length > 0, "no story in bank/stories");
  for (const f of files) {
    const md = fs.readFileSync(path.join(dir, f), "utf8").replace(/\r/g, "");
    assert.match(md, /^# .+/m, f + ": missing '# Title'");
    assert.match(md, FR, f + ": missing '## En français'");
    const [en, fr] = md.split(FR);
    assert.match(en, /\*\*Today's recipe:\*\*/, f + ": missing recipe line");
    assert.match(fr, /^### .+/m, f + ": missing French title");
    assert.match(fr, /\*\*La recette du jour :\*\*/, f + ": missing French recipe line");
    const words = en.replace(/^# .+$/m, "").split(/\s+/).filter(Boolean).length;
    assert.ok(words <= MAX_WORDS, `${f}: ${words} words (max ${MAX_WORDS})`);
  }
});

test("bank sentences: short and no duplicates", () => {
  const dir = path.join(BANK, "sentences");
  const all = fs.readdirSync(dir).filter(f => f.endsWith(".md"))
    .flatMap(f => parseQuotes(fs.readFileSync(path.join(dir, f), "utf8")));
  assert.ok(all.length > 0, "no sentence in bank/sentences");
  for (const s of all) assert.ok(s.length <= 100, "too long: " + s);
  assert.equal(new Set(all).size, all.length, "duplicate sentence");
});

test("alreadySent: one sentence and one story a day", () => {
  const s = { history: [{ date: "2026-12-15", mode: "quote", item: "qabc" }] };
  assert.equal(alreadySent(s, "2026-12-15", "quote"), true);
  assert.equal(alreadySent(s, "2026-12-15", "lesson"), false);
  assert.equal(alreadySent(s, "2026-12-16", "quote"), false);
  assert.equal(alreadySent({}, "2026-12-15", "quote"), false);
});
