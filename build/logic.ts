type SKey = "long" | "legs" | "recovery" | "torso" | "tempo" | "hiit" | "arms";
type Phase = "A" | "B";
type Kind = "lb" | "db" | "bw" | "add" | "fixed";
type Snap = { steps: Record<string, number>; misses: Record<string, number>; runLv: Record<string, number> };
type SetLog = { r: string; w: string; done: boolean };
type FSet = { r: number; w: number | null };
type PEx = { id: string; name: string; sets: number; reps: number; w: number | null; kind: Kind; load: string; perLeg?: boolean };
type RunPlan = { dist?: number; time?: number; main?: number; mainLabel?: string };
type RunAct = { dist?: number; time?: number; main?: number };
type Planned = { phase: Phase; deload: boolean; ex: PEx[]; run?: RunPlan };
type Day = { status?: "done" | "skipped"; feel?: number; tags?: string[]; note?: string; light?: boolean; sauna?: boolean; pool?: boolean; session?: SKey; outcomes?: string[]; snap?: Snap; act?: Record<string, SetLog[]>; runIn?: Record<string, string>; planned?: Planned; final?: Record<string, FSet[]>; runAct?: RunAct; swaps?: Record<string, string> };
type Settings = { dl: number; benchW: number; benchR: number; row1: number; pull: number; pace: number; longBase: number; start: string; startPhase: Phase; saunaDefault: boolean; poolDefault: boolean; bar: number; plates: number[] };
type State = { v: 2; settings: Settings; pushes: string[]; days: Record<string, Day>; steps: Record<string, number>; misses: Record<string, number>; runLv: Record<string, number>; rest?: Record<string, number> };
type Ex = { id: string; name: string; sets: number; repsN: number; reps: string; load: string; w: number | null; baseW: number; kind: Kind; rest: string; restSec: number; note?: string; prog: "w" | "r" | "none"; perLeg?: boolean; anchored?: boolean; planId?: string; swappedFrom?: string };
type Alt = { id: string; name: string; kind: Kind; perLeg?: boolean };
type MkOpts = { id: string; name: string; sets: number; reps: number; base: number; kind: Kind; rest: number; note?: string; perLeg?: boolean };
type Perf = { w: number; reps: number };
type Ctx = { phase: Phase; steps: Record<string, number>; light: boolean; deload: boolean; anchors?: Record<string, number>; perf?: Record<string, Perf> };
type Prog = { steps: Record<string, number>; misses: Record<string, number>; anchors: Record<string, number>; perf: Record<string, Perf> };
type Line = { title: string; detail: string };
type Agg = { e1: Record<string, number>; top: Record<string, number>; pull?: number; vol: number; mi: number; sec: number };

const ORDER: SKey[] = ["long", "legs", "recovery", "torso", "tempo", "hiit", "arms"];
const NAMES: Record<SKey, string> = { long: "Long Zone 2 run", legs: "Legs", recovery: "Heat/cold + recovery", torso: "Torso + neck", tempo: "Tempo run", hiit: "Intervals (HIIT)", arms: "Arms, calves + neck" };
const TAGS = ["Poor sleep", "Sore", "Sick", "Stressed", "Low fuel", "Great sleep"];
const OFF_TAGS = ["Poor sleep", "Sick", "Stressed", "Low fuel"];
const LIFTS: { label: string; ids: string[] }[] = [{ label: "Bench", ids: ["bench"] }, { label: "Deadlift / RDL", ids: ["dl", "rdl"] }, { label: "Row", ids: ["row"] }];
const KEY = "kurt-gym-plan-v2";
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DOWF = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const pad = (n: number): string => String(n).padStart(2, "0");
const ymd = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string): Date => { const p = s.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const addDays = (s: string, n: number): string => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const diff = (a: string, b: string): number => { const x = parse(a); const y = parse(b); return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 864e5); };
const mod = (n: number, m: number): number => ((n % m) + m) % m;
const r5 = (x: number): number => Math.round(x / 5) * 5;
const fmtPace = (sec: number): string => `${Math.floor(sec / 60)}:${pad(Math.round(sec % 60) % 60)}`;
const parsePace = (s: string): number | null => { const m = s.trim().match(/^(\d{1,2}):(\d{2})$/); if (!m) return null; return Number(m[1]) * 60 + Number(m[2]); };
const short = (s: string): string => { const d = parse(s); return `${DOW[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`; };
const numOr = (s: string | undefined, fb: number | undefined): number | undefined => { if (s === undefined || s.trim() === "") return fb; const v = Number(s); return isFinite(v) ? v : fb; };

function defState(today: string): State {
  const dow = parse(today).getDay();
  return { v: 2, settings: { dl: 370, benchW: 135, benchR: 16, row1: 165, pull: 18, pace: 570, longBase: 3.5, start: addDays(today, -dow), startPhase: "B", saunaDefault: false, poolDefault: false, bar: 45, plates: [45, 35, 25, 10, 5, 2.5] }, pushes: [], days: {}, steps: {}, misses: {}, runLv: {}, rest: {} };
}

