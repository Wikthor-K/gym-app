# Build me a minimalist training tracker for my iPhone

I want a small personal web app that runs my lifting program. I'm the only user. Please read this whole brief before writing any code, then follow section 3 for how to work with me.

## 1. What it is

A tracker I open at the gym at 21:00, tired after a day of studying. It tells me which session is next, shows what to lift, records what I did, and once a week exports a report that I paste into a chat with an AI coach. The coach replies with an updated program, which I paste back into the app. The program is data, not code.

## 2. Non-negotiables

- **iPhone, as a Home Screen web app.** Not a native app and not the App Store. Static files only: no server, no account, no analytics, no third-party requests.
- **Works offline.** The gym has poor signal.
- **My data stays on the phone** and leaves only through the export buttons. It has to survive for months, because losing the log breaks the coaching loop.
- **Minimal.** Three screens: Home, Session, More. No charts, no notifications, no social features, no exercise library, no onboarding flow, no settings beyond the ones named here. A normal set is logged with one tap.
- **Plain HTML, CSS and JavaScript** (ES modules). No framework, no build step, no runtime dependencies, no CDN. If you think a dependency removes real complexity, ask first.
- **Ask before adding anything this brief doesn't mention.** I would rather have less.

## 3. How to work with me

1. Reply first with a plan of at most 15 lines and at most five questions. Ask which iOS version I have and which accounts I have for hosting.
2. Check the platform notes in section 4 against current Apple and WebKit documentation before relying on them, and tell me what you found. If you can't check, say so and build defensively.
3. Build in this order: logic module with tests, then the Session and Home screens, then storage and offline, then export, import and backup, then deployment. Keep all program logic in one module of pure functions, tested with `node --test`.
4. After each step, tell me exactly how to check it on my iPhone.
5. Save this brief as `SPEC.md` in the repo and update it when we change a decision.
6. Finish with a short README: how to deploy, how to install on the iPhone, how to back up and restore.

## 4. Platform notes (true as far as I know in November 2026; verify)

- A site added to the Home Screen from Safari opens as a standalone web app. This works in the EU, where I live.
- Safari deletes script-writable storage of ordinary sites after seven days without use. Home Screen web apps are exempt, and they have their own storage, separate from Safari's. So detect standalone mode, and in a normal browser tab show only "Add to Home Screen" instructions. Never let me log data in a tab.
- Call `navigator.storage.persist()` and show the result in More.
- A service worker needs HTTPS, so the app needs free static hosting. Recommend the simplest option, tell me whether my code has to be public there, and walk me through it.
- Sharing files out through the share sheet (`navigator.share` with files) works. Receiving shared files does not, so import happens by pasting text or picking a file.
- Clipboard writes must come directly from a tap.
- There is no vibration API. The rest timer is visual only.
- If Screen Wake Lock is available, keep the screen on during a session.
- App updates must never touch stored data. Show the app version in More and tell me how updates reach the phone.

## 5. The program

This JSON ships inside the app as the initial program. Everything the app shows comes from it. Field meanings are in `schemaNotes` and section 6.

