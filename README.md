# Recipe for Happiness

Personal iPhone PWA. Two notifications a day:

- **Morning (07:43 Paris, winter):** an invitation like "Time for your happiness lesson 🌱". Tap it: the app opens on today's story, tap **Listen** and the phone reads it aloud.
- **Afternoon (15:07 Paris, winter):** one quick sentence like "Don't worry, be happy." Nothing more to do.

Hosting: GitHub Pages (free). Sending: GitHub Actions (cron) + Web Push. Voice: the iPhone's own English voice (free, offline).

## Two repos: public app, private content

| Repo | Visibility | Holds |
|---|---|---|
| `recette-bonheur` (this folder) | **public** (needed for free GitHub Pages) | the app, the scripts, the workflow, `state.json` |
| `recette-bonheur-content` (the `bank/` folder) | **private** | `stories/` and `sentences/` |

- `bank/` is git-ignored here. It is its own git repo, pushed to the private repo.
- **The app** reads the stories from the private repo through the GitHub API, with a read-only token that you paste once on the iPhone. The token is saved on the phone only. Each story opened is also saved on the phone, so it still works offline.
- **The workflow** checks out the private repo into `bank/` with the same read-only token (secret `CONTENT_TOKEN`).
- **What stays public:** story file names (e.g. `02-the-wrecked-car`) in `state.json`. Sentences are tracked by a fingerprint (`q` + 10 hex characters), never by their text. The Action logs show only the story name or fingerprint and the generic notification title.

## Content

| What | Where | Rule |
|---|---|---|
| Stories (lessons) | `bank/stories/*.md`, one file per story, max 500 characters (story + recipe, title not counted) | Sent in alphabetical order, each once per cycle |
| Quick sentences | `bank/sentences/*.md`, one file per theme, one `- ` line per sentence | Files in alphabetical order, lines in file order, each once per cycle |
| Lesson invitations | `LESSON_INVITES` in `scripts/lib.mjs` | Rotate automatically |

Story format, e.g. `bank/stories/03-late-in-the-rain.md`:

```markdown
# Story title

The story, in short paragraphs.

**Today's recipe:** the idea to keep.
```

A story or sentence added mid-cycle joins the current cycle. Deleting or renaming one does not break anything.

Before pushing new content, run `node --test scripts/test.mjs`: it checks every story has a title, a recipe line and at most 500 characters, and that sentences are short and not duplicated.

Content source: retold in our own words from *Solve for Happy* (Mo Gawdat). The stories and sentences live only in the **private** repo; the book files themselves stay outside both repos.

To publish new content: edit in `bank/`, run the tests, then commit and push **from `bank/`** (it goes to the private repo).

`state.json` keeps the rotation and the send history. The Action updates and commits it **only after a successful push**. Do not edit it by hand unless you want to reset the rotation.

## Setup (once, about 30 min)

1. **Repositories.**
   1. Create a **private** repo `recette-bonheur-content`, empty. Push the content of `bank/` to it, from inside `bank/` (`git init`, add, commit, add the remote, push). Its root must hold `stories/` and `sentences/`.
   2. Create a **public** repo `recette-bonheur` and push this folder. Before the first push, run `git status` and check that **no file under `bank/` is listed** (`bank/` is in `.gitignore`).
2. **One read-only token.** GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token:
   - Repository access: **Only select repositories** → `recette-bonheur-content`
   - Permissions: **Contents: Read-only** (Metadata: read-only is added automatically). Nothing else.
   - Expiration: your choice. "No expiration" is allowed for a personal account; a 1-year date is safer. GitHub also deletes tokens unused for a year.
   - The same token is used twice: on the iPhone (step 5) and as the workflow secret `CONTENT_TOKEN` (step 6). Keep it in your password manager. If you revoke it, create a new one and update both places.