function loadState(today: string): { s: State; ok: boolean } {
  let s = defState(today);
  let ok = false;
  try {
    const ls = window.localStorage;
    ls.setItem(KEY + "_t", "1");
    ls.removeItem(KEY + "_t");
    ok = true;
    const raw = ls.getItem(KEY) || ls.getItem("kurt-gym-plan-v1");
    if (raw) {
      const p = JSON.parse(raw) as State;
      if (p && p.settings) s = reconcile({ ...s, ...p, v: 2, settings: { ...s.settings, ...p.settings } });
    }
  } catch (e) {
    ok = false;
  }
  return { s, ok };
}

function sessionFor(date: string, st: State): SKey {
  const start = st.settings.start;
  const before = st.pushes.filter((p: string) => p >= start && p < date).length;
  return ORDER[mod(diff(start, date) - before, 7)];
}

// Week/block/deload follow workouts actually completed. Pushes, skips, and
// unlogged gaps do not use up a training week, so a missed week moves the
// deload later by the same amount. Days from `asOf` forward are the upcoming
// plan (assumed done) so looking ahead still shows a real schedule.
function programSlot(date: string, st: State, asOf: string): number {
  const start = st.settings.start;
  if (!(date > start)) return 0;
  let n = 0;
  for (let d = start; d < date; d = addDays(d, 1)) {
    if (st.pushes.indexOf(d) >= 0) continue;
    const day = st.days[d];
    if (day && day.status === "done") { n++; continue; }
    if (d >= asOf && !(day && day.status === "skipped")) n++;
  }
  return n;
}

function phaseFor(date: string, st: State, asOf?: string): { phase: Phase; block: number; week: number; deload: boolean } {
  const slot = programSlot(date, st, asOf || date);
  const block = Math.floor(slot / 28);
  const other: Phase = st.settings.startPhase === "A" ? "B" : "A";
  const week = Math.floor((slot % 28) / 7) + 1;
  return { phase: block % 2 === 0 ? st.settings.startPhase : other, block: block + 1, week, deload: week === 4 };
}

function nextPending(from: string, st: State): string {
  for (let i = 0; i < 21; i++) {
    const d = addDays(from, i);
    const x = st.days[d];
    if (st.pushes.indexOf(d) >= 0) continue;
    if (x && x.status) continue;
    return d;
  }
  return from;
}

function isOff(d: Day): boolean {
  return (d.feel !== undefined && d.feel <= 2) || !!d.light || (d.tags || []).some((t: string) => OFF_TAGS.indexOf(t) >= 0);
}

// Weight he actually trained with: the one he logged on the most sets.
// A tie keeps the earlier set, which is the weight he started at.
function workingWeight(sets: { w: number | null }[]): number | null {
  const ws = sets.map((s) => s.w).filter((w): w is number => w !== null && w > 0);
  if (!ws.length) return null;
  const counts: Record<number, number> = {};
  ws.forEach((w) => { counts[w] = (counts[w] || 0) + 1; });
  let best = ws[0];
  let bestN = 0;
  ws.forEach((w) => { const n = counts[w]; if (n > bestN) { bestN = n; best = w; } });
  return r5(best);
}

function floor5(x: number): number {
  return Math.floor((x + 1e-6) / 5) * 5;
}

// Turn a logged set into a conservative suggestion for a different rep target.
function fromPerf(src: Perf, targetReps: number): number {
  const reps = Math.max(1, src.reps);
  const e1 = src.w * (1 + reps / 30);
  return Math.max(5, floor5(e1 / (1 + targetReps / 30)));
}

function perfSource(id: string, perf: Record<string, Perf>): Perf | undefined {
  if (perf[id]) return perf[id];
  if (id === "dl") return perf.rdl;
  if (id === "rdl") return perf.dl;
  return undefined;
}

function suggestedBase(o: MkOpts, c: Ctx): { base: number; anchored: boolean } {
  const key = `${c.phase}:${o.id}`;
  const anchor = c.anchors && c.anchors[key];
  if (anchor !== undefined) return { base: anchor, anchored: true };
  if (o.kind === "bw" || o.kind === "fixed") return { base: r5(o.base), anchored: false };
  const src = perfSource(o.id, c.perf || {});
  if (src) return { base: fromPerf(src, o.reps), anchored: false };
  return { base: r5(o.base), anchored: false };
}

function emptyProg(): Prog {
  return { steps: {}, misses: {}, anchors: {}, perf: {} };
}