```json
{
  "schema": 1,
  "version": 1,
  "name": "Winter Block: Bench 100, Arms, Pull-ups",
  "start": "2026-11-16",
  "brief": "Lifter: 20 y, 178 cm, about 70 kg, 1-2 years of training, coming back from 3-4 patchy months. Priorities: 1) aesthetics, arms first; 2) bench press 100 kg; 3) strict pull-ups with clean form. Wants to train as little as needed: three sessions per round, run as a queue A > B > C, about 2 h 40 in total. Weeknight sessions start at 21:00 after studying and must end by 22:00 (asleep by midnight). Session C is meant for a weekend daytime. Social plans come first; sessions then move to the next free slot. Floor: two sessions in any seven days. Running is paused and restarts in March 2027.",
  "schemaNotes": "sessions[].exercises[] run in order. Exercises sharing a block number (1a/1b) are alternated set by set. type: 'load' = weight x reps with double progression; 'bench_path' = weight comes from bench.*; 'derived' = factor x this round's bench_path weight, rounded to step; 'bodyweight' = reps only, optional added kg; 'practice' = reps only, never progressed. reps = [min, max]. step = smallest weight increase in kg. rest = seconds. firstOffsetKg = first-ever suggestion relative to the bench_path weight. bench.build is consumed one entry per build round (see app logic). bench.test offsets are relative to the last build weight. setChanges raise set counts from a round on, unless an elbow flag was logged in the two rounds before. rounds.* name the special rounds. time.* are local clock times.",
  "time": { "latestStart": "21:10", "outBy": "22:00", "shortVersionFrom": "20:00" },
  "rounds": {
    "total": 14,
    "reentry": [1, 2],
    "deload": 8,
    "test": 14,
    "checkIn": [3, 6, 9, 12, 14],
    "sleepCheck": [1, 2]
  },
  "phaseCues": {
    "1": "Two sets per exercise. Three reps in reserve on everything.",
    "2": "All sets. Two reps in reserve.",
    "8": "Deload: two sets per exercise, nothing close to failure.",
    "14": "Test round."
  },
  "bench": {
    "offsetKg": 0,
    "reentry": [
      { "round": 1, "sets": 2, "reps": [5, 5], "kg": 60 },
      { "round": 2, "sets": 4, "reps": [5, 5], "kg": 65 }
    ],
    "build": [67.5, 70, 72.5, 75, 77.5, 77.5, 80, 80, 82.5, 82.5],
    "deload": { "sets": 2, "reps": [3, 3], "kg": 70 },
    "test": { "singlesOffsetKg": [-2.5, 2.5, 7.5], "optionalOffsetKg": [10, 12.5] }
  },
  "queue": ["A", "B", "C"],
  "sessions": [
    {
      "id": "A",
      "name": "Heavy bench and pull-ups",
      "minutes": 50,
      "exercises": [
        { "id": "bench", "name": "Bench press", "block": "1a", "type": "bench_path", "sets": 4, "reps": [3, 5], "step": 2.5, "rest": 90, "cue": "Rack with safeties. Aim for 5. Always leave one rep in the tank." },
        { "id": "pullup", "name": "Pull-up, strict", "block": "1b", "type": "bodyweight", "sets": 4, "reps": [5, 8], "step": 2.5, "rest": 90, "cue": "Dead hang. No swing. Chin over the bar. Two seconds down. The set ends at the first rep that looks different." },
        { "id": "oh_tri_ext", "name": "Overhead triceps extension", "block": "2a", "type": "load", "sets": 3, "reps": [10, 12], "step": 1, "rest": 60, "cue": "Cable or dumbbell. Two seconds down." },
        { "id": "incline_curl", "name": "Incline dumbbell curl", "block": "2b", "type": "load", "sets": 3, "reps": [10, 12], "step": 1, "rest": 60, "cue": "Arms behind the torso, full stretch. Two seconds down." },
        { "id": "lateral_raise", "name": "Lateral raise", "block": "3", "type": "load", "sets": 3, "reps": [12, 15], "step": 1, "rest": 60, "cue": "" }
      ]
    },
    {
      "id": "B",
      "name": "Paused bench, back, legs",
      "minutes": 50,
      "exercises": [
        { "id": "paused_bench", "name": "Paused bench press", "block": "1a", "type": "derived", "factor": 0.85, "sets": 3, "reps": [6, 8], "step": 2.5, "rest": 90, "cue": "One-second stop on the chest. One rep in the tank." },
        { "id": "chest_row", "name": "Chest-supported row", "block": "1b", "type": "load", "sets": 3, "reps": [8, 10], "step": 2.5, "rest": 90, "cue": "Last set one or two reps from failure." },
        { "id": "leg_press", "name": "Leg press (or squat)", "block": "2", "type": "load", "sets": 3, "reps": [6, 8], "step": 5, "rest": 150, "cue": "Last set one or two reps from failure." },
        { "id": "rdl", "name": "Romanian deadlift", "block": "3", "type": "load", "sets": 2, "reps": [8, 10], "step": 2.5, "rest": 120, "cue": "" },
        { "id": "calf_raise", "name": "Calf raise", "block": "4a", "type": "load", "sets": 3, "reps": [12, 15], "step": 2.5, "rest": 60, "cue": "" },
        { "id": "pullup_practice", "name": "Pull-up practice", "block": "4b", "type": "practice", "sets": 3, "reps": [3, 5], "rest": 60, "cue": "Three seconds down, one-second hold at the top. Far from failure." }
      ]
    },
    {
      "id": "C",
      "name": "Arms and delts",
      "minutes": 60,
      "shortVersionDropsBlocks": ["4"],
      "exercises": [
        { "id": "cg_bench", "name": "Close-grip bench press (or weighted dip)", "block": "1a", "type": "load", "firstOffsetKg": -15, "sets": 3, "reps": [6, 8], "step": 2.5, "rest": 90, "cue": "One rep in the tank." },
        { "id": "chinup", "name": "Chin-up, strict, underhand", "block": "1b", "type": "bodyweight", "sets": 3, "reps": [5, 8], "step": 2.5, "rest": 90, "cue": "Same standard as pull-ups." },
        { "id": "ez_curl", "name": "EZ-bar curl", "block": "2a", "type": "load", "sets": 3, "reps": [6, 10], "step": 1, "rest": 60, "cue": "Heaviest curl of the round. Two seconds down." },
        { "id": "oh_cable_ext", "name": "Overhead cable extension", "block": "2b", "type": "load", "sets": 3, "reps": [10, 12], "step": 1, "rest": 60, "cue": "Two seconds down." },
        { "id": "lateral_raise", "name": "Lateral raise", "block": "3a", "type": "load", "sets": 4, "reps": [12, 15], "step": 1, "rest": 60, "cue": "" },
        { "id": "face_pull", "name": "Face pull (or rear-delt fly)", "block": "3b", "type": "load", "sets": 3, "reps": [15, 20], "step": 1, "rest": 60, "cue": "" },
        { "id": "hammer_curl", "name": "Hammer curl", "block": "4a", "type": "load", "sets": 2, "reps": [10, 12], "step": 1, "rest": 60, "cue": "Two seconds down." },
        { "id": "pushdown", "name": "Rope pushdown", "block": "4b", "type": "load", "sets": 2, "reps": [12, 15], "step": 1, "rest": 60, "cue": "Two seconds down." }
      ]
    }
  ],
  "armExercises": ["oh_tri_ext", "incline_curl", "ez_curl", "oh_cable_ext", "hammer_curl", "pushdown"],
  "setChanges": [
    { "fromRound": 7, "session": "C", "exercise": "ez_curl", "sets": 4 },
    { "fromRound": 7, "session": "C", "exercise": "oh_cable_ext", "sets": 4 },
    { "fromRound": 10, "session": "C", "exercise": "hammer_curl", "sets": 3 },
    { "fromRound": 10, "session": "C", "exercise": "pushdown", "sets": 3 }
  ],
  "minimalMode": {
    "queue": ["A", "B"],
    "addToB": [
      { "exercise": "incline_curl", "block": "5a", "sets": 2 },
      { "exercise": "pushdown", "block": "5b", "sets": 2 }
    ]
  }
}
```

