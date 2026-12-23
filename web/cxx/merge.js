// The index of a project (ariane-code/2), from the answers of the reader for its units.
//
// The same merge as extract/codeindex.py: of what several units show, the first one counts, those without
// error before the others: an error hides names, and changes the types of the functions around it. When they all have
// errors, a name of a file is kept as soon as one of them resolves it. For a
// global variable, the declaration that carries the comment, else the definition. The answers may
// come in any order: `rank` is the place of the unit in the order of the units. An answer is a list
// of pieces (see reader.cpp); a piece that several units give counts once, for the first of them.
// A branch of #if is skipped when every unit that reads the file skips it.

const LATE = 2 ** 32;               // added to the rank of a unit with errors
const TABLES = ["functions", "decl_comments", "classes", "typedefs", "enums", "macros"];

export class Index {
  // piece: hash -> the piece itself, parsed. It is asked for once, when a unit first gives the hash.
  constructor(piece) {
    this.piece = piece;
    this.units = new Map();        // rank -> { file, errors, first_error }
    this.taken = new Map();        // hash of a piece, and the file it speaks of -> the lowest rank that gave it
    this.skipped = new Map();      // file -> what every unit skips in it, so far: [[line of the directive, line of the next]]
    this.unsure = new Map();       // file -> the names that units with errors resolve in it, while no other has read it: place -> [rank, name]
    this.tables = Object.fromEntries([...TABLES, "variables", "names"].map((t) => [t, new Map()]));   // key -> [rank, record]
  }

  // unit: { file, errors, first_error, pieces: [[file, facts, names]] }
  add(place, unit) {
    const rank = unit.errors ? place + LATE : place;
    this.units.set(place, { file: unit.file, errors: unit.errors, ...(unit.first_error ? { first_error: unit.first_error } : {}) });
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
      if (names && fresh(names + " " + file)) {
        if (rank < LATE) { first(this.tables.names, file, this.piece(names)); this.unsure.delete(file); }
        else if (!this.tables.names.has(file)) {
          if (!this.unsure.has(file)) this.unsure.set(file, new Map());
          const known = this.unsure.get(file);
          for (const n of this.piece(names)) { const at = n[0] + ":" + n[1], old = known.get(at); if (!old || rank < old[0]) known.set(at, [rank, n]); }
        }
      }
      if (!facts) { this.skipped.set(file, []); continue; }
      if (!fresh(facts + " " + file)) continue;
      const p = this.piece(facts), mine = p.skipped || [], known = this.skipped.get(file);
      this.skipped.set(file, known ? inBoth(known, mine) : mine);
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
    for (const path of [...this.tables.names.keys(), ...this.unsure.keys()].sort()) {
      const named = this.tables.names.get(path)?.[1] || [...this.unsure.get(path).values()].map(([, n]) => n).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      names[path] = named.map((n) => {
        if (n[2] === "l") return n;
        if (!place.has(n[3])) { place.set(n[3], usrs.length); usrs.push(n[3]); }
        const r = n.slice(); r[3] = place.get(n[3]);
        return r;
      });
    }
    // Where a name was resolved, the branch was kept: in a file included several times, each time otherwise.
    const skipped = {};
    for (const path of [...this.skipped.keys()].sort()) {
      const named = new Set((names[path] || []).map((n) => n[0]));
      const left = this.skipped.get(path).filter(([a, b]) => { for (let l = a + 1; l < b; l++) if (named.has(l)) return false; return true; });
      if (left.length) skipped[path] = left;
    }
    const units = [...this.units.values()];
    return {
      format: "ariane-code/2",
      source: { describe: "", project: "", ...source, units: units.length, units_with_errors: units.filter((u) => u.errors).length },
      units: units.sort((a, b) => (a.file < b.file ? -1 : 1)),
      functions, classes: plain("classes"), variables: plain("variables"), typedefs: plain("typedefs"),
      enums: plain("enums"), macros: plain("macros"), usrs, names, skipped,
    };
  }
}

// The branches that two units both skip: the innermost directives.
function inBoth(a, b) {
  const out = new Map();
  for (const x of a) for (const y of b) { const lo = Math.max(x[0], y[0]), hi = Math.min(x[1], y[1]); if (hi > lo + 1) out.set(lo + ":" + hi, [lo, hi]); }
  return [...out.values()].sort((x, y) => x[0] - y[0] || x[1] - y[1]);
}

const weight = (v) => ("comment" in v ? 2 : 0) + (v.definition ? 1 : 0);