function settleBw(prog: Prog, k: string, pe: PEx, sets: FSet[], off: boolean): string {
  const step = prog.steps[k] || 0;
  const hit = sets.filter((x) => x.r >= pe.reps);
  if (sets.length >= pe.sets && hit.length >= pe.sets) {
    prog.misses[k] = 0;
    prog.steps[k] = step + 1;
    return `${pe.name}: hit it, next time ${pe.reps + 1} reps.`;
  }
  if (off) {
    if (sets.length * 2 >= pe.sets) { prog.steps[k] = step + 1; return `${pe.name}: off day, progression kept.`; }
    return `${pe.name}: off day, gentle hold.`;
  }
  prog.misses[k] = (prog.misses[k] || 0) + 1;
  if (prog.misses[k] >= 2) { prog.steps[k] = step - 1; prog.misses[k] = 0; return `${pe.name}: missed twice on good days, back off 5 lb.`; }
  return `${pe.name}: missed reps, repeat this weight next time.`;
}

// First logged session sets the baseline. Later sessions build from that,
// and a miss repeats the weight he used rather than the old estimate.
function settleWeight(prog: Prog, k: string, pe: PEx, sets: FSet[], off: boolean): string {
  const logged = workingWeight(sets);
  if (prog.anchors[k] === undefined) {
    if (logged === null) return "";
    prog.anchors[k] = logged;
  }
  const anchor = prog.anchors[k];
  const step = prog.steps[k] || 0;
  const prescribed = Math.max(5, anchor + 5 * step);
  const hit = sets.filter((x) => x.r >= pe.reps && (x.w || 0) >= prescribed);
  if (sets.length >= pe.sets && hit.length >= pe.sets) {
    prog.misses[k] = 0;
    const top = Math.max(prescribed, ...hit.map((x) => x.w || 0));
    const next = top + 5;
    prog.steps[k] = Math.round((next - anchor) / 5);
    return `${pe.name}: hit it${top > prescribed ? ` (up to ${top})` : ""}, next time ${next} lb.`;
  }
  if (off) {
    if (sets.length * 2 >= pe.sets) { prog.steps[k] = step + 1; return `${pe.name}: off day, progression kept.`; }
    return `${pe.name}: off day, gentle hold.`;
  }
  prog.misses[k] = (prog.misses[k] || 0) + 1;
  const used = logged === null ? prescribed : logged;
  if (prog.misses[k] >= 2) {
    const next = Math.max(5, used - 5);
    prog.steps[k] = Math.round((next - anchor) / 5);
    prog.misses[k] = 0;
    return `${pe.name}: missed twice on good days, back off to ${next} lb.`;
  }
  prog.steps[k] = Math.round((used - anchor) / 5);
  return `${pe.name}: missed reps, repeat ${used} lb next time.`;
}

function settleSession(prog: Prog, day: Day): string[] {
  const lines: string[] = [];
  if (!day.planned) return lines;
  const planned = day.planned;
  if (planned.deload) {
    if (planned.ex.length) lines.push("Deload week: lift progression paused, it resumes next week.");
    return lines;
  }
  if (day.light) {
    if (planned.ex.length) lines.push("Lighter version: weights held for next time.");
    return lines;
  }
  const off = isOff(day);
  planned.ex.forEach((pe) => {
    const sets = (day.final || {})[pe.id] || [];
    if (pe.kind === "lb" || pe.kind === "db" || pe.kind === "add") {
      const w = workingWeight(sets);
      if (w !== null) {
        const repsAt = sets.filter((s) => s.w !== null && r5(s.w) === w).map((s) => s.r);
        prog.perf[pe.id] = { w, reps: repsAt.length ? Math.max(...repsAt) : pe.reps };
      }
    }
    if (pe.kind === "fixed") return;
    const k = `${planned.phase}:${pe.id}`;
    const line = pe.kind === "bw" ? settleBw(prog, k, pe, sets, off) : settleWeight(prog, k, pe, sets, off);
    if (line) lines.push(line);
  });
  return lines;
}

function deriveProgress(st: State): Prog {
  const prog = emptyProg();
  Object.keys(st.days).filter((d) => {
    const x = st.days[d];
    return x.status === "done" && !!x.planned;
  }).sort().forEach((d) => { settleSession(prog, st.days[d]); });
  return prog;
}

function reconcile(st: State): State {
  const prog = deriveProgress(st);
  const plates = st.settings.plates && st.settings.plates.length ? st.settings.plates : [45, 35, 25, 10, 5, 2.5];
  const bar = st.settings.bar > 0 ? st.settings.bar : 45;
  return { ...st, steps: prog.steps, misses: prog.misses, rest: st.rest || {}, settings: { ...st.settings, bar, plates } };
}

const DEFAULT_PLATES = [45, 35, 25, 10, 5, 2.5];

function platesOf(s: Settings): number[] {
  return s.plates && s.plates.length ? s.plates : DEFAULT_PLATES;
}

