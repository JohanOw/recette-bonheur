// Picks the next lesson or quote, sends the push, then updates state.json.
// Usage: node scripts/send.mjs --mode lesson            (real send, secrets required)
//        node scripts/send.mjs --mode quote
//        node scripts/send.mjs --mode lesson --dry-run  (shows the choice, sends and writes nothing)
//        add --once to skip when this mode was already sent today (scheduled retries)
// Content bank: bank/stories/*.md (lessons) and bank/sentences/*.md (quick sentences).
// bank/ is the PRIVATE content repo (checked out by the workflow). This repo is public, so:
// never print a sentence or story text, and keep only story names and sentence fingerprints in state.json.
// state.json is written ONLY after a successful push.
import fs from "node:fs";
import path from "node:path";
import { pickNext, parseQuotes, quoteId, lessonPayload, quotePayload, addHistory, alreadySent } from "./lib.mjs";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const mode = args[args.indexOf("--mode") + 1];
if (!args.includes("--mode") || !["lesson", "quote"].includes(mode)) {
  throw new Error("Usage: --mode lesson|quote [--dry-run]");
}

const root = process.cwd();
const statePath = path.join(root, "state.json");
const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, "utf8")) : {};
const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }); // YYYY-MM-DD
if (args.includes("--once") && alreadySent(state, today, mode)) {
  console.log(`Already sent a ${mode} today (${today}): nothing to do.`);
  process.exit(0);
}

// Stories: one .md per story, alphabetical order
const storiesDir = path.join(root, "bank", "stories");
if (!fs.existsSync(storiesDir)) throw new Error("bank/stories/ not found: is the private content repo checked out into bank/?");
const storyNames = fs.readdirSync(storiesDir).filter(f => f.endsWith(".md")).sort().map(f => f.replace(/\.md$/, ""));

let picked, payload, newState;
if (mode === "lesson") {
  if (!storyNames.length) throw new Error("No story in bank/stories/");
  picked = pickNext(storyNames, state.lesson);
  const lessonsSent = (state.history || []).filter(h => h.mode === "lesson").length;
  payload = lessonPayload(picked.item, lessonsSent);
  newState = { ...state, lesson: picked.bucket };
} else {
  // Sentences: every .md in bank/sentences (alphabetical), one "- " line per sentence
  const sDir = path.join(root, "bank", "sentences");
  const quotes = fs.readdirSync(sDir).filter(f => f.endsWith(".md")).sort()
    .flatMap(f => parseQuotes(fs.readFileSync(path.join(sDir, f), "utf8")));
  if (!quotes.length) throw new Error("No sentence in bank/sentences/");
  const byId = new Map(quotes.map(q => [quoteId(q), q]));
  picked = pickNext([...byId.keys()], state.quote);   // rotation on fingerprints, never on the text
  payload = quotePayload(byId.get(picked.item));
  newState = { ...state, quote: picked.bucket };
}

newState = addHistory(newState, { date: today, mode, item: picked.item });

// Public logs: show the choice (story name or sentence fingerprint) and the generic title only.
console.log(`Mode: ${mode} | picked: ${picked.item} | cycle ${picked.bucket.cycle} | title: ${payload.title}`);
if (dryRun) { console.log("Dry run: nothing sent, nothing written."); process.exit(0); }

const { default: webpush } = await import("web-push");
const need = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT", "PUSH_SUBSCRIPTION"];
for (const k of need) if (!process.env[k]) throw new Error("Missing secret: " + k);

webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
try {
  const res = await webpush.sendNotification(JSON.parse(process.env.PUSH_SUBSCRIPTION), JSON.stringify(payload), { TTL: 86400 });
  console.log("Sent, status", res.statusCode);
} catch (e) {
  console.error("Send failed, status", e.statusCode, e.statusCode ? "" : e.message);
  if (e.statusCode === 404 || e.statusCode === 410) console.error("Subscription expired: re-enable notifications in the app and update PUSH_SUBSCRIPTION.");
  process.exit(1); // state.json untouched
}

// Push succeeded: save the rotation state (names and fingerprints only)
fs.writeFileSync(statePath, JSON.stringify(newState, null, 2) + "\n");
console.log("state.json updated.");
