// Pure helpers (no network, no file writes) so they can be unit-tested.
// Used by scripts/send.mjs and scripts/test.mjs.
import { createHash } from "node:crypto";

// The public repo must never hold a sentence's text (state.json and the Action logs are public).
// A sentence is tracked by a short fingerprint of its text instead.
export function quoteId(quote) {
  return "q" + createHash("sha256").update(quote).digest("hex").slice(0, 10);
}

// Picks the next item of a cycle.
// items: current list (stories or quotes). bucket: { cycle, done: [] } from state.json.
// Rules: every item is sent once per cycle; an item added mid-cycle joins the current cycle;
// a deleted or renamed item is simply ignored. Returns { item, bucket } (bucket = new value).
export function pickNext(items, bucket) {
  if (!items.length) throw new Error("Nothing to pick from");
  const cycle = bucket?.cycle || 1;
  const done = (bucket?.done || []).filter(x => items.includes(x));
  let remaining = items.filter(x => !done.includes(x));
  if (remaining.length) {
    const item = remaining[0];
    return { item, bucket: { cycle, done: [...done, item] } };
  }
  const item = items[0];
  return { item, bucket: { cycle: cycle + 1, done: [item] } };
}

// quotes.md: one sentence per list line ("- ..."). Other lines are ignored (title, comments).
export function parseQuotes(md) {
  return md.replace(/\r/g, "").split("\n")
    .map(l => l.match(/^\s*[-*]\s+(.+?)\s*$/))
    .filter(Boolean).map(m => m[1]);
}

// Story title = first "# " line, or the file name.
export function storyTitle(md, fallback) {
  const m = md.replace(/\r/g, "").match(/^# (.+)$/m);
  return m ? m[1].trim() : fallback;
}

// Invitations for the lesson notification (title + body). Rotates with the number of lessons sent.
export const LESSON_INVITES = [
  ["Time for your happiness lesson 🌱", "One short story, two minutes. Tap to listen."],
  ["Your daily dose of happy is ready ☀️", "Grab a coffee and tap to hear today's story."],
  ["Happiness lesson, served fresh 🍋", "A tiny story is waiting for you."],
  ["Two minutes for yourself? 🎧", "Today's happiness lesson is ready."],
  ["Story time 📖", "Your happiness lesson of the day. Tap and listen."],
  ["Pause. Breathe. Listen. 🌿", "Today's little lesson is waiting."]
];

export function lessonPayload(storyName, lessonsSent) {
  const [title, body] = LESSON_INVITES[lessonsSent % LESSON_INVITES.length];
  return { title, body, url: "./?s=" + encodeURIComponent(storyName) };
}

export function quotePayload(quote) {
  return { title: "Recipe for Happiness", body: quote, url: "./" };
}

// Adds a history entry and keeps the last 400 (about 200 days with 2 sends a day).
export function addHistory(state, entry) {
  const history = [...(state.history || []), entry].slice(-400);
  return { ...state, history };
}

// True if this mode was already sent on this Paris date (used by scheduled retries).
export function alreadySent(state, date, mode) {
  return (state.history || []).some(h => h.date === date && h.mode === mode);
}