function parsePlates(text: string): number[] {
  const xs = text.split(/[^0-9.]+/).map(Number).filter((n) => n > 0 && n <= 100 && isFinite(n));
  const uniq: number[] = [];
  xs.forEach((n) => { if (uniq.indexOf(n) < 0) uniq.push(n); });
  return uniq.length ? uniq.sort((a, b) => b - a) : DEFAULT_PLATES.slice();
}

// Plates on one side of the bar. Same plate can be used more than once.
function platesFor(total: number, bar: number, plates: number[]): { side: number; plates: number[]; left: number } {
  const side = (total - bar) / 2;
  if (!(side > 0)) return { side: 0, plates: [], left: 0 };
  const have = plates.filter((p) => p > 0).slice().sort((a, b) => b - a);
  const used: number[] = [];
  let rem = side;
  have.forEach((p) => {
    let guard = 0;
    while (rem + 1e-6 >= p && guard < 10) { used.push(p); rem -= p; guard++; }
  });
  const left = Math.round(rem * 10) / 10;
  return { side, plates: used, left: left < 0.05 ? 0 : left };
}

function plateLine(total: number, s: Settings): string {
  const bar = s.bar > 0 ? s.bar : 45;
  const r = platesFor(total, bar, platesOf(s));
  if (!(total > bar)) return `Bar only (${bar} lb)`;
  if (!r.plates.length) return `Each side: ${r.side} lb, no plate matches`;
  const seen: string[] = [];
  const counts: Record<string, number> = {};
  r.plates.forEach((p) => { const k = String(p); counts[k] = (counts[k] || 0) + 1; if (seen.indexOf(k) < 0) seen.push(k); });
  const list = seen.map((k) => (counts[k] > 1 ? `${counts[k]}\u00d7${k}` : k)).join(" + ");
  return `Each side: ${list} lb${r.left ? ` \u00b7 ${r.left} lb left over` : ""}`;
}

// Substitutes use their own ids, so their benchmarks stay separate from the planned exercise.
const SWAPS: Record<string, Alt[]> = {
  dl: [{ id: "xtrapdl", name: "Trap-bar deadlift", kind: "lb" }, { id: "xdbrdl", name: "Dumbbell Romanian deadlift", kind: "db" }],
  rdl: [{ id: "xdbrdl", name: "Dumbbell Romanian deadlift", kind: "db" }, { id: "xgm", name: "Good morning", kind: "lb" }, { id: "xbackext", name: "Back extension", kind: "bw" }],
  bss: [{ id: "xlunge", name: "Walking lunge", kind: "db", perLeg: true }, { id: "xgoblet", name: "Goblet squat", kind: "db" }, { id: "xlegpress", name: "Leg press", kind: "lb" }],
  curl: [{ id: "xseatcurl", name: "Seated leg curl", kind: "lb" }, { id: "xnordic", name: "Nordic curl", kind: "bw" }],
  ext: [{ id: "xlegpress", name: "Leg press", kind: "lb" }, { id: "xsissy", name: "Sissy squat", kind: "bw" }],
  calf: [{ id: "xdbcalf", name: "Dumbbell calf raise", kind: "db" }, { id: "xseatcalf", name: "Seated calf raise", kind: "lb" }],
  bench: [{ id: "xdbbench", name: "Dumbbell bench press", kind: "db" }, { id: "xmachbench", name: "Machine chest press", kind: "lb" }],
  pull: [{ id: "xlatpull", name: "Lat pulldown", kind: "lb" }, { id: "xinvrow", name: "Inverted row", kind: "bw" }],
  pullbw: [{ id: "xlatpull", name: "Lat pulldown", kind: "lb" }, { id: "xinvrow", name: "Inverted row", kind: "bw" }],
  row: [{ id: "xdbrow", name: "One-arm dumbbell row", kind: "db" }, { id: "xcablerow", name: "Seated cable row", kind: "lb" }],
  incl: [{ id: "xdbbench", name: "Dumbbell bench press", kind: "db" }, { id: "xmachincl", name: "Machine incline press", kind: "lb" }],
  lat: [{ id: "xcablelat", name: "Cable lateral raise", kind: "lb" }],
  dip: [{ id: "xmachdip", name: "Machine dip", kind: "lb" }, { id: "xpushup", name: "Push-up", kind: "bw" }],
  dipbw: [{ id: "xmachdip", name: "Machine dip", kind: "lb" }, { id: "xpushup", name: "Push-up", kind: "bw" }],
  ohe: [{ id: "xpushdown", name: "Triceps pushdown", kind: "lb" }, { id: "xskull", name: "Skull crusher", kind: "lb" }],
  icurl: [{ id: "xhammer", name: "Hammer curl", kind: "db" }, { id: "xcablecurl", name: "Cable curl", kind: "lb" }],
  pcurl: [{ id: "xbarcurl", name: "Barbell curl", kind: "lb" }, { id: "xcablecurl", name: "Cable curl", kind: "lb" }],
  scalf: [{ id: "xdbcalf", name: "Dumbbell calf raise", kind: "db" }, { id: "xcalfstand", name: "Standing calf raise", kind: "lb" }],
};

