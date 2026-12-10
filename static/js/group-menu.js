/* What can be done to a whole group: from its heading or the sidebar. */
import { deleteGroup, moveGroup, sortGroup } from "./actions.js";
import { doc } from "./store.js";

export function groupMenu(id) {
  const d = doc();
  const at = d.groups.findIndex((g) => g.id === id);
  const few = d.groups[at].items.length < 2;
  return [
    { label: "Sort A to Z", icon: "sort", disabled: few, run: () => sortGroup(id, 1) },
    { label: "Sort Z to A", icon: "sort", disabled: few, run: () => sortGroup(id, -1) },
    null,
    { label: "Move earlier", icon: "up", disabled: at === 0, run: () => moveGroup(id, at - 1) },
    { label: "Move later", icon: "down", disabled: at === d.groups.length - 1, run: () => moveGroup(id, at + 1) },
    null,
    { label: `Delete ${d.cfg.group}`, icon: "delete", danger: true, run: () => deleteGroup(id) },
  ];
}