## 6. Logic

### 6.1 Queue and rounds

- State: `round` and the position in `queue`. A round is one pass through the queue. Finishing the last session of the queue starts the next round.
- The queue ignores the calendar. A session I haven't done is simply still next. There is no "missed" state and nothing to catch up.
- More has manual overrides: set the round and the next session, skip the deload, start the test round now, edit or delete the last logged session.

### 6.2 Targets and logging

For each exercise show last time's sets (weight × reps) and one target line for today.

- **`load`:** double progression. If every set last time reached the top of the rep range, suggest weight + `step` and the bottom of the range. Otherwise suggest the same weight and "beat last time". The first time ever, the field is empty and I type a weight. Exception: an exercise with `firstOffsetKg` starts at this round's bench weight plus that offset.
- **`bodyweight`:** the same with reps. When every set reaches the top of the range, suggest adding `step` kg and restarting at the bottom.
- **`practice`:** show the rep target only. One tap confirms.
- **`derived`:** `factor` × this round's bench weight, rounded to `step`.
- "Last time" means the most recent occurrence of that exercise `id` in any session.
- Inputs are prefilled with the target. One tap confirms a set. Steppers adjust weight (± `step`) and reps (± 1), and I can also type. The next set is prefilled with what I just did.
- In a paired block the app walks me through a, b, a, b and highlights the next set.
- After each confirmed set a visual countdown runs for the exercise's `rest`.
- A set is saved the moment I confirm it. If the app is closed mid-session, it resumes where I was.

### 6.3 Bench path (Session A bench)

- Weight = table value + `bench.offsetKg`. The offset is a setting in More, for the case that my old working weight wasn't 75 kg.
- Rounds 1–2 use `bench.reentry`. The deload round uses `bench.deload`. The test round is described in 6.4.
- Every other round: 4 sets of 3–5 at `bench.build[pointer]`. The pointer starts at 0 in round 3. After each such session:
  - any set under 3 reps: the pointer stays, so the weight repeats;
  - every set reached 5: the pointer moves to the next entry that is heavier than today's weight;
  - otherwise: pointer + 1.
