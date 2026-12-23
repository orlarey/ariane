// A repository of GitHub, read without an account: its commit and the list of its files from the API (two
// requests), its files one by one from raw.githubusercontent.com. With a token, which a private repository
// needs, the files come from the API too.

const API = "https://api.github.com/repos/", RAW = "https://raw.githubusercontent.com/";

const hour = (seconds) => new Date(seconds * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const later = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function ask(url, token, accept) {
  const headers = token ? { Authorization: "Bearer " + token, Accept: accept || "application/vnd.github+json" } : {};
  let r;
  try { r = await fetch(url, { headers }); } catch (e) { throw new Error("GitHub ne répond pas. La connexion est-elle établie ?"); }
  if (r.ok) return r;
  if (r.status === 401) throw new Error("GitHub refuse le jeton : il est faux, ou n'est plus valable.");
  if ((r.status === 403 || r.status === 429) && r.headers.get("x-ratelimit-remaining") === "0") {
    throw new Error("GitHub limite le nombre de demandes par heure" + (token ? "" : " (60 sans jeton)") + ". Elles reprennent à " + hour(Number(r.headers.get("x-ratelimit-reset"))) + ".");
  }
  throw Object.assign(new Error("GitHub a répondu " + r.status + "."), { status: r.status });
}

// The commit that a branch, a tag or a commit names (nothing: the default branch): { sha, date }.
export async function commit(repo, ref, token) {
  try {
    const c = await (await ask(API + repo + "/commits/" + encodeURIComponent(ref || "HEAD"), token)).json();
    return { sha: c.sha, date: c.commit.committer.date };
  } catch (e) {
    if (e.status !== 404 && e.status !== 422) throw e;
    throw new Error(ref ? `Le dépôt ${repo} n'a pas de version « ${ref} », ou il est privé.` : `Le dépôt ${repo} n'existe pas, ou il est privé.`);
  }
}

// The files of a commit: Map of path to the hash that git gives.
export async function tree(repo, sha, token) {
  const t = await (await ask(API + repo + "/git/trees/" + sha + "?recursive=1", token)).json();
  if (t.truncated) throw new Error("Ce dépôt a trop de fichiers pour que GitHub en donne la liste. On peut l'ouvrir depuis le disque.");
  return new Map(t.tree.filter((x) => x.type === "blob").map((x) => [x.path, x.sha]));
}

// The bytes of a file. Refused for a while, or cut, it is asked for again.
export async function file(repo, sha, path, blob, token) {
  for (let turn = 0; ; turn++) {
    let r = null;
    try {
      r = token ? await fetch(API + repo + "/git/blobs/" + blob, { headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github.raw+json" } })
        : await fetch(RAW + repo + "/" + sha + "/" + path.split("/").map(encodeURIComponent).join("/"));
      if (r.ok) return new Uint8Array(await r.arrayBuffer());
    } catch (e) { /* cut: again */ }
    if (r && r.status === 404) return null;
    if (turn === 4) throw new Error("GitHub ne donne pas le fichier " + path + (r ? " (réponse " + r.status + ")." : "."));
    await later(r && Number(r.headers.get("retry-after")) > 0 ? Math.min(60, Number(r.headers.get("retry-after"))) * 1000 : 500 * 2 ** turn);
  }
}
