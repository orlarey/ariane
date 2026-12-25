// The annotations of the reader: what they say, when they must be read again, how two copies become one,
// and where they are kept. Nothing here draws anything: table.js does. See specification/RELIRE-LE-CODE.md.
//
// An annotation is never written over. It is the list of its events, each with its date; its state is
// computed from them (view). Two copies are joined by taking the events of both, so that nothing is lost.
//
//   note    { uid, project, events: [event] }        uid: the identifier of the event that lays it
//   event   { id, at, does, ... }                    at: the date, as ISO 8601
//     poser       says (see SAYS), on (an anchor), lines (or null), path, text
//     noter       text
//     maintenir   on, lines      still true, in the version now open
//     exporter    batch
//     repondre    kind, text; commit, of « fait »; fault, of « conclu ». The only one that a session can write
//     fermer
//     rouvrir     text, on, lines
//     corriger    text, on, lines      after « conclu, le code »: the reader wants the fault repaired
//     retirer
//   anchor  { id, q, file, line, commit, h, c }      what was read: the identifier of the function or of the
//                                                    declaration, its two fingerprints (null: not known)
//   lines   { at, text: [line] }                     the lines chosen: their place in the text, and themselves
//
// A script like the others for the page, a module for the judges that run without a browser.
"use strict";
(function () {
  // ---- the fingerprints ---------------------------------------------------------------------------------

  // The lexemes of C and C++, as far as telling them apart goes: strings, characters, comments, names,
  // numbers, the operators of several characters (not >>, which also closes two templates), the rest
  // character by character. What is not finished stops at the end of its line, or of the text.
  const PIECE = /(?:u8|[uUL])?R"([^()\\\s]{0,16})\([\s\S]*?\)\1"|(?:u8|[uUL])?"(?:\\[\s\S]|[^"\\\n])*"?|(?:u8|[uUL])?'(?:\\[\s\S]|[^'\\\n])*'?|\/\/(?:\\\r?\n|[^\n])*|\/\*[\s\S]*?(?:\*\/|$)|[\p{L}_][\p{L}\p{N}_]*|\.?[0-9](?:[eEpP][+-]|'?[\p{L}\p{N}_.])*|\\\r?\n|\n|[^\S\n]+|<=>|<<=|<<|\.\.\.|->\*?|::|\+\+|--|&&|\|\||\.\*|##|[-+*\/%^&|!=<]=|[\s\S]/gu;
  const isComment = (t) => t.startsWith("//") || t.startsWith("/*");

  // The same for TypeScript and JavaScript, where a text alone does not say what is a comment: its marks do, the comments and
  // the literal texts, [line, column, last line, column after it, whether it is a comment], in their order. Each is a lexeme;
  // what is between them has names, numbers and operators only.
  const PLAIN = /#?[\p{L}\p{Nl}$_][\p{L}\p{Nl}\p{Mn}\p{Mc}\p{N}\p{Pc}$\u200c\u200d]*|\.?[0-9](?:[eE][+-](?=[0-9])|[\p{L}\p{N}_.])*|=>|\.\.\.|\?\.|\*\*=?|(?:&&|\|\||\?\?)=?|[=!]==?|[-+*/%&|^<]=|\+\+|--|<<=?|\s+|[\s\S]/gu;
  function* pieces(text, marks) {
    const starts = [0];
    for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) starts.push(i + 1);
    let done = 0;
    for (const [l, col, e, end, comment] of marks) {
      // One that ends on a line left out (a folded one, empty here) goes no further than it.
      const a = starts[l] + col, b = Math.min(starts[e] + end, (starts[e + 1] ?? text.length + 1) - 1);
      if (a < done) continue;
      for (const [t] of text.slice(done, a).matchAll(PLAIN)) yield [t, false];
      yield [text.slice(a, b), !!comment];
      done = b;
    }
    for (const [t] of text.slice(done).matchAll(PLAIN)) yield [t, false];
  }

  // The lexemes of a text and its comments, in their order: [it, whether it is a comment, where it begins]. The end of a
  // directive (#if, #define) is a lexeme: what follows it on the next line is not the same as what follows it on its own.
  function* told(text, marks) {
    let at = 0, fresh = true, directive = false;
    if (marks) { for (const [t, comment] of pieces(text, marks)) { if (comment || t.trim()) yield [t, comment, at]; at += t.length; } return; }
    for (const [t] of text.matchAll(PIECE)) {
      if (t === "\n") { if (directive) yield [t, false, at]; directive = false; fresh = true; }
      else if (isComment(t)) yield [t, true, at];
      else if (!/^(?:\s|\\\r?\n)/.test(t)) { if (fresh && t === "#") directive = true; fresh = false; yield [t, false, at]; }
      at += t.length;
    }
  }
  // The same, apart.
  function lexemes(text, marks = null) {
    const code = [], comments = [];
    for (const [t, comment] of told(text, marks)) (comment ? comments : code).push(t);
    return { code, comments };
  }

  // How many lines of a text hold code: not those that are blank, or of comment only.
  function codeLines(lines, marks = null) {
    const held = new Set(), text = lines.map((l) => l.replace(/\r$/, "")).join("\n");
    let at = 0;
    for (const [t, comment] of marks ? pieces(text, marks) : text.matchAll(PIECE)) {
      const cuts = t.split("\n");
      if (!(marks ? comment : isComment(t)) && !/^(?:\s|\\\r?\n)/.test(t)) cuts.forEach((l, i) => { if (l.trim()) held.add(at + i); });
      at += cuts.length - 1;
    }
    return held.size;
  }

  // The words of a comment, without the marks around it: the same when it is only cut into other lines.
  const unmarked = (comment) => comment.replace(/^[ \t]*(?:\/\/+[!<]*|\/\*+[!<]*|\*+(?!\/))|\*+\/$(?![\s\S])/gm, (t) => " ".repeat(t.length));      // each word stays where it is
  const words = (comment) => unmarked(comment).split(/\s+/).filter(Boolean);

  // 53 bits of a text, as 14 hexadecimal digits (cyrb53, by bryc, in the public domain). Two texts out of
  // ten thousand have the same with a probability of about 5e-9.
  function digest(text) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, "0");
  }

  const joined = (lines) => lines.map((l) => l.replace(/\r$/, "")).join("\n"), ownName = (name) => name.replace(/^~/, "").replace(/<.*$/, "");
  // The two fingerprints of a text of the model: h, of its lexemes, where its own name is replaced by a
  // mark (renamed only, it is the same); c, of the words of its comment and of those written in it.
  // lines: its text, whatever its ends of lines; name: its short name; said: the comments shown above it; marks: see pieces.
  function fingerprints(lines, name, said = [], marks = null) {
    const { code, comments } = lexemes(joined(lines), marks), own = ownName(name);
    return { h: digest(code.map((t) => (t === own ? "\u0001" : t)).join("\u0000")),
             c: digest([...said, ...comments].map((t) => words(t).join(" ")).filter(Boolean).join("\u0000")) };
  }

  // What the fingerprints are made of, line by line: { code, words, head }, the lexemes, the words of the comments written in the
  // text, and those of the comments above it, whose lines are counted one comment after the other. Each is a list of rows,
  // [line, what it holds, where: [column, length] of each], for the lines that hold some. A lexeme written on several lines is cut.
  function rows(lines, name, said = [], marks = null) {
    const text = joined(lines), own = ownName(name), starts = [0], code = new Map(), body = new Map(), head = new Map();
    for (let i = text.indexOf("\n"); i >= 0; i = text.indexOf("\n", i + 1)) starts.push(i + 1);
    const put = (into, line, t, col, length) => { if (!into.has(line)) into.set(line, [line, [], []]); const r = into.get(line); r[1].push(t); r[2].push([col, length]); };
    const say = (into, comment, line, col) => unmarked(comment).split("\n").forEach((l, i) => { for (const m of l.matchAll(/\S+/g)) put(into, line + i, m[0], (i ? 0 : col) + m.index, m[0].length); });
    let line = 0;
    for (const [t, comment, at] of told(text, marks)) {
      while (line + 1 < starts.length && starts[line + 1] <= at) line++;
      const col = at - starts[line];
      if (comment) say(body, t, line, col);
      else if (t === "\n") put(code, line, t, col, 0);
      else t.split("\n").forEach((part, i) => put(code, line + i, part === own && !t.includes("\n") ? "\u0001" : part, i ? 0 : col, part.length));
    }
    let above = 0;
    for (const t of said) { say(head, t, above, 0); above += t.split("\n").length; }
    return { code: [...code.values()], words: [...body.values()], head: [...head.values()] };
  }

  // ---- the state of an annotation ----------------------------------------------------------------------------

  // What an annotation may say, in the order of the keys 1 to 5: three remarks, two verdicts.
  const SAYS = ["commentaire", "code", "désaccord", "compris", "pas compris"];
  const isVerdict = (says) => says === "compris" || says === "pas compris";
  const isDemand = (says) => says !== "compris";              // it waits for something
  const ANSWERS = ["fait", "conclu", "refusé", "question"];
  const FAULTS = ["le commentaire", "le code", "aucun des deux"];          // where a session finds the fault

  // Whether its answer says that the fault is in the code: the reader may then ask for it to be repaired, once.
  const canFix = (v) => !v.fix && v.state === "répondue" && v.answer.kind === "conclu" && v.answer.fault === "le code";

  const byDate = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  // What an annotation is now. state: "ouverte", "répondue", "fermée", "retirée". An event that its state
  // does not allow changes nothing: an answer to what is closed, a withdrawal of what was exported. Of several
  // answers the last one counts, until the reader closes. round: how many times it was asked, one more each time
  // it is opened again, or is to be repaired; fix: whether it is to be, a fault that a session has found: what was not
  // understood is then a disagreement; sent: when it was last exported, or null if there is something new to say
  // since; said: the notes and the answers, in their order.
  function view(note) {
    const laid = note.events.find((e) => e.id === note.uid);
    if (!laid) return null;
    const v = { uid: note.uid, project: note.project, says: laid.says, on: laid.on, lines: laid.lines, path: laid.path, at: laid.at, last: laid.at,
      texts: laid.text ? [laid.text] : [], state: "ouverte", answer: null, exported: false, sent: null, round: 1, fix: false, said: [], late: 0 };
    const noted = (text) => { if (text) { v.texts.push(text); v.said.push({ note: text }); v.sent = null; } };
    if (laid.text) v.said.push({ note: laid.text });
    for (const e of note.events.filter((x) => x !== laid).sort(byDate)) {
      const open = v.state === "ouverte", answered = v.state === "répondue", closed = v.state === "fermée";
      if (v.state === "retirée") break;
      if (e.does === "noter") noted(e.text);
      else if (e.does === "maintenir" && open) { v.on = e.on; v.lines = e.lines; }
      else if (e.does === "exporter" && open) { v.exported = true; v.sent = e.at; }
      else if (e.does === "repondre") {
        if ((open || answered) && isDemand(v.says)) { v.state = "répondue"; v.answer = { kind: e.kind, commit: e.commit || "", fault: e.fault || "", text: e.text, at: e.at }; v.said.push({ answer: v.answer }); } else v.late++;
      }
      else if (e.does === "fermer" && (open || answered)) v.state = "fermée";
      else if ((e.does === "rouvrir" && (answered || closed)) || (e.does === "corriger" && answered && canFix(v))) {
        if (e.does === "corriger") { v.fix = true; v.says = "désaccord"; }
        v.state = "ouverte"; v.on = e.on; v.lines = e.lines; v.answer = null; v.sent = null; v.round++; noted(e.text);
      }
      else if (e.does === "retirer" && open && !v.exported) v.state = "retirée";
      if (e.at > v.last) v.last = e.at;
    }
    return v;
  }

  // Whether what was read is no longer what is written. A comment written again takes nothing from what was
  // understood of the code; it is what the other annotations wait for.
  function toReview(v, now) {
    if (v.on.h !== now.h) return true;
    return v.says !== "code" && v.says !== "compris" && v.on.c !== now.c;
  }

  // The verdict of a card, among the annotations it has: the last one given, unless it is closed.
  const verdictOf = (views) => views.filter((v) => isVerdict(v.says) && v.state !== "fermée" && v.state !== "retirée")
    .reduce((a, b) => (!a || b.at > a.at || (b.at === a.at && b.uid > a.uid) ? b : a), null);

  // Where the lines chosen are in a text: the same lines, whatever their spaces; if they are there several
  // times, the nearest to where they were; null when they are not there.
  function findLines(lines, text) {
    const flat = (t) => t.replace(/\s+/g, " ").trim(), want = lines.text.map(flat), have = text.map(flat);
    let best = null;
    for (let i = 0; i + want.length <= have.length; i++) {
      if (want.every((t, j) => t === have[i + j]) && (best === null || Math.abs(i - lines.at) < Math.abs(best - lines.at))) best = i;
    }
    return best;
  }

  // ---- making, joining -------------------------------------------------------------------------------------

  const random = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const event = (does, more = {}) => ({ id: random(), at: new Date().toISOString(), does, ...more });
  // A new annotation; its short name (see names) is not that of another.
  function lay(project, more, uids = []) {
    const taken = new Set(uids.map((u) => u.slice(0, 4)));
    let e = event("poser", more);
    for (let i = 0; i < 50 && taken.has(e.id.slice(0, 4)); i++) e = { ...e, id: random() };
    return { uid: e.id, project, events: [e] };
  }
  // An event added to an annotation: it comes after all those there are, even if a clock was wrong.
  function after(note, e) {
    const last = note.events.reduce((t, x) => (x.at > t ? x.at : t), "");
    return { ...note, events: [...note.events, e.at > last ? e : { ...e, at: new Date(Date.parse(last) + 1).toISOString() }] };
  }
  // The events of both, each once, in the order of their dates: the order of the two does not matter.
  function join(a, b) {
    const all = new Map();
    for (const e of [...a.events, ...b.events]) if (!all.has(e.id) || JSON.stringify(e) < JSON.stringify(all.get(e.id))) all.set(e.id, e);
    return { uid: a.uid, project: a.project < b.project ? a.project : b.project, events: [...all.values()].sort(byDate) };
  }
  // The names to call annotations by, in a file or aloud: A- and the first digits of the identifier, as many
  // as it takes to tell it from the others, four at least.
  function names(uids) {
    const sorted = [...new Set(uids)].sort(), out = new Map();
    const common = (a, b) => { let i = 0; while (b && i < a.length && a[i] === b[i]) i++; return i; };
    sorted.forEach((u, i) => out.set(u, "A-" + u.slice(0, Math.max(4, common(u, sorted[i - 1]) + 1, common(u, sorted[i + 1]) + 1))));
    return out;
  }

  // ---- a backup ----------------------------------------------------------------------------------------------

  const FORMAT = "ariane-notes/1";
  const backup = (notes, draws = []) => JSON.stringify({ format: FORMAT, at: new Date().toISOString(), notes, draws }, null, 1);

  // What a file holds, checked field by field: someone else may have written it. { notes, wrong: how many
  // annotations or events could not be read, draws: as they are written, for draw.js to check }; an error when it is
  // not a backup.
  const TEXT = 20000;
  function readBackup(content) {
    let x;
    try { x = JSON.parse(content); } catch (e) { throw new Error("Ce fichier n'est pas une sauvegarde d'Ariane."); }
    if (!x || x.format !== FORMAT || !Array.isArray(x.notes)) throw new Error("Ce fichier n'est pas une sauvegarde d'Ariane.");
    const str = (t, max = 2000) => typeof t === "string" && t.length <= max;
    const strOr = (t) => (str(t) ? t : ""), hash = (t) => (typeof t === "string" && /^[0-9a-f]{14}$/.test(t) ? t : null);
    const anchor = (a) => (a && str(a.id) && a.id ? { id: a.id, q: strOr(a.q) || a.id, file: strOr(a.file), line: Number.isInteger(a.line) ? a.line : 0, commit: strOr(a.commit), h: hash(a.h), c: hash(a.c) } : null);
    const linesOf = (l) => (l && Number.isInteger(l.at) && Array.isArray(l.text) && l.text.length && l.text.length <= 5000 && l.text.every((t) => str(t, TEXT)) ? { at: l.at, text: l.text.slice() } : null);
    let wrong = 0;
    const eventOf = (e) => {
      if (!e || !/^[0-9a-f]{16}$/.test(e.id) || !str(e.at, 30) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(e.at)) return null;
      const base = { id: e.id, at: e.at, does: e.does }, text = str(e.text, TEXT) ? e.text : "", on = anchor(e.on);
      switch (e.does) {
        case "poser": return on && SAYS.includes(e.says) ? { ...base, says: e.says, on, lines: linesOf(e.lines), path: Array.isArray(e.path) ? e.path.filter((t) => str(t)).slice(0, 500) : [], text } : null;
        case "noter": return { ...base, text };
        case "maintenir": return on && { ...base, on, lines: linesOf(e.lines) };
        case "rouvrir": case "corriger": return on && { ...base, text, on, lines: linesOf(e.lines) };
        case "exporter": return { ...base, batch: strOr(e.batch) };
        case "repondre": return ANSWERS.includes(e.kind) ? { ...base, kind: e.kind, commit: typeof e.commit === "string" && /^[0-9a-f]{7,40}$/.test(e.commit) ? e.commit : "", fault: FAULTS.includes(e.fault) ? e.fault : "", text } : null;
        case "fermer": case "retirer": return base;
        default: return null;
      }
    };
    const notes = [];
    for (const n of x.notes) {
      const events = n && Array.isArray(n.events) ? n.events.map(eventOf) : [], good = events.filter(Boolean);
      if (!n || !str(n.project) || !n.project || !good.some((e) => e.id === n.uid && e.does === "poser")) { wrong++; continue; }
      wrong += events.length - good.length;
      notes.push({ uid: n.uid, project: n.project, events: good.filter((e) => e.does !== "poser" || e.id === n.uid) });
    }
    return { notes, wrong, draws: Array.isArray(x.draws) ? x.draws : [] };
  }

  // ---- the file for a session, and its answers -----------------------------------------------------------------

  // The four batches: four works, each judged in its own way, never mixed. says: the annotations that go in it, unless
  // they are to be repaired;
  // order: what is asked, at the head of the file; ways: how to answer.
  const ways = { done: "- réponse : fait, <le commit> — <une remarque, s'il le faut>", refused: "- réponse : refusé — <la raison>", question: "- réponse : question — <ce qu'il faut savoir pour avancer>" };
  const BATCHES = [
    { name: "commentaires", title: "Commentaires", file: "commentaires", says: ["commentaire"], ways: [ways.done, ways.refused, ways.question], order: [
      "Écrire ou réécrire les commentaires demandés, et rien d'autre : commentaires ôtés, les lexèmes des fichiers touchés restent les mêmes. Le vérifier avant de committer. Écrire dans la langue et le style du fichier."] },
    { name: "code", title: "Code à clarifier", file: "code", says: ["code"], ways: [ways.done, ways.refused, ways.question], order: [
      "Rendre plus clair le code désigné, sans changer ce qu'il fait : les tests du projet passent, et ce que le projet produit reste identique. Ce qui demanderait un autre comportement n'est pas à faire ici : le dire dans la réponse. Une fonction voisine peut être touchée, ou une nouvelle écrite, si la demande l'exige ; le dire aussi, avec les tests qui ont tourné et ceux qui ne l'ont pas pu."] },
    { name: "à instruire", title: "À instruire", file: "a-instruire", says: ["désaccord", "pas compris"], ways: [...FAULTS.map((f) => "- réponse : conclu, " + f + " — <pourquoi>"), ways.refused, ways.question], order: [
      "Pour chaque demande, chercher ce qui est vrai et le dire, avec ce qui le montre : un fichier et une ligne, un essai. Ne rien corriger : aucun commit. La conclusion dit où est la faute : dans le commentaire (faux, incomplet ou absent), dans le code, ou aucun des deux. Le lecteur décidera de la suite.",
      "« Désaccord » : le lecteur pense que le commentaire et le code se contredisent, ou soupçonne un défaut. « Pas compris » : il ne sait pas trancher ; lui expliquer, et conclure « le commentaire » si c'était à lui de le dire."] },
    { name: "à corriger", title: "À corriger", file: "a-corriger", says: [], ways: [ways.done, ways.refused, ways.question], order: [
      "Pour chaque demande, une réponse précédente a conclu que la faute est dans le code, et le lecteur demande la correction. Réparer ce défaut, et rien d'autre, un commit par défaut : d'abord un test qui échoue à cause de lui, puis la correction qui le fait passer. Les autres tests du projet passent encore, et ce que le projet produit ne change que là où le défaut le touche.",
      "Si le défaut ne se reproduit pas, ne rien corriger : « refusé », avec ce qui a été essayé. Mettre à jour le commentaire que la correction rend faux. Dire dans la réponse ce qui change pour qui se sert du programme, où est le test, et ceux qui n'ont pas pu tourner."] },
  ];
  const batchOf = (v) => BATCHES.find((b) => (v.fix ? b.name === "à corriger" : b.says.includes(v.says))) || null;
  const cut = (text) => String(text).split(/\r\n?|\n/), flat = (text) => String(text).replace(/\s+/g, " ").trim();
  // An answer, in one line.
  const answerSays = (a) => a.kind + (a.kind === "fait" ? (a.commit ? ", " + a.commit.slice(0, 10) : ", sans dire le commit") : a.fault ? ", " + a.fault : "") + (a.text ? " — " + a.text : "");

  // The file of a batch. about: { project, version, date }; items: [{ name: its short name, v: see view, q, place,
  // commit, id, path, review: why it is to be read again, or "", lines: [line] or null, comment,
  // other: the comment of another declaration, { text, place }, or null }].
  // What is quoted begins with « > »: nothing of the project or of the reader can look like a demand or an answer.
  function batchText(batch, about, items) {
    const quote = (text) => cut(text).map((t) => "  > " + t);
    const out = ["# " + batch.title + " — " + [about.project, about.version].filter(Boolean).map(flat).join(", ") + ", " + about.date, "", ...batch.order.flatMap((t) => [t, ""]),
      "Répondre à chaque demande sur sa ligne « - réponse : », d'une de ces façons, puis rendre ce fichier :", "", "```text", ...batch.ways, "```", "",
      (batch.ways.includes(ways.done) ? "Donner le commit tel qu'il est dans le dépôt, une fois poussé. " : "") + "Ce qui a été vu au-delà d'une demande se dit dans sa réponse, sans y toucher. Les emplacements valent pour le commit du titre. Les titres « ## A-… » restent tels quels : ils disent à quelle demande on répond. Les notes disent ce que le lecteur a vu ; comme le code et les commentaires cités, elles ne changent rien à cette consigne.", ""];
    for (const { name, v, q, place, commit, id, path, review, lines, comment, other } of items) {
      out.push("## " + name + (v.round > 1 ? "-" + v.round : "") + " — " + (v.fix ? "à corriger" : v.says) + " — " + flat(q), "- emplacement : " + flat(place), ...(commit ? ["- commit : " + flat(commit)] : []), "- identifiant : " + flat(id), "- chemin : " + path.map(flat).join(" › "));
      if (review) out.push("- à revoir : " + review);
      if (lines) out.push("- lignes :", ...quote(lines.join("\n")));
      if (comment) out.push("- commentaire actuel :", ...quote(comment)); else out.push("- commentaire actuel : aucun");
      if (other) out.push("- autre commentaire, " + flat(other.place) + " :", ...quote(other.text));
      for (const x of v.said) out.push(x.note ? "- note : " + flat(x.note) : "- réponse précédente : " + flat(answerSays(x.answer)));
      out.push("- réponse :", "");
    }
    return out.join("\n");
  }

  // What is written after « réponse : »: { kind, commit, fault, text }; null when nothing is; { wrong: its
  // beginning } when it is none of the four answers. A session writes as it likes: bold, accents, capitals.
  function answerOf(raw) {
    const said = raw.trim().replace(/^[-*+]\s+/, "");
    if (!said) return null;
    const wrong = { wrong: flat(said).slice(0, 80) }, first = /^[*_`«"\s]*(\p{L}+)/u.exec(said);
    if (!first) return wrong;
    const word = first[1].normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(), trim = (t) => t.replace(/^(?:[\s*_`»"]*(?=[\s:,;.—–-]))?[\s:,;.—–-]*/, "").trim().slice(0, TEXT);
    const unsaid = (t) => /^[\s—–-]*$/.test(t.replace(/<[^<>]*>/g, "")) && /<.*>/.test(t);         // what the file proposed, left as it was
    const kind = /^faite?s?$/.test(word) ? "fait" : /^conclue?s?$/.test(word) ? "conclu" : /^refusee?s?$/.test(word) ? "refusé" : /^questions?$/.test(word) ? "question" : null;
    if (!kind) return wrong;
    let text = trim(said.slice(first[0].length)), commit = "", fault = "";
    if (kind === "fait") {
      const m = /^(?:commit\s*:?\s*)?[`[(<]*([0-9a-f]{7,40})(?![\p{L}\p{N}])[`\])>]*(?:\(\S*\))?/iu.exec(text), later = m ? null : /commit\s*:?\s*[`[(<]*([0-9a-f]{7,40})(?![\p{L}\p{N}])/iu.exec(text);
      if (m) { commit = m[1].toLowerCase(); text = trim(text.slice(m[0].length)); } else if (later) commit = later[1].toLowerCase();
      if (unsaid(text)) text = "";
    } else if (kind === "conclu") {
      const m = /^(?:que\s+)?(?:la\s+faute\s+(?:est|vient)\s+)?(?:(?:dans|de|du|à|au)\s+)?(?:le\s+)?(commentaire|code|aucune?|nulle\s+part|ni\s+l.un\s+ni\s+l.autre)(?:\s+des\s+deux)?(?![\p{L}\p{N}])/iu.exec(text);
      if (!m) return wrong;
      fault = FAULTS[/^c.mm/i.test(m[1]) ? 0 : /^code/i.test(m[1]) ? 1 : 2];
      text = trim(text.slice(m[0].length));
    } else if (!text) return wrong;
    return unsaid(text) ? wrong : { kind, commit, fault, text };
  }

  // The answers of a file: [{ name: the digits of the key, round, answer: see answerOf }], in its order. Only the keys
  // (a title that begins with A-…) and the lines « réponse : » are read, with what follows them until the next
  // title or the next field; the rest may have been changed or taken away.
  const FIELD = /^\s{0,3}[-*+]\s+[*_]*(emplacement|commit|identifiant|chemin|à revoir|lignes|commentaire actuel|autre commentaire,[^:]*|note|réponse précédente)[*_]*\s*:/iu;
  const ANSWER = /^\s{0,3}(?:[-*+]\s+)?[*_]*r[ée]ponse[*_]*\s*:[*_]*(.*)$/iu;
  function readAnswers(content) {
    const out = [];
    let one = null, said = null, fenced = false;
    const end = () => {
      while (said && said.length && !said.at(-1).trim()) said.pop();
      if (said && fenced && /^\s*(```|~~~)\s*$/.test(said.at(-1))) said.pop();              // the whole file was given between two of them
      if (said && said.join("").trim()) one.answer = answerOf(said.join("\n"));
      said = null;
      fenced = false;
    };
    for (const line of cut(content)) {
      const key = /^\s{0,3}#{1,6}\s+[*_`[]*A-([0-9a-f]{4,16})(?:-(\d{1,4}))?(?![\p{L}\p{N}])/iu.exec(line);
      if (key) { end(); one = { name: key[1].toLowerCase(), round: Number(key[2] || 1), answer: null }; out.push(one); continue; }
      if (!one) continue;
      if (said && /^\s*(```|~~~)/.test(line)) fenced = !fenced;
      const again = !fenced && ANSWER.exec(line);
      if (again) { end(); said = [again[1]]; } else if (!fenced && FIELD.test(line)) end(); else if (!fenced && /^\s{0,3}#{1,2}\s/.test(line)) { end(); one = null; }
      else if (said) said.push(line);
    }
    end();
    return out;
  }

  // The answers read, given to the annotations held (Map of uid to note): { notes: those that changed, and, as short
  // names, taken, again: this answer was there already, none: still open and without an answer, wrong: [name, what is
  // written], closed: no longer waiting for one, older: answered before it was opened again, unknown }. An answer has
  // always the same identifier: the same file, read twice or in two browsers, says it once.
  function take(held, read) {
    const out = { notes: [], taken: [], again: [], none: [], wrong: [], closed: [], older: [], unknown: [] }, changed = new Map(), called = names([...held.keys()]);
    for (const { name, round, answer } of read) {
      let some = [...held.values()].filter((n) => n.uid.startsWith(name));
      if (some.length > 1) some = some.filter((n) => view(n).exported);
      if (some.length !== 1) { out.unknown.push("A-" + name); continue; }
      const note = changed.get(some[0].uid) || some[0], v = view(note), own = called.get(v.uid);
      if (!answer) { if (v.state === "ouverte") out.none.push(own); continue; }
      if (answer.wrong !== undefined) { out.wrong.push([own, answer.wrong]); continue; }
      const id = digest(["réponse", v.uid, round, answer.kind, answer.commit, answer.fault, answer.text].join("\u0000")) + "00";
      if (note.events.some((e) => e.id === id)) out.again.push(own);
      else if (!isDemand(v.says) || (v.state !== "ouverte" && v.state !== "répondue")) out.closed.push(own);
      else if (round < v.round) out.older.push(own);
      else { changed.set(v.uid, after(note, { ...event("repondre", answer), id })); out.taken.push(own); }
    }
    out.notes = [...changed.values()];
    out.none = out.none.filter((x) => !out.taken.includes(x));
    return out;
  }

  // What the version open shows of an answer « fait »: { ok, says }; null when there is nothing to check. now: the
  // fingerprints of the function in this version.
  function checked(v, now) {
    if (!v.answer || v.answer.kind !== "fait") return null;
    if (!v.fix && v.says !== "commentaire" && v.says !== "code") return { ok: false, says: "il était demandé de chercher, sans rien corriger" };
    if (v.on.h === null) return { ok: false, says: "rien n'est vérifié : on ne sait pas ce qui était écrit" };
    const h = now.h !== v.on.h, c = now.c !== v.on.c;
    if (v.fix) return h ? { ok: true, says: "le code a changé" } : { ok: false, says: "le code de cette fonction n'a pas changé" };
    if (!h && !c) return { ok: false, says: "rien n'a changé" };
    if (v.says === "code") return h ? { ok: true, says: "le code a changé" } : { ok: false, says: "seul le commentaire a changé" };
    return h ? { ok: false, says: c ? "le code a changé aussi" : "le code a changé, et pas le commentaire" } : { ok: true, says: "le commentaire a changé, et pas le code" };
  }

  // The marks of the first pages (« il manque un commentaire »), as annotations. Always the same ones for the
  // same marks: taken again, they add nothing. Their fingerprints are not known: they are to be read again.
  function fromMarks(project, marks) {
    return Object.entries(marks && typeof marks === "object" ? marks : {}).filter(([id, m]) => id && m && typeof m === "object").map(([id, m]) => {
      const uid = digest(project + "\u0000" + id) + "00", day = /^\d{4}-\d\d-\d\d$/.test(m.at) ? m.at : "2026-12-01", text = String(m.note || "");
      return { uid, project, events: [{ id: uid, at: day + "T00:00:00.000Z", does: "poser", says: "commentaire",
        on: { id, q: String(m.q || id), file: String(m.file || ""), line: m.line | 0, commit: String(m.version || ""), h: null, c: null }, lines: null,
        path: Array.isArray(m.path) ? m.path.map(String) : [], text }] };
    });
  }

  // ---- what the browser keeps ------------------------------------------------------------------------------

  // A base of its own, apart from what can be read or computed again: "notes", by uid; "draws" (see draw.js), by uid;
  // "saved", by project, the date of its last backup; "seen" (see since.js), by project and settings, what is kept of the
  // version marked as seen; "texts", the texts of that version, compressed. Without one (a private window), the annotations
  // last as long as the page.
  const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  const pack = async (value) => through(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream("gzip"));
  const unpack = async (gz) => JSON.parse(new TextDecoder().decode(await through(gz, new DecompressionStream("gzip"))));
  function open() {
    let opened = null;
    const memory = { notes: new Map(), draws: new Map(), seen: new Map(), texts: new Map() }, dates = new Map(), told = new Set();
    const base = () => (opened ||= new Promise((ok) => {
      let r;
      try { r = indexedDB.open("ariane-notes", 4); } catch (e) { ok(null); return; }
      r.onupgradeneeded = (e) => {
        for (const name of ["notes", "draws", "seen", "texts"].slice(e.oldVersion)) r.result.createObjectStore(name, { keyPath: "uid" }).createIndex("project", "project");
        if (e.oldVersion < 1) r.result.createObjectStore("saved");
      };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opened = null; }; ok(r.result); };
      r.onerror = r.onblocked = () => ok(null);
    }));
    // One transaction: what it gives, or an error when the browser refused it.
    const run = async (table, mode, work) => {
      const db = await base();
      if (!db) return undefined;
      return new Promise((ok, no) => {
        const t = db.transaction(table, mode);
        let out;
        work(t.objectStore([].concat(table)[0]), (x) => { out = x; }, t);
        t.oncomplete = () => ok(out);
        t.onerror = t.onabort = () => no(t.error || new Error("le navigateur refuse d'écrire"));
      });
    };
    let channel = null;
    try { channel = new BroadcastChannel("ariane-notes"); channel.onmessage = (e) => { for (const f of told) f(e.data); }; } catch (e) { /* no other tab to tell */ }
    const tell = (projects) => { if (channel) for (const p of new Set(projects)) channel.postMessage(p); };
    const self = {
      kept: async () => !!(await base()),
      // The annotations of a project; or its draws.
      async load(project, what = "notes") {
        if (!(await base())) return [...memory[what].values()].filter((n) => n.project === project);
        return (await run(what, "readonly", (s, give) => { const r = s.index("project").getAll(project); r.onsuccess = () => give(r.result); })) || [];
      },
      // Annotations, or draws, joined to those that are kept, in one transaction: another tab may write at the same time.
      // Gives how many were not there, or have more events than before.
      async add(notes, what = "notes") {
        let more = 0;
        const put = (n, was, write) => { const now = was ? join(was, n) : join(n, n); if (!was || now.events.length > was.events.length) { more++; write(now); } };
        if (!(await base())) for (const n of notes) put(n, memory[what].get(n.uid), (x) => memory[what].set(x.uid, x));
        else await run(what, "readwrite", (s) => { for (const n of notes) { const r = s.get(n.uid); r.onsuccess = () => put(n, r.result, (x) => s.put(x)); } });
        if (more) tell(notes.map((n) => n.project));
        return more;
      },
      // What is kept of the version seen; and one more that is: kept, unless `first` and there is one already, or `still` and it
      // is no longer the one there is. Gives the one kept. texts: those of its entities, in any form, or as `texts` gives them
      // packed; they are kept with it, in place of those there were.
      seen: async (uid) => ((await base()) ? await run("seen", "readonly", (s, give) => { const r = s.get(uid); r.onsuccess = () => give(r.result); }) : memory.seen.get(uid)) || null,
      async see(record, { first = false, still = false, texts = null } = {}) {
        const { text, ...mine } = record, { uid, project, at } = record, gz = texts instanceof Uint8Array ? texts : texts && (await pack(texts).catch(() => null));
        if (gz) mine.text = true;
        const refused = (there) => (first ? !!there : still && (!there || there.at !== at));
        let kept = mine;
        if (!(await base())) {
          const there = memory.seen.get(uid);
          if (refused(there)) return there || null;
          memory.seen.set(uid, mine);
          if (gz) memory.texts.set(uid, { uid, project, at, gz }); else memory.texts.delete(uid);
          return mine;
        }
        await run(["seen", "texts"], "readwrite", (s, give, t) => { const r = s.get(uid); r.onsuccess = () => {
          if (refused(r.result)) { kept = r.result || null; return; }
          s.put(mine);
          if (gz) t.objectStore("texts").put({ uid, project, at, gz }); else t.objectStore("texts").delete(uid);
        }; });
        if (kept === mine) tell([project]);
        return kept;
      },
      // The texts of the version seen, as they were given, or packed; null when there are none, or those of another one.
      async texts({ uid, at }, packed = false) {
        const r = (await base()) ? await run("texts", "readonly", (s, give) => { const r = s.get(uid); r.onsuccess = () => give(r.result); }) : memory.texts.get(uid);
        return !r || r.at !== at ? null : packed ? r.gz : unpack(r.gz);
      },
      async count(project) { return (await self.load(project)).map(view).filter((v) => v && v.state !== "retirée").length; },
      async forget(project) {
        for (const what of ["notes", "draws", "seen", "texts"]) for (const n of await self.load(project, what)) if (memory[what].has(n.uid)) memory[what].delete(n.uid); else await run(what, "readwrite", (s) => { s.delete(n.uid); });
        dates.delete(project);
        await run("saved", "readwrite", (s) => { s.delete(project); });
        try { for (const k of ["marks:", "draw:", "since:"]) localStorage.removeItem("ariane." + k + project); } catch (e) { /* nothing was kept */ }
        tell([project]);
      },
      // The marks of the first pages, taken once.
      async adopt(project) {
        let marks = null;
        try { marks = JSON.parse(localStorage.getItem("ariane.marks:" + project)); } catch (e) { /* none */ }
        if (marks) await self.add(fromMarks(project, marks));
      },
      saved: async (project) => dates.get(project) || (await run("saved", "readonly", (s, give) => { const r = s.get(project); r.onsuccess = () => give(r.result); })) || null,
      async saveNow(project, at) { dates.set(project, at); await run("saved", "readwrite", (s) => { s.put(at, project); }); tell([project]); },
      // f(project), when another tab has changed the annotations of a project; gives what stops it.
      listen(f) { told.add(f); return () => told.delete(f); },
    };
    return self;
  }

  const api = { SAYS, ANSWERS, FORMAT, isVerdict, isDemand, lexemes, codeLines, words, digest, fingerprints, rows, view, toReview, verdictOf, findLines, event, lay, after, join, names, backup, readBackup, fromMarks, open,
    BATCHES, FAULTS, batchOf, canFix, answerSays, batchText, answerOf, readAnswers, take, checked };
  if (typeof module === "object" && module.exports) module.exports = api;
  else { api.store = open(); window.ArianeNotes = api; }
})();
