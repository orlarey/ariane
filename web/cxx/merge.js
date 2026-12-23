// The index of a project (ariane-code/2), from the answers of the reader for its units.
//
// The same merge as extract/codeindex.py: of what several units show, the first one counts; for a
// global variable, the declaration that carries the comment, else the definition. The answers may
// come in any order: `rank` is the place of the unit in the order of the units. An answer is a list
// of pieces (see reader.cpp); a piece that several units give counts once, for the first of them.

const TABLES = ["functions", "decl_comments", "classes", "typedefs", "enums", "macros"];

export class Index {
  // piece: hash -> the piece itself, parsed. It is asked for once, when a unit first gives the hash.
  constructor(piece) {
    this.piece = piece;
    this.units = new Map();        // rank -> { file, errors, first_error }
    this.taken = new Map();        // hash of a piece, and the file it speaks of -> the lowest rank that gave it
    this.tables = Object.fromEntries([...TABLES, "variables", "names"].map((t) => [t, new Map()]));   // key -> [rank, record]
  }

  // unit: { file, errors, first_error, pieces: [[file, facts, names]] }
  add(rank, unit) {
    this.units.set(rank, { file: unit.file, errors: unit.errors, ...(unit.first_error ? { first_error: unit.first_error } : {}) });
    // Taken out first when it is replaced: the order of the index is the one of the ranks, then of the pieces.
    const put = (table, key, record) => { table.delete(key); table.set(key, [rank, record]); };
    const first = (table, key, record) => {
      const old = table.get(key);
      if (!old || rank < old[0]) put(table, key, record);
    };
    const fresh = (hash) => {
      const old = this.taken.get(hash);
      if (old !== undefined && old <= rank) return false;
      this.taken.set(hash, rank);
      return true;
    };
    for (const [file, facts, names] of unit.pieces || []) {
      if (names && fresh(names + " " + file)) first(this.tables.names, file, this.piece(names));
      if (!facts || !fresh(facts)) continue;
      const p = this.piece(facts);
      for (const t of TABLES) for (const key in p[t]) first(this.tables[t], key, p[t][key]);
      for (const key in p.variables) {
        const v = p.variables[key], old = this.tables.variables.get(key);
        const d = old ? weight(v) - weight(old[1]) : 1;
        if (d > 0 || (d === 0 && rank < old[0])) put(this.tables.variables, key, v);
      }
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
    const usrs = [], place = new Map(), names = {};
    for (const path of [...this.tables.names.keys()].sort()) {
      names[path] = this.tables.names.get(path)[1].map((n) => {
        if (n[2] === "l") return n;
        if (!place.has(n[3])) { place.set(n[3], usrs.length); usrs.push(n[3]); }
        const r = n.slice(); r[3] = place.get(n[3]);
        return r;
      });
    }
    const units = [...this.units.values()];
    return {
      format: "ariane-code/2",
      source: { describe: "", project: "", ...source, units: units.length, units_with_errors: units.filter((u) => u.errors).length },
      units: units.sort((a, b) => (a.file < b.file ? -1 : 1)),
      functions, classes: plain("classes"), variables: plain("variables"), typedefs: plain("typedefs"),
      enums: plain("enums"), macros: plain("macros"), usrs, names,
    };
  }
}

const weight = (v) => ("comment" in v ? 2 : 0) + (v.definition ? 1 : 0);
