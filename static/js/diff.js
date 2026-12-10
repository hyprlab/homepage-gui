/* The lines that differ between two texts, with a little around them. */

const AROUND = 3;
const LIMIT = 4e6;   // cells; past this a minimal diff isn't worth the wait

const lines = (text) => (text ? text.replace(/\n$/, "").split("\n") : []);

// Length of the longest common run of lines from each point to the end.
function table(a, b) {
  const width = b.length + 1;
  const cells = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      cells[i * width + j] = a[i] === b[j] ? cells[(i + 1) * width + j + 1] + 1
        : Math.max(cells[(i + 1) * width + j], cells[i * width + j + 1]);
    }
  }
  return (i, j) => cells[i * width + j];
}

function middle(a, b) {
  if (a.length * b.length > LIMIT) return [...a.map((text) => ["del", text]), ...b.map((text) => ["add", text])];
  const longest = table(a, b);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { out.push(["same", a[i++]]); j++; }
    else if (longest(i + 1, j) >= longest(i, j + 1)) out.push(["del", a[i++]]);
    else out.push(["add", b[j++]]);
  }
  return [...out, ...a.slice(i).map((text) => ["del", text]), ...b.slice(j).map((text) => ["add", text])];
}

// -> [["same" | "add" | "del", text], ...]
export function diffLines(before, now) {
  const a = lines(before);
  const b = lines(now);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const same = (part) => part.map((text) => ["same", text]);
  return [...same(a.slice(0, head)), ...middle(a.slice(head, a.length - tail), b.slice(head, b.length - tail)), ...same(a.slice(a.length - tail))];
}

// Long stretches with no change become ["gap", how many lines].
export function shorten(rows) {
  const near = rows.map(([kind], i) => kind !== "same" || rows.slice(Math.max(0, i - AROUND), i + AROUND + 1).some(([k]) => k !== "same"));
  const out = [];
  rows.forEach((row, i) => {
    if (near[i]) out.push(row);
    else if (out.length && out.at(-1)[0] === "gap") out.at(-1)[1]++;
    else out.push(["gap", 1]);
  });
  return out;
}
