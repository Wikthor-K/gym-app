// The initial program. Data, not code: everything the app shows comes from here.
// Field meanings: see SPEC.md sections 5 and 6.
export default {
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
};
