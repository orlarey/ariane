// The index of a project (ariane-code/2), from the answers of the reader for its units.
//
// The same merge as extract/codeindex.py: of what several units show, the first one counts; for a
// global variable, the declaration that carries the comment, else the definition. The answers may
// come in any order: `rank` is the place of the unit in the order in which the units were given out.

const TABLES = ["functions", "decl_comments", "classes", "typedefs", "enums", "macros", "names"];

export class Index {
  constructor() {
    this.units = [];
    this.tables = Object.fromEntries([...TABLES, "variables"].map((t) => [t, new Map()]));   // key -> [rank, record]
  }

  add(rank, answer) {
    this.units.push({ file: answer.file, errors: answer.errors, ...(answer.first_error ? { first_error: answer.first_error } : {}) });
    if (answer.functions === undefined) return;       // the unit could not be read
    for (const t of TABLES) {
      const table = this.tables[t];
      for (const key in answer[t]) {
        const old = table.get(key);
        if (!old || rank < old[0]) table.set(key, [rank, answer[t][key]]);
      }
    }
    const weight = (v) => ("comment" in v ? 2 : 0) + (v.definition ? 1 : 0);
    for (const key in answer.variables) {
      const v = answer.variables[key], old = this.tables.variables.get(key);
      const d = old ? weight(v) - weight(old[1]) : 1;
      if (d > 0 || (d === 0 && rank < old[0])) this.tables.variables.set(key, [rank, v]);
    }
  }

  // The index as it stands; it can be asked before the last unit is read.
  done(source = {}) {
    const plain = (t) => Object.fromEntries([...this.tables[t]].sort((a, b) => a[1][0] - b[1][0]).map(([k, [, r]]) => [k, r]));
    const functions = plain("functions"), declared = this.tables.decl_comments;
    for (const usr in functions) {
      const d = declared.get(usr)?.[1], f = functions[usr];
      if (d && !("comment" in f)) functions[usr] = { ...f, ...d };
      else if (d && d.comment !== f.comment) functions[usr] = { ...f, declared: d };
    }
    // The keys of the names are written once, in a table; a name gives its rank there.
    const usrs = [], rank = new Map(), names = {};
    for (const path of [...this.tables.names.keys()].sort()) {
      names[path] = this.tables.names.get(path)[1].map((n) => {
        if (n[2] === "l") return n;
        if (!rank.has(n[3])) { rank.set(n[3], usrs.length); usrs.push(n[3]); }
        const r = n.slice(); r[3] = rank.get(n[3]);
        return r;
      });
    }
    return {
      format: "ariane-code/2",
      source: { describe: "", project: "", ...source, units: this.units.length, units_with_errors: this.units.filter((u) => u.errors).length },
      units: this.units.slice().sort((a, b) => (a.file < b.file ? -1 : 1)),
      functions, classes: plain("classes"), variables: plain("variables"), typedefs: plain("typedefs"),
      enums: plain("enums"), macros: plain("macros"), usrs, names,
    };
  }
}
