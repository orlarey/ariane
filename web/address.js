// The address of a page says what it shows: a project, a commit, the settings of the reading when they
// are not those of the project, and the pile of the front, from its first card to its last.
//
//   ?repo=owner/name&ref=commit&src=folder&not=pattern&from=name&def=NAME&lang=typescript&at=name&at=name

const FIELDS = { src: "sources", not: "ecarter", from: "departs", def: "definitions", lang: "langage" };

// What stays as it is in the address, for it to be read by a person.
const plain = (text) => encodeURIComponent(text).replace(/%(2F|3A|40|2C|24|3B)/g, decodeURIComponent);

const REPO = /^[A-Za-z0-9][\w.-]*\/[\w.-]+$/;

// The parts of an address; null for the bare one. `settings` has only the fields that are there.
export function parse(search) {
  const q = new URLSearchParams(search), repo = q.get("repo");
  if (repo === null) return null;
  if (!REPO.test(repo)) return { wrong: repo };
  const settings = {};
  for (const [short, field] of Object.entries(FIELDS)) if (q.has(short)) settings[field] = q.getAll(short).filter(Boolean);
  return { repo, ref: q.get("ref") || "", settings, at: q.getAll("at").filter(Boolean) };
}

// The address of these parts. A pile too long for an address loses its first cards.
const LONGEST = 6000;
export function write({ repo, ref, settings = {}, at = [] }) {
  let head = "?repo=" + plain(repo) + (ref ? "&ref=" + plain(ref) : "");
  for (const [short, field] of Object.entries(FIELDS)) {
    const list = settings[field];
    if (list) head += list.length ? list.map((x) => "&" + short + "=" + plain(x)).join("") : "&" + short + "=";
  }
  const cards = at.map((x) => "&at=" + plain(x));
  while (cards.length > 1 && head.length + cards.join("").length > LONGEST) cards.shift();
  return head + cards.join("");
}

// The fields of the settings that are not the ones of the project.
export function differing(settings, own) {
  const out = {};
  for (const field of Object.values(FIELDS)) {
    const mine = settings[field] || [], theirs = own[field] || [];
    if (mine.length !== theirs.length || mine.some((x, i) => x !== theirs[i])) out[field] = mine;
  }
  return out;
}

// What someone types to name a repository: owner/name, or the address of one of its pages, whose branch,
// commit and folder are kept. Null when it is neither.
export function repository(text) {
  const t = text.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//, "").replace(/^git@github\.com:/, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
  const [owner, name, page, ref, ...folder] = t.split("/").map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  const repo = owner + "/" + (name || "").replace(/\.git$/, "");
  if (!REPO.test(repo)) return null;
  const settings = page === "tree" && folder.length ? { sources: [folder.join("/") + "/"] } : {};
  return { repo, ref: /^(tree|commit|blob|commits)$/.test(page || "") && ref ? ref : "", settings, at: [] };
}
