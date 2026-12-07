/* Run with: node build/logic.test.js */
const fs = require("fs");
const path = require("path");
const logic = fs.readFileSync(path.join(__dirname, "logic.js"), "utf8");
const window = { localStorage: { _d: {}, setItem(k, v) { this._d[k] = v; }, getItem(k) { return this._d[k] == null ? null : this._d[k]; }, removeItem(k) { delete this._d[k]; } } };
const api = new Function("window", logic + "\nreturn { phaseFor, sessionFor, liftList, runPlan, defState, addDays, deriveProgress, reconcile, settleSession, workingWeight, platesFor, plateLine, applySwaps, loggedLifts };")(window);

let failed = 0;
function assert(cond, msg) {
  if (!cond) { failed++; console.error("FAIL", msg); }
  else console.log("ok", msg);
}
function eq(a, b, msg) {
  const same = JSON.stringify(a) === JSON.stringify(b);
  assert(same, same ? msg : msg + " got " + JSON.stringify(a));
}

const TODAY = "2026-12-07";

function fresh() {
  const st = api.defState(TODAY);
  st.settings.start = "2026-11-15";
  st.settings.startPhase = "B";
  st.settings.dl = 370;
  st.settings.benchW = 135;
  st.settings.benchR = 16;
  st.settings.row1 = 165;
  st.days = {};
  st.pushes = [];
  return st;
}
function sets(rows) { return rows.map(([r, w]) => ({ r, w })); }
function pe(id, name, reps, kind) {
  return { id, name, sets: 3, reps, w: null, kind: kind || "lb", load: "", perLeg: false };
}
function doneDay(phase, exs) {
  const planned = { phase, deload: false, ex: exs.map((e) => e.pe) };
  const final = {};
  exs.forEach((e) => { final[e.pe.id] = e.sets; });
  return { status: "done", feel: 4, planned, final };
}

/* --- deload follows workouts, not the calendar --- */
{
  const st = fresh();
  // 22 calendar days and no training: still week 1, not a deload.
  const idle = api.phaseFor(TODAY, st, TODAY);
  eq({ week: idle.week, deload: idle.deload, block: idle.block, phase: idle.phase }, { week: 1, deload: false, block: 1, phase: "B" }, "idle gap stays week 1");
}

{
  const st = fresh();
  // Same shape as a pushed week: 8 completed sessions, a skip, and a string of pushes.
  const done = ["2026-11-15", "2026-11-16", "2026-11-26", "2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01", "2026-12-05"];
  done.forEach((d) => { st.days[d] = { status: "done", session: "long" }; });
  st.days["2026-11-17"] = { status: "skipped", session: "recovery" };
  st.pushes = ["2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22", "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-27", "2026-12-02", "2026-12-03", "2026-12-04"];
  const ph = api.phaseFor(TODAY, st, TODAY);
  eq({ week: ph.week, deload: ph.deload, phase: ph.phase, block: ph.block }, { week: 2, deload: false, phase: "B", block: 1 }, "8 done workouts is week 2, not deload");
  assert(api.sessionFor(TODAY, st) === "torso", "session rotation still lands on torso");
  const deload = api.phaseFor("2026-12-20", st, TODAY);
  assert(deload.deload && deload.week === 4 && deload.phase === "B", "deload is the 4th training week (Dec 20), not today");
  const before = api.phaseFor("2026-12-19", st, TODAY);
  assert(!before.deload && before.week === 3, "day before deload is still week 3");
}

{
  const st = fresh();
  // 21 completed sessions: the next one is the deload.
  for (let i = 0; i < 21; i++) st.days[api.addDays("2026-11-15", i)] = { status: "done" };
  const ph = api.phaseFor("2026-12-06", st, "2026-12-06");
  assert(ph.deload && ph.week === 4 && ph.block === 1, "21st completed workout puts the next session on deload");
  for (let i = 21; i < 28; i++) st.days[api.addDays("2026-11-15", i)] = { status: "done" };
  const next = api.phaseFor("2026-12-13", st, "2026-12-13");
  eq({ phase: next.phase, week: next.week, deload: next.deload, block: next.block }, { phase: "A", week: 1, deload: false, block: 2 }, "after a full block the next phase starts at week 1");
}

