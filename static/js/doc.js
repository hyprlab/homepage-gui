/* One of the two files, as it is being edited: its groups and their items,
 * the version last saved, and the way back through every change. */
import { api } from "./api.js";
import { compare } from "./compare.js";
import { KINDS } from "./kinds.js";

const HISTORY = 200;
let made = 0;
export const newId = () => `n${++made}`;

export class Doc {
  constructor(kind) {
    Object.assign(this, {
      kind, cfg: KINDS[kind], path: "", text: "", mtime: null,
      loaded: false, missing: false, groups: [], saved: [], version: 0,
    });
    this.forget();
  }

  forget() {
    this.past = [];
    this.future = [];
    this.lastKey = null;
  }

  async load() {
    let data;
    try {
      data = await api(this.cfg.url);
      this.missing = false;
    } catch (err) {
      if (!err.data || !err.data.missing_file) throw err;
      data = { groups: [], path: err.data.path, text: "", mtime: null };
      this.missing = true;
    }
    this.groups = data.groups.map((group) => this.readGroup(group));
    this.stamp(data);
    this.forget();
    this.loaded = true;
  }

  readGroup({ type, [this.cfg.items]: items = [], ...rest }) {
    const group = { id: newId(), ...rest, items: items.map((item) => ({ id: newId(), ...item })) };
    if (type === "raw") group.type = "raw";
    return group;
  }

  // The file on disk is now what is on screen.
  stamp({ path, text, mtime }) {
    Object.assign(this, { path, text, mtime, saved: structuredClone(this.groups), missing: mtime === null });
    this.touch();
  }

  // What a save would write; another arrangement of the groups may be given.
  payload(groups = this.groups) {
    return {
      groups: groups.map(({ id, items, type, ...rest }) =>
        type === "raw"
          ? { ...rest, type }
          : { ...rest, type: this.cfg.items, [this.cfg.items]: items.map(({ id: _, ...item }) => item) }),
    };
  }

  touch() {
    this.version++;
    this.marks = null;
  }
  changes() {
    this.marks ||= compare(this.saved, this.groups);
    return this.marks;
  }

  // fn changes this.groups in place. Edits with the same key, such as typing
  // in one field, undo as one.
  change(key, fn) {
    const before = structuredClone(this.groups);
    fn(this.groups);
    if (!key || key !== this.lastKey) {
      this.past.push(before);
      if (this.past.length > HISTORY) this.past.shift();
    }
    this.lastKey = key;
    this.future = [];
    this.touch();
  }

  step(from, to) {
    if (!from.length) return false;
    to.push(this.groups);
    this.groups = from.pop();
    this.lastKey = null;
    this.touch();
    return true;
  }
  undo() { return this.step(this.past, this.future); }
  redo() { return this.step(this.future, this.past); }

  group(id) { return this.groups.find((g) => g.id === id); }
  find(id) {
    for (const group of this.groups) {
      const index = group.items.findIndex((item) => item.id === id);
      if (index >= 0) return { group, index, item: group.items[index] };
    }
    return null;
  }
  // Where items can go: every group but the ones kept as raw YAML.
  homes() { return this.groups.filter((g) => g.type !== "raw"); }
  total() { return this.groups.reduce((n, g) => n + g.items.length, 0); }
}