function altsFor(id: string): Alt[] { return SWAPS[id] || []; }

function swapGuess(ex: Ex, alt: Alt): number {
  const src = ex.w || 0;
  if (alt.kind === "bw" || alt.kind === "fixed") return 0;
  if (src <= 0) return alt.kind === "db" ? 15 : 45;
  if (alt.kind === ex.kind) return src;
  if (ex.kind === "lb" && alt.kind === "db") return Math.max(5, floor5(src * 0.25));
  if (ex.kind === "db" && alt.kind === "lb") return Math.max(5, r5(src * 2));
  return Math.max(5, floor5(src * 0.5));
}

function swappedEx(ex: Ex, alt: Alt, c: Ctx): Ex {
  const key = `${c.phase}:${alt.id}`;
  const step = c.steps[key] || 0;
  const anchor = c.anchors ? c.anchors[key] : undefined;
  const anchored = anchor !== undefined;
  const prog: "w" | "r" | "none" = alt.kind === "bw" ? "r" : "w";
  let repsN = ex.repsN;
  let w: number | null = null;
  let load = "Bodyweight";
  let baseW = 0;
  if (prog === "r") {
    repsN = Math.max(3, ex.repsN + step);
    load = "Bodyweight";
  } else {
    const perf = !anchored && c.perf ? c.perf[alt.id] : undefined;
    if (anchored) {
      baseW = anchor as number;
      w = Math.max(5, baseW + 5 * step);
      if (c.deload) w = Math.max(5, r5(w * 0.9));
      if (c.light) w = Math.max(5, r5(w * 0.9));
    } else if (perf) {
      baseW = fromPerf(perf, Math.max(1, ex.repsN));
      w = baseW;
      if (c.deload) w = Math.max(5, r5(w * 0.9));
      if (c.light) w = Math.max(5, r5(w * 0.9));
    } else {
      baseW = swapGuess(ex, alt);
      w = baseW;
    }
    load = alt.kind === "lb" ? `${w} lb` : alt.kind === "db" ? `${w} lb each hand` : `+${w} lb`;
  }
  const restSec = ex.restSec;
  const rest = restSec >= 120 && restSec % 60 === 0 ? `${restSec / 60} min` : `${restSec} s`;
  return {
    id: alt.id, name: alt.name, sets: ex.sets, repsN, reps: `${repsN}${alt.perLeg ? "/leg" : ""}`,
    load, w, baseW, kind: alt.kind, rest, restSec, note: `Instead of ${ex.name}.`, prog, perLeg: alt.perLeg, anchored: prog === "w" && anchored,
    planId: ex.planId || ex.id, swappedFrom: ex.name,
  };
}

function applySwaps(list: Ex[], swaps: Record<string, string> | undefined, c: Ctx): Ex[] {
  const sw = swaps || {};
  return list.map((ex) => {
    const base = { ...ex, planId: ex.planId || ex.id };
    const altId = sw[base.planId || base.id];
    if (!altId) return base;
    const alt = (SWAPS[base.planId || base.id] || []).find((a) => a.id === altId);
    return alt ? swappedEx(base, alt, c) : base;
  });
}

type LiftPoint = { date: string; w: number; e1: number };
function loggedLifts(st: State): { id: string; name: string; points: LiftPoint[] }[] {
  const map: Record<string, { id: string; name: string; points: LiftPoint[] }> = {};
  Object.keys(st.days).filter((d) => {
    const x = st.days[d];
    return x.status === "done" && !!x.planned;
  }).sort().forEach((d) => {
    const day = st.days[d];
    (day.planned ? day.planned.ex : []).forEach((pe) => {
      if (pe.kind !== "lb" && pe.kind !== "db" && pe.kind !== "add") return;
      const sets = (day.final || {})[pe.id] || [];
      const w = workingWeight(sets);
      if (w === null) return;
      let best = 0;
      sets.forEach((s) => { if (s.w && s.r > 0) best = Math.max(best, s.w * (1 + s.r / 30)); });
      if (!map[pe.id]) map[pe.id] = { id: pe.id, name: pe.name, points: [] };
      map[pe.id].name = pe.name;
      map[pe.id].points.push({ date: d, w, e1: Math.round(best) });
    });
  });
  return Object.keys(map).map((k) => map[k]).sort((a, b) => a.name.localeCompare(b.name));
}