/* --- logged weight becomes the benchmark --- */
{
  const st = fresh();
  st.days["2026-11-16"] = doneDay("B", [
    { pe: pe("curl", "Leg curl", 12), sets: sets([[8, 65], [11, 55], [5, 55]]) },
    { pe: pe("rdl", "Romanian deadlift", 10), sets: sets([[8, 205], [5, 205], [12, 135]]) },
    { pe: pe("bss", "Bulgarian split squat", 10, "db"), sets: sets([[10, 35], [10, 35], [10, 35]]) },
    { pe: pe("pcurl", "EZ-bar preacher curl", 12), sets: sets([[5, 25], [8, 20], [8, 20]]) },
  ]);
  st.days["2026-12-05"] = doneDay("B", [
    { pe: pe("curl", "Leg curl", 12), sets: sets([[10, 70], [6, 70], [4, 70]]) },
    { pe: pe("rdl", "Romanian deadlift", 10), sets: sets([[11, 185], [8, 185], [7, 185]]) },
    { pe: pe("bss", "Bulgarian split squat", 10, "db"), sets: sets([[10, 40], [10, 40], [10, 40]]) },
  ]);
  const before = JSON.stringify(st.days);
  const st2 = api.reconcile(st);
  assert(JSON.stringify(st2.days) === before, "reconcile keeps every logged day");
  assert(st2.settings.dl === 370 && st2.settings.start === "2026-11-15", "reconcile keeps settings");
  const prog = api.deriveProgress(st2);
  eq(prog.anchors["B:curl"], 55, "curl benchmark is the weight he actually used");
  eq(prog.anchors["B:pcurl"], 20, "preacher benchmark ignores the heavier single set");
  eq(prog.anchors["B:rdl"], 205, "rdl benchmark is the first session's working weight");
  eq(prog.anchors["B:bss"], 35, "split squat benchmark is the first logged weight");
  const ctx = { phase: "B", steps: prog.steps, anchors: prog.anchors, perf: prog.perf, light: false, deload: false };
  const legs = api.liftList("legs", st2.settings, ctx);
  const byId = Object.fromEntries(legs.map((e) => [e.id, e]));
  eq(byId.curl.w, 65, "curl next weight builds from his logs, not the 95 lb estimate");
  eq(byId.rdl.w, 180, "rdl backs off from the 185 he actually lifted");
  eq(byId.bss.w, 45, "split squat keeps +5 after each hit");
  eq(byId.ext.w, 110, "unlogged exercise still shows the suggestion");
  assert(byId.ext.anchored === false && byId.curl.anchored === true, "only logged exercises are anchored");
  const arms = api.liftList("arms", st2.settings, ctx);
  const pcurl = arms.find((e) => e.id === "pcurl");
  eq(pcurl.w, 20, "preacher next weight is 20 lb, not the 45 lb estimate");
}

{
  // First log wins even when it is lighter than the suggestion, and a hit adds 5.
  const st = fresh();
  const prog = api.deriveProgress(st);
  const day = doneDay("B", [{ pe: pe("curl", "Leg curl", 12), sets: sets([[12, 60], [12, 60], [12, 60]]) }]);
  const lines = api.settleSession(prog, day);
  assert(lines[0].indexOf("next time 65 lb") >= 0, "hitting the logged weight progresses from that weight: " + lines[0]);
  st.days["2026-11-16"] = day;
  const ctx = { phase: "B", steps: prog.steps, anchors: prog.anchors, perf: prog.perf, light: false, deload: false };
  eq(api.liftList("legs", st.settings, ctx).find((e) => e.id === "curl").w, 65, "suggestion is discarded after the first log");
}

{
  // A second straight miss backs off 5 lb from the weight he used, not the estimate.
  const prog = { steps: {}, misses: {}, anchors: {}, perf: {} };
  api.settleSession(prog, doneDay("B", [{ pe: pe("curl", "Leg curl", 12), sets: sets([[8, 65], [8, 65], [8, 65]]) }]));
  const lines = api.settleSession(prog, doneDay("B", [{ pe: pe("curl", "Leg curl", 12), sets: sets([[8, 65], [8, 65], [8, 65]]) }]));
  assert(lines[0].indexOf("back off to 60 lb") >= 0, "second miss backs off from 65: " + lines[0]);
  eq(prog.anchors["B:curl"] + 5 * prog.steps["B:curl"], 60, "working weight is 60");
}

{
  // Deload week does not move the benchmark.
  const st = fresh();
  st.days["2026-11-16"] = doneDay("B", [{ pe: pe("bench", "Bench press", 10), sets: sets([[10, 135], [8, 135], [6, 135]]) }]);
  const prog = api.deriveProgress(st);
  const deload = doneDay("B", [{ pe: pe("bench", "Bench press", 10), sets: sets([[10, 115], [10, 115]]) }]);
  deload.planned.deload = true;
  const lines = api.settleSession(prog, deload);
  assert(lines[0].indexOf("Deload week") >= 0, "deload pauses progression");
  eq(prog.steps["B:bench"], 0, "deload does not change the bench step");
  eq(prog.anchors["B:bench"], 135, "deload does not change the bench benchmark");
}

{
  // Strength-block suggestions come from what he lifted, not the inflated maxes.
  const st = fresh();
  st.days["2026-11-16"] = doneDay("B", [
    { pe: pe("rdl", "Romanian deadlift", 10), sets: sets([[11, 185], [8, 185], [7, 185]]) },
    { pe: pe("bench", "Bench press", 10), sets: sets([[10, 135], [8, 135], [6, 135]]) },
  ]);
  const prog = api.deriveProgress(st);
  const ctx = { phase: "A", steps: prog.steps, anchors: prog.anchors, perf: prog.perf, light: false, deload: false };
  const dl = api.liftList("legs", st.settings, ctx).find((e) => e.id === "dl");
  const bench = api.liftList("torso", st.settings, ctx).find((e) => e.id === "bench");
  eq(dl.w, 215, "deadlift suggestion follows the logged RDL, not 80% of 370");
  eq(bench.w, 150, "strength bench suggestion follows the logged 135x10, not the settings estimate");
  assert(!dl.anchored && !bench.anchored, "a converted suggestion is still a suggestion until he logs it");
}

