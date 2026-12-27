// Pure functions for the website's lab progress (no database, easy to test).
const xp = require('./labXp.json'); // same file as packages/shared/xp.json in the website

const empty = () => ({ labs: {}, lessons: {}, cases: {}, guides: {}, pledgedAt: 0, activity: {} });

function newest(a, b) {
  const merged = { ...a };
  for (const [id, entry] of Object.entries(b)) {
    if (!merged[id] || entry.updatedAt > merged[id].updatedAt) merged[id] = entry;
  }
  return merged;
}

// The newest version of each lab, lesson, case and guide wins, so two devices never undo each other's work.
function merge(a, b) {
  const activity = { ...a.activity };
  for (const [day, count] of Object.entries(b.activity)) activity[day] = Math.max(activity[day] ?? 0, count);
  const lastYear = Object.fromEntries(Object.entries(activity).sort(([x], [y]) => y.localeCompare(x)).slice(0, 366));
  const pledges = [a.pledgedAt, b.pledgedAt].filter(Boolean); // the first time counts; documents saved before this existed have none
  return {
    labs: newest(a.labs, b.labs), lessons: newest(a.lessons, b.lessons), cases: newest(a.cases, b.cases),
    guides: newest(a.guides ?? {}, b.guides ?? {}), pledgedAt: pledges.length ? Math.min(...pledges, Date.now()) : 0, activity: lastYear,
  };
}

// XP is always worked out here from the table above; a number sent by the browser is never used.
function totals(doc) {
  const sum = (group, isDone) => Object.entries(doc[group])
    .reduce((total, [id, entry]) => total + (isDone(entry) ? xp[group][id] ?? 0 : 0), 0);
  return {
    labXp: sum('labs', (e) => e.earned) + sum('lessons', (e) => e.done) + sum('cases', (e) => e.done),
    roomsDone: Object.values(doc.labs).filter((e) => e.earned).length,
  };
}

// How much of the whole course is finished: every lab, lesson and investigation in the table above.
function course(doc) {
  const isDone = { labs: (e) => e?.earned, lessons: (e) => e?.done, cases: (e) => e?.done };
  const parts = Object.fromEntries(Object.keys(isDone).map((group) => {
    const ids = Object.keys(xp[group]);
    return [group, { total: ids.length, missing: ids.filter((id) => !isDone[group](doc[group][id])) }];
  }));
  return { ...parts, complete: Object.values(parts).every((part) => part.missing.length === 0) };
}

module.exports = { xp, empty, merge, totals, course };