function mk(o: MkOpts, c: Ctx): Ex {
  const step = c.steps[`${c.phase}:${o.id}`] || 0;
  const sets = c.light || c.deload ? Math.max(2, o.sets - 1) : o.sets;
  let repsN = o.reps;
  let load = "";
  let w: number | null = null;
  let prog: "w" | "r" | "none" = "w";
  const sug = suggestedBase(o, c);
  const baseW = sug.base;
  const anchored = sug.anchored;
  if (o.kind === "bw") {
    repsN = Math.max(3, o.reps + step - (c.light ? 2 : 0));
    load = "Bodyweight";
    prog = "r";
  } else if (o.kind === "fixed") {
    w = o.base > 0 ? o.base : null;
    load = o.base > 0 ? `${o.base} lb plate` : "Bodyweight";
    prog = "none";
  } else {
    let x = Math.max(5, baseW + 5 * step);
    if (c.deload) x = Math.max(5, r5(x * 0.9));
    if (c.light) x = Math.max(5, r5(x * 0.9));
    w = x;
    load = o.kind === "lb" ? `${x} lb` : o.kind === "db" ? `${x} lb each hand` : `+${x} lb`;
  }
  const rest = o.rest >= 120 ? `${o.rest / 60} min` : `${o.rest} s`;
  return { id: o.id, name: o.name, sets, repsN, reps: `${repsN}${o.perLeg ? "/leg" : ""}`, load, w, baseW, kind: o.kind, rest, restSec: o.rest, note: o.note, prog, perLeg: o.perLeg, anchored };
}

function liftList(key: SKey, s: Settings, c: Ctx): Ex[] {
  const A = c.phase === "A";
  const b1 = r5(s.benchW * (1 + s.benchR / 30));
  const L: Ex[] = [];
  const m = (o: MkOpts): void => { L.push(mk(o, c)); };
  const neck: MkOpts = { id: "neck", name: "Neck flexion + extension", sets: 2, reps: 15, base: 10, kind: "fixed", rest: 60, note: "Lie on a bench, plate on forehead, then face-down for extension. Slow and light; skip if your neck feels off." };
  if (key === "legs") {
    if (A) {
      m({ id: "dl", name: "Deadlift", sets: 4, reps: 5, base: s.dl * 0.8, kind: "lb", rest: 180, note: "Conventional or trap bar. Stop each set with 1-2 reps in the tank." });
      m({ id: "bss", name: "Bulgarian split squat", sets: 3, reps: 6, base: s.dl * 0.135, kind: "db", rest: 120, perLeg: true, note: "Goblet squat is a fine swap." });
      m({ id: "curl", name: "Leg curl", sets: 3, reps: 8, base: s.dl * 0.3, kind: "lb", rest: 120, note: "Machines vary, so adjust the stack." });
      m({ id: "ext", name: "Leg extension", sets: 3, reps: 8, base: s.dl * 0.35, kind: "lb", rest: 90 });
      m({ id: "calf", name: "Standing calf raise", sets: 3, reps: 10, base: s.dl * 0.4, kind: "lb", rest: 60, note: "Full stretch at the bottom." });
    } else {
      m({ id: "rdl", name: "Romanian deadlift", sets: 3, reps: 10, base: s.dl * 0.55, kind: "lb", rest: 120, note: "Slow 3-second lower, soft knees." });
      m({ id: "bss", name: "Bulgarian split squat", sets: 3, reps: 10, base: s.dl * 0.1, kind: "db", rest: 90, perLeg: true, note: "Goblet squat or leg press are fine swaps." });
      m({ id: "curl", name: "Leg curl", sets: 3, reps: 12, base: s.dl * 0.25, kind: "lb", rest: 75, note: "Machines vary, so adjust the stack." });
      m({ id: "ext", name: "Leg extension", sets: 3, reps: 12, base: s.dl * 0.3, kind: "lb", rest: 75 });
      m({ id: "calf", name: "Standing calf raise", sets: 3, reps: 15, base: s.dl * 0.3, kind: "lb", rest: 60 });
    }
    m({ id: "tib", name: "Tibialis raise", sets: 2, reps: 15, base: 0, kind: "fixed", rest: 45, note: "Back against a wall, heels forward, lift your toes." });
  } else if (key === "torso") {
    if (A) {
      m({ id: "bench", name: "Bench press", sets: 4, reps: 5, base: b1 * 0.82, kind: "lb", rest: 90, note: "Superset with pull-ups: bench, 90 s, pull-ups, 90 s." });
      if (s.pull >= 10) m({ id: "pull", name: "Weighted pull-up", sets: 4, reps: 5, base: s.pull * 1.25, kind: "add", rest: 90, note: "Dip belt or a dumbbell between the feet." });
      else m({ id: "pullbw", name: "Pull-up", sets: 4, reps: Math.max(3, Math.round(s.pull * 0.6)), base: 0, kind: "bw", rest: 90 });
      m({ id: "row", name: "Barbell row", sets: 3, reps: 6, base: s.row1 * 0.8, kind: "lb", rest: 120, note: "Starting guess. Log what you actually use and the plan follows." });
      m({ id: "incl", name: "Incline dumbbell press", sets: 3, reps: 8, base: b1 * 0.25, kind: "db", rest: 90 });
      m({ id: "lat", name: "Lateral raise", sets: 3, reps: 10, base: b1 * 0.1, kind: "db", rest: 60 });
    } else {
      m({ id: "bench", name: "Bench press", sets: 3, reps: 10, base: b1 * 0.7, kind: "lb", rest: 90 });
      m({ id: "pullbw", name: "Pull-up", sets: 3, reps: Math.max(3, Math.round(s.pull * 0.6)), base: 0, kind: "bw", rest: 90, note: "Full hang at the bottom, chin over the bar." });
      m({ id: "row", name: "Barbell row", sets: 3, reps: 10, base: s.row1 * 0.7, kind: "lb", rest: 90, note: "Starting guess. Log what you actually use and the plan follows." });
      m({ id: "incl", name: "Incline dumbbell press", sets: 3, reps: 12, base: b1 * 0.2, kind: "db", rest: 75 });
      m({ id: "lat", name: "Lateral raise", sets: 3, reps: 15, base: b1 * 0.075, kind: "db", rest: 60 });
    }
    m(neck);
  } else if (key === "arms") {
    if (A) {
      m({ id: "dip", name: "Weighted dip", sets: 3, reps: 6, base: s.pull * 0.7, kind: "add", rest: 120 });
      m({ id: "ohe", name: "Overhead triceps extension", sets: 3, reps: 8, base: b1 * 0.25, kind: "lb", rest: 90, note: "Cable or one dumbbell." });
      m({ id: "icurl", name: "Incline dumbbell curl", sets: 3, reps: 8, base: b1 * 0.14, kind: "db", rest: 90 });
      m({ id: "pcurl", name: "EZ-bar preacher curl", sets: 3, reps: 8, base: b1 * 0.3, kind: "lb", rest: 90 });
      m({ id: "scalf", name: "Seated calf raise", sets: 4, reps: 8, base: s.dl * 0.25, kind: "lb", rest: 60 });
    } else {
      m({ id: "dipbw", name: "Dip", sets: 3, reps: Math.max(5, Math.round(s.pull * 0.8)), base: 0, kind: "bw", rest: 75 });
      m({ id: "ohe", name: "Overhead triceps extension", sets: 3, reps: 12, base: b1 * 0.2, kind: "lb", rest: 60, note: "Cable or one dumbbell." });
      m({ id: "icurl", name: "Incline dumbbell curl", sets: 3, reps: 12, base: b1 * 0.11, kind: "db", rest: 60 });
      m({ id: "pcurl", name: "EZ-bar preacher curl", sets: 3, reps: 12, base: b1 * 0.22, kind: "lb", rest: 60 });
      m({ id: "scalf", name: "Seated calf raise", sets: 3, reps: 15, base: s.dl * 0.2, kind: "lb", rest: 60 });
    }
    m(neck);
  }
  return L;
}

