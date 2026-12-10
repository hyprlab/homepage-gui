/* What changed between the saved groups and the ones on screen. */

const itemBody = ({ id, ...rest }) => JSON.stringify(rest);
const groupBody = ({ id, items, ...rest }) => JSON.stringify(rest);
const ids = (list) => list.map((x) => x.id);

// Whether the ones in both lists come in a different order.
function reordered(before, now) {
  const inNow = new Set(now);
  const inBefore = new Set(before);
  const a = before.filter((id) => inNow.has(id));
  const b = now.filter((id) => inBefore.has(id));
  return a.some((id, i) => id !== b[i]);
}

function index(groups) {
  const items = new Map();
  groups.forEach((g) => g.items.forEach((item) => items.set(item.id, { body: itemBody(item), home: g.id })));
  return { items, groups: new Map(groups.map((g) => [g.id, g])) };
}

function changedItems(old, cur) {
  return [...cur.items].filter(([id, { body, home }]) => {
    const was = old.items.get(id);
    return !was || was.body !== body || was.home !== home;
  }).map(([id]) => id);
}

function changedGroups(old, now) {
  return ids(now.filter((group) => {
    const was = old.groups.get(group.id);
    return !was || groupBody(was) !== groupBody(group) || reordered(ids(was.items), ids(group.items));
  }));
}

// { items, groups }: the ids to mark. count: changes a person would count.
export function compare(before, now) {
  const old = index(before);
  const cur = index(now);
  const items = new Set(changedItems(old, cur));
  const groups = new Set(changedGroups(old, now));
  const goneGroups = before.filter((g) => !cur.groups.has(g.id)).length;
  const goneItems = [...old.items].filter(([id, { home }]) => !cur.items.has(id) && cur.groups.has(home)).length;
  const order = reordered(ids(before), ids(now)) ? 1 : 0;
  return { items, groups, count: items.size + groups.size + goneGroups + goneItems + order };
}