{
  const st = fresh();
  st.days["2026-11-15"] = { status: "done", note: "keep me", planned: { phase: "B", deload: false, ex: [] }, runAct: { dist: 2, time: 20 } };
  const out = api.reconcile(st);
  assert(out.days["2026-11-15"].note === "keep me" && out.days["2026-11-15"].runAct.dist === 2, "run history survives reconcile");
  assert(out.v === 2, "state version stays v2");
}

{
  const plates = [45, 35, 25, 10, 5, 2.5];
  eq(api.platesFor(135, 45, plates).plates, [45], "135 lb is a 45 per side");
  eq(api.platesFor(180, 45, plates).plates, [45, 10, 10, 2.5], "180 lb is 45 + two 10s + 2.5 per side");
  eq(api.platesFor(45, 45, plates).plates, [], "an empty bar has no plates");
  const st = fresh();
  assert(api.plateLine(135, st.settings).indexOf("Each side: 45 lb") === 0, "plate text for bench");
  const old = fresh();
  delete old.settings.bar;
  delete old.settings.plates;
  const kept = JSON.stringify(old.days);
  const out = api.reconcile(old);
  assert(JSON.stringify(out.days) === kept, "adding plate defaults does not touch logs");
  eq(out.settings.bar, 45, "old backup gets a 45 lb bar");
  assert(out.settings.plates.indexOf(2.5) >= 0, "old backup gets standard plates");
}

{
  const st = fresh();
  st.days["2026-11-16"] = doneDay("B", [{ pe: pe("rdl", "Romanian deadlift", 10), sets: sets([[8, 185], [8, 185], [8, 185]]) }]);
  st.days["2026-11-26"] = doneDay("B", [{ pe: pe("bench", "Bench press", 10), sets: sets([[10, 135], [8, 135], [6, 135]]) }]);
  const prog = api.deriveProgress(st);
  const ctx = { phase: "B", steps: prog.steps, anchors: prog.anchors, perf: prog.perf, light: false, deload: false };
  const raw = api.liftList("legs", st.settings, ctx);
  const swapped = api.applySwaps(raw, { rdl: "xdbrdl" }, ctx);
  const db = swapped.find((e) => e.id === "xdbrdl");
  assert(db && db.swappedFrom === "Romanian deadlift", "swap shows the substitute");
  assert(!swapped.some((e) => e.id === "rdl"), "the planned exercise is not also listed");
  assert(db.anchored === false, "a new substitute is only a suggestion");
  st.days["2026-12-12"] = doneDay("B", [{ pe: { id: "xdbrdl", name: "Dumbbell Romanian deadlift", sets: 3, reps: 10, w: 40, kind: "db", load: "40 lb each hand" }, sets: sets([[10, 40], [10, 40], [10, 40]]) }]);
  const prog2 = api.deriveProgress(st);
  eq(prog2.anchors["B:rdl"], prog.anchors["B:rdl"], "substitute does not move the original benchmark");
  eq(prog2.steps["B:rdl"], prog.steps["B:rdl"], "substitute does not move the original step");
  eq(prog2.anchors["B:xdbrdl"], 40, "substitute keeps its own benchmark");
  const again = api.applySwaps(api.liftList("legs", st.settings, { ...ctx, steps: prog2.steps, anchors: prog2.anchors, perf: prog2.perf }), { rdl: "xdbrdl" }, { ...ctx, steps: prog2.steps, anchors: prog2.anchors, perf: prog2.perf });
  eq(again.find((e) => e.id === "xdbrdl").w, 45, "next time the substitute progresses from what he logged");
  const back = api.applySwaps(api.liftList("legs", st.settings, { ...ctx, steps: prog2.steps, anchors: prog2.anchors }), {}, { ...ctx, steps: prog2.steps, anchors: prog2.anchors });
  eq(back.find((e) => e.id === "rdl").w, raw.find((e) => e.id === "rdl").w, "removing the swap restores the original weight");
  const lifts = api.loggedLifts(st);
  const rdl = lifts.find((x) => x.id === "rdl");
  const dumb = lifts.find((x) => x.id === "xdbrdl");
  assert(rdl && rdl.points.length === 1 && rdl.points[0].w === 185, "chart uses the logged working weight");
  assert(dumb && dumb.points[0].w === 40, "chart includes a swapped exercise separately");
  assert(JSON.stringify(st).indexOf("github_pat") < 0 && JSON.stringify(st).indexOf("token") < 0, "workout state has no backup token");
}

if (failed) { console.error(failed + " failed"); process.exit(1); }
console.log("all passed");