const WARM: Record<SKey, string> = {
  long: "5 min brisk walk, leg swings and ankle circles, then ease into the run.",
  legs: "8 min: easy bike or incline walk, leg swings, 10 bodyweight split squats, then 2 ramp-up sets of the first lift.",
  recovery: "",
  torso: "8 min: rower, 20 band pull-aparts, arm circles, then 2 ramp-up bench sets.",
  tempo: "",
  hiit: "",
  arms: "6 min: rower or bike, then light band curls and pushdowns x15.",
};

function runPlan(key: SKey, s: Settings, lv: Record<string, number>, light: boolean, deload: boolean): { lines: Line[]; est: number; plan?: RunPlan } {
  const p = s.pace;
  if (key === "long") {
    const n = lv.long || 0;
    let d = Math.min(s.longBase * Math.pow(1.1, n), 3600 / (p + 15));
    if (deload) d *= 0.8;
    if (light) d *= 0.7;
    d = Math.max(1, Math.round(d * 4) / 4);
    const t = Math.round((d * (p + 15)) / 60);
    return {
      est: t + 10, plan: { dist: d, time: t },
      lines: [
        { title: "Warm up", detail: "5 min brisk walk, leg swings, ankle circles." },
        { title: `Run ${d} miles easy`, detail: `About ${t} min at ${fmtPace(p)}-${fmtPace(p + 30)}/mi. Conversational: full sentences.` },
        { title: "Cool down", detail: "5 min walk, then 5 min of static stretches (30-60 s each)." },
      ],
    };
  }
  if (key === "tempo") {
    const n = lv.tempo || 0;
    let T = Math.min(15 + 2 * n, 30);
    if (deload) T = Math.round(T * 0.8);
    if (light) T = Math.round(T * 0.6);
    const dist = Math.round(((10 * 60) / p + (T * 60) / (p - 67) + (6 * 60) / p) * 4) / 4;
    return {
      est: 10 + T + 8, plan: { dist, time: 16 + T, main: T, mainLabel: "tempo min" },
      lines: [
        { title: "Warm up: 10 min easy", detail: `About 1 mile at ${fmtPace(p)}/mi.` },
        { title: `Tempo: ${T} min steady`, detail: `${fmtPace(p - 75)}-${fmtPace(p - 60)}/mi, about 75-80% effort. A few words at a time.${T >= 20 ? ` OK to split into 2 x ${Math.round(T / 2)} min with 2 min easy between.` : ""}` },
        { title: "Cool down: 5-8 min easy", detail: "Then 3-5 min of slow breathing." },
      ],
    };
  }
  if (key === "hiit") {
    const n = lv.hiit || 0;
    let rounds = Math.min(6 + n, 10);
    if (deload) rounds = Math.max(4, rounds - 2);
    if (light) rounds = Math.max(4, rounds - 3);
    const fin = n >= 4 && !light && !deload;
    return {
      est: Math.round(10 + rounds * 2.5 + (fin ? 4 : 0) + 13), plan: { main: rounds, mainLabel: "rounds" },
      lines: [
        { title: "Warm up: 10 min easy", detail: "Jog or bike, with three 20 s pickups." },
        { title: `${rounds} rounds: 60 s hard / 90 s easy`, detail: "About 90% effort. Bike or rower is easiest on your legs while mileage rebuilds; hill sprints if you feel fresh." },
        ...(fin ? [{ title: "Finisher: 8 x 20 s all-out / 10 s easy", detail: "Bike or rower only." }] : []),
        { title: "Core: 8 min", detail: "Hanging knee or leg raises 3 x 10, plank 2 x 45 s." },
        { title: "Cool down: 5 min easy", detail: "Walk or spin until your breathing settles." },
      ],
    };
  }
  return { lines: [], est: 0 };
}