- Past the end of the list: add 2.5 kg after a session where every set reached 5, otherwise repeat.
- Easy days and the deload never move the pointer.

### 6.4 Special rounds

- **Round 1:** every exercise is capped at two sets. Show the phase cue. No targets except the bench-based ones (`bench_path`, `derived`, `firstOffsetKg`); I enter the other weights.
- **Round 2:** full sets. Target = round 1 weight × 1.1, rounded to `step`. Bodyweight exercises keep round 1's reps as the target. Bench comes from the path.
- **Deload round:** two sets per exercise at the last used weights and the bottom of the rep range. Results don't change any progression state. When the deload round becomes next, and there was a gap of five or more days between two sessions since round 6 began, ask once: "Count that break as your deload and skip to round 9?"
- **Test round, Session A:** bench singles at the last build weight plus each value in `singlesOffsetKg`, then the `optionalOffsetKg` singles with the line "Only if the last single moved fast. No grinding without a spotter." Then one maximum set of strict pull-ups with the line "Film it from the side." Nothing else.
- **Test round, Sessions B and C:** two sets per exercise.
- "Start test round now" in More jumps straight to the test round.
- After the test round, show "Block finished. Export your report." If I keep training, continue the queue with the normal rules.

### 6.5 Easy day

- A toggle on the start screen. It switches on automatically when the previous session was on the previous calendar day. I also use it after a short night or drinks.
- On an easy day every target equals last time's weight and reps, nothing increases, and the results change no progression state. The report flags it.
- Show the line "Easy day: repeat last time's numbers."

### 6.6 Clock rules

- Starting Session A or B after `time.latestStart`: show "You won't be out by 22:00. Take tomorrow?" with the choices "Train anyway" and "Not today". "Not today" changes nothing.
- Starting Session C from `time.shortVersionFrom` onwards: preselect the short version, which removes the blocks in `shortVersionDropsBlocks`. I can switch it back. After `latestStart`, show the same warning as above.
- During a session, show the elapsed time. After 21:45, add a quiet "Out by 22:00" line.
- Record the start and end time of every session.

### 6.7 Arm sets and elbows

- The finish screen has an optional short note and a checkbox "Elbow ache today".
- `setChanges` apply from their round on, unless an elbow flag was logged in the two rounds before. When they are blocked, say so once: "Arm sets stay as they are: elbow flag."
- For 14 days after an elbow flag, exercises in `armExercises` show one set fewer, and sessions A and C show the line "Elbow rule: cable curl instead of the EZ-bar, one set fewer on arm work."

### 6.8 Floor and minimal mode

- Home shows "Last 7 days: N sessions". Under two, once the block is at least seven days old, the line turns amber and adds "Floor is two in seven days."
- If the last two seven-day windows both had fewer than two sessions, offer minimal mode once. Minimal mode uses `minimalMode.queue` and appends `minimalMode.addToB` to Session B. It is a toggle in More.

### 6.9 Bodyweight

- Home has a quick entry "Weight this morning".
- Weekly average from Monday to Sunday, valid from three entries. Show this week, last week and the target of +0.25 kg a week.
- Two valid weeks in a row with a gain under 0.1 kg: "Add about 150 kcal a day." A gain above 0.4 kg in a week: "Take about 150 kcal off."

### 6.10 Sleep check

- Only during the rounds in `rounds.sleepCheck`. Home asks "Fell asleep last night around?" with the presets 23:30, 00:00, 00:30 and 01:00 plus a custom time. Answering is optional.
- Compare nights after a session with other nights. With three or more entries each: if gym nights average later than 00:30, or at least 30 minutes later than the others, show "Gym nights are costing sleep. Start at 20:00–20:30 or move one weeknight session to the daytime."
- The question disappears when those rounds are over.

### 6.11 Check-ins

In the rounds listed in `rounds.checkIn`:

- Session A shows "Film one pull-up set from the side today."
- After Session C, ask for "Flexed arm, cold, same spot (cm)".

## 7. Screens

- **Home:** one card with the next session, round, phase cue and a Start button. Below it, plain lines: last session (days ago), last 7 days, bodyweight entry, the sleep question when active, and at most one banner at a time (backup due, minimal mode offer).
- **Session:** blocks in order, exercises with cue, last time and target, set rows, rest countdown, elapsed time, Finish.
- **More:** Report, Update program, Back up, Restore, bench offset, minimal mode, the manual overrides from 6.1, storage persistence status, app version.

