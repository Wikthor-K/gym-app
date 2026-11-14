# Gym tracker

A personal training tracker that runs as a Home Screen web app on an iPhone. Static files only: no server, no account, no build step, no dependencies. The program is data (`src/program.js`), the logic is pure functions (`src/logic.js`) tested with `node --test`, and the brief plus every decision taken while building is in `SPEC.md`.

## Deploy (GitHub Pages)

The app is published at <https://wikthor-k.github.io/gym-app/> from the public repository `Wikthor-K/gym-app`. GitHub publishes the `gh-pages` branch automatically, so a deploy is one push that updates both branches:

```
git push origin main main:gh-pages
```

The site updates about a minute later; GitHub serves files with a 10-minute cache. The repository is public, so the code and the program JSON, including the brief text, are public.

If you would rather publish from `main` alone: Settings → Pages → Source "Deploy from a branch" → `main`, `/ (root)` → Save, then delete the `gh-pages` branch and push only `main` from then on.

Keep the URL stable. A different address is a different app with empty storage; if you ever move it, back up first and restore on the new address.

## Install on the iPhone

1. Open the URL in Safari. You see install instructions, not the tracker: nothing is ever logged in a browser tab, because Safari may delete a tab's storage after seven days without use.
2. Tap Share → **Add to Home Screen** → leave **Open as Web App** on → Add.
3. Open **Gym** from the Home Screen. The first launch needs network; after that it opens and works offline.
4. More shows the app version and whether iOS granted persistent storage. Safari decides that by its own rules, so keep backing up either way.

Do not delete the Home Screen icon: that deletes the app's storage. Back up first if you must.

## Back up and restore

- **Back up:** More → Back up → **Copy** (paste into a note) or **Share file** (Save to Files, AirDrop, mail). One JSON file holds the program, the log, bodyweight, sleep answers, flags and state. Home shows a banner when the last backup is more than 14 days old.
- **Restore:** More → Restore → paste the backup or pick the file → Restore… → confirm. This replaces everything in the app.
- Backups carry a `format` number; newer app versions migrate older backups when they load them.

## Weekly report and program update

1. More → Report → pick the range (since the last report, last 7 days, whole block) → **Copy** or **Share file** (`training-report-YYYY-MM-DD.md`). Paste it into the chat with the coach.
2. The coach replies with the full program as JSON with `version` increased by one. More → Update program → paste it (or pick the file) → **Check**. The app refuses anything that is not valid, in one sentence, and otherwise lists the changes in plain words.
3. **Apply** replaces the program and leaves the log untouched. **Undo last update** goes back once.

## How updates reach the phone

1. Change the code, bump `APP_VERSION` in `src/version.js` and `VERSION` in `sw.js` to the same value (a test enforces it), run `node --test`, commit, then `git push origin main main:gh-pages`.
2. The next time the app is opened with network, it downloads the new version in the background. More then shows "Update ready: close and reopen the app".
3. Swipe the app away in the app switcher and open it again. Updates never touch stored data.

## Development

- Tests: `node --test` (Node 20 or newer; on this machine `. ~/.nvm/nvm.sh` first).
- Local preview: `python3 -m http.server 8765` and open <http://127.0.0.1:8765/>. On localhost the Home Screen gate is bypassed and the service worker works.
- Icons: `node tools/make-icons.js` rewrites `icons/`.

## iPhone checklist (SPEC.md section 11, the checks that need the phone)

1. Fresh install: Home shows Session A, round 1. Start: bench press says "2 × 5 @ 60" and every exercise has two set rows.
10. Airplane mode on. More → Report → Copy, paste into Notes: it starts with "# Training report" and ends with the program JSON. Share file → Save to Files: the file is `training-report-YYYY-MM-DD.md`.
11. More → Update program: paste a program with `"version": 2` → Check lists the changes → Apply. Home still shows the same next session and round. Paste broken text → one sentence, nothing changes.
12. Start a session, confirm two sets, swipe the app away, reopen it: the Session screen comes back with both sets and the elapsed time still running.
13. Open the URL in a normal Safari tab: install instructions, not the tracker.