function recoveryLines(key: SKey, sauna: boolean, pool: boolean): Line[] {
  const heat = sauna ? "Sauna at 176-200°F" : "Hot tub at 102-104°F, water up to your neck";
  if (key === "recovery") {
    return [
      pool ? { title: "15-20 min easy swim or pool walking", detail: "Active recovery. Pools are too warm to count as cold exposure." } : { title: "20-30 min easy walk", detail: "Outside if you can. Keep it truly easy." },
      { title: "10 min mobility", detail: "Static stretches, 30-60 s per muscle group, long slow exhales." },
      sauna
        ? { title: "Contrast x3: 12-15 min sauna, 1-3 min cold shower", detail: "Sauna at 176-200°F. End on cold. About 40 min of heat." }
        : { title: "Contrast x3: 10-12 min hot tub, 1-2 min cold shower", detail: "Hot tub at 102-104°F. End on cold. Sit out a minute between rounds if lightheaded." },
      { title: "5 min downshift", detail: "Slow breathing or a short NSDR session." },
    ];
  }
  const lift = key === "legs" || key === "torso" || key === "arms";
  const out: Line[] = [];
  if (lift) {
    out.push({ title: "3-5 min slow breathing right after", detail: "Helps you downshift after lifting." });
    out.push({ title: sauna ? "Optional: 15 min sauna" : "Optional: 12-15 min hot tub", detail: `${heat}. After lifting or later in the day.` });
    out.push({ title: "No cold plunge for 6-8 hours", detail: "Ice baths right after lifting can blunt strength and size gains. A cool shower is fine." });
  } else {
    out.push({ title: key === "hiit" ? "Cool down until breathing settles" : "5 min stretch after the run", detail: "Calves, hamstrings, hip flexors, 30-60 s each." });
    if (key !== "hiit") out.push({ title: sauna ? "15 min sauna" : "12-15 min hot tub", detail: heat + "." });
    out.push({ title: "1-3 min cold shower", detail: "OK on run days. Counts toward about 11 min of cold for the week." });
  }
  if (pool) out.push({ title: "Optional: 10 min easy swim or water walking", detail: "Loosens up the legs." });
  return out;
}

const SAFETY: Line[] = [
  { title: "Weekly target", detail: "About 57 min of heat and 11 min of cold, split across sessions. Build up from shorter bouts." },
  { title: "Hydrate", detail: "16-24 oz of water with electrolytes for each heat session." },
  { title: "Limits", detail: "Hot tub no hotter than 104°F and 15-20 min per bout. Sauna rounds 20 min max. Get out if you feel dizzy, nauseous, or your heart races." },
  { title: "Be smart", detail: "No alcohol with heat. Stand up slowly. Never do cold water immersion alone. Check with a doctor if you have heart or blood pressure issues." },
];

const fill = (vals: (number | null)[]): number[] => {
  const first = vals.find((v: number | null) => v !== null);
  let last = first === undefined || first === null ? 0 : first;
  return vals.map((v: number | null) => { if (v !== null) last = v; return last; });
};
const wkLabel = (i: number, n: number, w: number): string => (n <= 8 || i === 0 || i === n - 1 || i % Math.ceil(n / 5) === 0 ? `W${w}` : "");