Design: dark, high contrast, system font, text at least 17 px, tap targets at least 48 px, portrait, usable with one thumb, no animations. Numeric keypad for number fields. English.

## 8. Weekly report (export)

More → Report builds a Markdown report covering everything since the last report. I can also choose the last 7 days or the whole block. Two buttons: **Copy** (clipboard) and **Share file** (share sheet, file name `training-report-YYYY-MM-DD.md`). Both must work offline in the installed app.

The report has to make sense to an assistant that knows nothing about me, so it carries its own context and the full program. Use this shape:

````markdown
# Training report · 30 Nov – 6 Dec 2026

Program: Winter Block v1 · round 3 · exported 2026-12-06

## For the assistant reading this

[the program's "brief" text]

Please review this report and adapt my program. Keep three sessions per round and the time budget. Change weights, sets, reps or exercises only where the log justifies it, and give the reason in two or three lines. Reply with (1) a short verdict and (2) the full updated program as JSON in exactly the schema at the end of this report, with "version" increased by one, so I can paste it into my tracker.

## Summary

- Sessions: A Tue 1 Dec 21:02–21:47 · B Thu 3 Dec 21:05–21:52 · C Sat 5 Dec 11:10–12:08
- Last 7 days: 3 sessions · back-to-back days: 0 · easy days: 0 · started after 21:10: 0 · short versions: 0
- Bench pointer: 70 kg next · offset 0 kg
- Bodyweight: 70.4 kg average (4 entries) · last week 70.2
- Flags: elbow ache none · sets under range: paused bench, set 3 (5 reps)
- Sleep check: gym nights 00:10 (3) · other nights 23:55 (4)
- Check-in: flexed arm 34.5 cm

## Sessions

### A · Tue 1 Dec · 21:02–21:47 · round 3

| Exercise | Target | Done |
|---|---|---|
| Bench press | 4 × 3–5 @ 67.5 | 67.5 × 5, 5, 5, 5 |
| Pull-up, strict | 4 × 5–8 | BW × 7, 6, 6, 5 |

Note: bench felt easy.

## Program

```json
{ ...the full current program JSON... }
```
````

Leave out summary lines that have no data.

## 9. Program update (import)

More → Update program: I paste JSON from the coach.

- Validate before anything changes: `schema` matches, `version` is higher than the current one, every referenced exercise id exists, numbers are sane (sets 1–6, reps 1–30, rest 0–300), valid JSON. On failure, say what is wrong in one sentence and change nothing.
- Then list the changes in plain words, for example "Session A: lateral raise 3 → 4 sets", with Apply and Cancel.
- Applying never touches the log. History is matched by exercise `id`. A new id starts without history. Round, queue position and bench pointer stay as they are unless the JSON contains `"resetTo": { "round": 5, "next": "A" }`.
- Keep the previous program so that "Undo last update" is possible once.

## 10. Backup and restore

- **Back up:** one JSON file with everything (program, log, bodyweight, flags, state), through Copy and Share file.
- **Restore:** paste or pick the file, confirm, replace everything.
- Home shows a banner when the last backup is more than 14 days old.
- Stored data carries a format version, and newer app versions migrate older data.

## 11. Acceptance checks

1. A fresh install shows Session A, round 1, bench 2 × 5 @ 60 kg, and two sets for every exercise.
2. After A, B and C in round 1, Home shows Session A, round 2, bench 4 × 5 @ 65 kg, and other targets at about 110% of round 1.
3. Round 7 bench at 77.5 kg with sets of 5, 4, 4, 3 leads to 77.5 kg in round 9. With 5, 5, 5, 5 it leads to 80 kg.
4. Any bench set of 2 reps makes the next build round repeat the weight.
5. Round 8 shows two sets per exercise and bench 2 × 3 @ 70 kg, and changes no targets for round 9.
6. A session logged yesterday makes today start as an easy day with last time's numbers and no increases.
7. Starting Session B at 21:20 shows the "Take tomorrow?" line.
8. Starting Session C at 20:30 preselects the short version without block 4.
9. An elbow flag in round 6 keeps the EZ-bar curl at three sets in round 7.
10. The report exports through Copy and Share file from the installed app in airplane mode, and it ends with the program JSON.
11. Pasting a program with `version` 2 shows the changes, applies them and leaves the log untouched. Pasting broken JSON changes nothing.
12. Closing the app mid-session and reopening it resumes the session with all confirmed sets.
13. Opening the URL in a normal Safari tab shows install instructions, not the tracker.
14. `node --test` passes for the logic module, including checks 2 to 9.

## 12. Out of scope

Charts, notifications, accounts, sync, calendar integration, exercise videos, plate calculator, rest-timer sounds, Apple Health, nutrition tracking, Android polish, theming.

---

## 13. Decisions log

Added during implementation. The brief above is the original; this section records what was decided, checked or changed, newest last.

### 2026-11-14 · Platform notes verified against WebKit and Apple sources

- EU Home Screen web apps: reinstated in iOS 17.4 final (WebKit only). iOS 26 opens every site added to the Home Screen as a web app by default, with an "Open as Web App" toggle. The phone runs iOS 26.
- 7-day storage cap: confirmed for Safari sites. Home Screen web apps keep their own counter tied to actual use and have storage separate from Safari. The app never logs in a tab.
- `navigator.storage.persist()`: supported since Safari 17. WebKit grants it by heuristics (Home Screen web app among them), but an open WebKit bug (271401) makes it return false even when data is kept. The app shows the honest result and does not rely on it.
- Screen Wake Lock: shipped in Safari 16.4, broken inside Home Screen web apps until iOS 18.4 (WebKit bug 254545). Works on iOS 26. Feature-detected and re-requested when the app returns to the foreground.
- Web Share with files: works; files and text cannot go in one call, so the file is shared alone. Web Share Target is unsupported, so import is paste or file picker.
- Clipboard: `writeText` runs synchronously inside the tap handler, with a fallback box if it fails.
- Vibration API: not in WebKit. The rest timer is visual only.
- Hosting: GitHub Pages on the free plan, so the repository is public (including this program JSON).

### 2026-11-14 · Implementation decisions

- Storage is `localStorage`: one key, the whole state as JSON with a `format` number. A set is written synchronously when confirmed.
- The bench pointer and the last build weight are never stored. They are replayed from the log, so editing or deleting a session cannot leave them inconsistent.
- Rest and elapsed timers are computed from stored timestamps, so they survive iOS reloading the page.
- "Last time" shown = most recent occurrence of the exercise id anywhere. Progression reference = most recent occurrence in a normal session (not easy, not deload, not test). Working weight = heaviest set of that occurrence.
- `setChanges` are blocked in round R when an elbow flag was logged in round R-1 or R-2.
- The "Out by 22:00" line appears from `time.outBy` minus 15 minutes.
- Kg inputs accept a comma or a dot.
- Standalone detection uses the `display-mode: standalone` media query, falling back to `navigator.standalone`.
- Deleting the last logged session makes it "next" again. Editing it reopens it in the Session screen with its original times.
- "Since the last report" counts from the last successful Copy or Share of a report.
- Approved additions beyond the brief: a "Discard session" link at the bottom of the Session screen (with confirm); an "Update ready: close and reopen the app" line in More; a copy fallback box when the clipboard write fails.
- Workflow: first deployment right after the screens step so later steps can be checked on the phone; one git commit per finished step.

### 2026-11-14 · Decisions taken while building steps 2 to 5

- The app is called "Gym" on the Home Screen.
- The report's request line says "Keep N sessions per round" with N taken from the active queue (two in minimal mode), and the "Target" column shows the target text that was on screen during the session (stored with the session).
- The bench offset lives in the program JSON (`bench.offsetKg`), is edited from More, and appears in the change list when an imported program changes it.
- Editing the last logged session keeps its original start and end times. Deleting it makes that session next again.
- The session screen shows one editable set at a time (the next one, highlighted); other sets are one-tap rows and can be opened by tapping them.
- Bench build sets are prefilled with the top of the range (the cue says "Aim for 5"); other new targets with the bottom of the range; "beat last time" sets with last time's reps.
- The deload-skip question, "Block finished", the backup reminder and the minimal-mode offer share the single Home banner slot, in that order of priority.
- Development bypass: on `localhost` the Home Screen gate is skipped so the screens can be checked in a desktop browser. On the phone's URL it is always enforced.
- Hosting: GitHub Pages publishes the `gh-pages` branch automatically, so the first deploy needed no settings change. A deploy pushes `main` and `gh-pages` together (`git push origin main main:gh-pages`). Live since 2026-11-14 at https://wikthor-k.github.io/gym-app/.