3. **VAPID keys.** On your PC (PowerShell, Node.js installed): `npx web-push generate-vapid-keys`. The private key goes **only** into GitHub secrets, never into the code.
4. **`config.js`.** Fill in your GitHub username, the content repo name (`contentRepo`) and the **public** VAPID key. Never a token. Commit and push.
5. **GitHub Pages.** Settings → Pages → Source: `Deploy from a branch` → `main`, `/ (root)`. Address: `https://YOUR-USERNAME.github.io/recette-bonheur/`
6. **iPhone.**
   1. Open the address in **Safari**
   2. Share → **Add to Home Screen**
   3. Open the app **from the icon** (required for notifications on iOS). The home-screen app has its own storage, separate from Safari: paste the token here, not in Safari.
   4. "Connect your stories": paste **the token** → Save. A story appears.
   5. Bottom of the page: "Notification settings" → **Turn on daily notifications** → Allow
   6. Copy the JSON text shown (send it to yourself by mail or Notes)
7. **GitHub secrets** (in the public repo). Settings → Secrets and variables → Actions → New repository secret:

   | Name | Value |
   |---|---|
   | `VAPID_PUBLIC_KEY` | public key |
   | `VAPID_PRIVATE_KEY` | private key |
   | `VAPID_SUBJECT` | `mailto:your@email` |
   | `PUSH_SUBSCRIPTION` | the JSON from step 6 |
   | `CONTENT_TOKEN` | **the same token** |

   If the private repo has another name or owner, add a repository **variable** (not secret) `CONTENT_REPO` = `owner/name`.
8. **Better voice (free).** iPhone Settings → Accessibility → Spoken Content → Voices → English → download a voice marked **Premium** or **Enhanced**. The app picks it automatically.
9. **Test.** Actions → "Daily happiness" → **Run workflow**:
   - `dry_run` ticked (default): shows what would be sent, sends nothing, commits nothing.
   - `dry_run` unticked: real send. **It counts in the cycle**, like a scheduled send.

Local checks (no send): `node --test scripts/test.mjs` and `node scripts/send.mjs --mode lesson --dry-run`

## Change the times

`.github/workflows/daily.yml`, the two `cron` lines. Times are **UTC** (Paris = UTC+1 in winter, UTC+2 in summer). If you change the quote cron, change the same string in the `MODE` line.

## Known limits

- **Delay:** GitHub does not guarantee the exact time of scheduled runs (often a few minutes late, sometimes more).
- **60-day inactivity:** on a public repo, GitHub disables scheduled workflows after 60 days without activity. The daily `state.json` commit should prevent it (not verified: check that the workflow is still enabled after 2 months).
- **Expired subscription:** if you remove the app from the home screen or iOS drops the subscription, the Action fails (status 404/410) and `state.json` is not changed. Turn notifications on again in the app and replace `PUSH_SUBSCRIPTION`.
- **Voice starts on tap only:** iOS does not let a page speak on its own. Tap **Listen**.
- **Token on the phone:** anyone who opens the app on your unlocked phone could extract the token. It only reads the private content repo. If the phone is lost: GitHub → Fine-grained tokens → revoke the token, then create a new one and put it on the phone and in the `CONTENT_TOKEN` secret (daily notifications stop until the secret is updated).
- **Token expired or revoked:** the app shows "Token refused or expired". Create a new token, paste it in the app and update the `CONTENT_TOKEN` secret. Stories already opened still show offline.
- **First open needs the internet:** a story never opened before cannot load offline.
- **"Another one" list:** read live from the private repo (the last list is kept for offline use).

## Test checklist

- [ ] The public repo on GitHub has no `bank/` folder and no story text
- [ ] The page asks for the token, then shows a story
- [ ] Airplane mode: a story already opened still shows
- [ ] Action log of a real quote send shows a fingerprint, not the sentence
- [ ] The app installs from Safari and opens full screen from the icon
- [ ] "Listen" reads the story in English
- [ ] The subscription JSON appears after allowing notifications
- [ ] Run workflow (lesson, real) → notification arrives; tap opens the right story
- [ ] Run workflow (quote, real) → quick sentence arrives
- [ ] Next day: both notifications arrive on their own
- [ ] With 3 stories, 3 lessons give 3 different stories, then a new cycle
- [ ] A failed send does not change `state.json`
- [ ] A `dry_run` sends nothing and commits nothing
