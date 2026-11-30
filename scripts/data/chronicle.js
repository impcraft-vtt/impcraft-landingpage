import { MODULE_ID, getSetting, setSetting, safe, OWN, visibility, worldDate, t } from "../util.js";
import * as codex from "./codex.js";

export function chapters() {
  const list = getSetting("chapters");
  return Array.isArray(list) ? list : [];
}
export function currentChapter() {
  const id = getSetting("currentChapter");
  return chapters().find((c) => c.id === id) ?? chapters().at(-1) ?? null;
}

function folder() {
  const id = getSetting("chronicleFolder");
  return id ? game.folders.get(id) : null;
}

export function sessionText(entry) {
  return Array.from(entry.pages ?? [])
    .filter((p) => p.type === "text")
    .sort((a, b) => a.sort - b.sort)
    .map((p) => p.text?.content ?? "").join("\n");
}

/** All session journals in the chronicle folder (also archived), oldest first. Numbers follow this order, without gaps. */
function sessionJournals() {
  const f = folder();
  if (!f) return [];
  const created = (j) => j._stats?.createdTime || 0;
  const stored = (j) => Number(safe(() => j.getFlag(MODULE_ID, "session").no, 0)) || 0;
  return game.journal
    .filter((j) => j.folder?.id === f.id && safe(() => j.getFlag(MODULE_ID, "session")))
    .sort((a, b) => created(a) - created(b) || stored(a) - stored(b));
}

/** All session entries the current user may see, newest first. */
export function sessions() {
  const chs = chapters();
  return sessionJournals()
    .map((j, i) => {
      const meta = j.getFlag(MODULE_ID, "session") || {};
      const released = (j.ownership?.default ?? 0) >= OWN().OBSERVER;
      const chronicler = meta.chronicler ? game.users.get(meta.chronicler) : null;
      return {
        entry: j, id: j.id, uuid: j.uuid, no: i + 1, title: meta.title || j.name,
        date: meta.date || "", chapter: chs.find((c) => c.id === meta.chapter) ?? null,
        chronicler: chronicler?.name ?? "SL", chroniclerUser: chronicler, released, archived: !!meta.archived, links: Array.isArray(meta.links) ? meta.links : [],
        canSee: game.user.isGM || j.isOwner || (released && visibility(j) === "known"),
        image: meta.image || safe(() => Array.from(j.pages).find((p) => p.type === "image")?.src, "") || ""
      };
    })
    .filter((s) => s.canSee)
    .sort((a, b) => b.no - a.no);
}

export function nextSessionNumber() {
  return sessionJournals().length + 1;
}

/** GM: after a deletion, bring journal names and stored numbers back in line with the running order. */
export async function renumberSessions() {
  if (!game.user.isGM) return;
  const updates = [];
  sessionJournals().forEach((j, i) => {
    const meta = j.getFlag(MODULE_ID, "session") || {};
    const name = t("SessionName", { no: i + 1, title: meta.title || t("Untitled") });
    if (j.name !== name || Number(meta.no) !== i + 1) updates.push({ _id: j.id, name, [`flags.${MODULE_ID}.session.no`]: i + 1 });
  });
  if (updates.length) await JournalEntry.updateDocuments(updates);
}

/** "Aus dem Tagebuch von Mara Dorn, Waldläuferin" – from the chronicler's character, or the GM's line from Verwaltung. */
export function byline(session) {
  const user = session.chroniclerUser;
  if (!user || user.isGM) return String(getSetting("bylineGm") || t("BylineGmDefault")).trim();
  const actor = user.character;
  const classes = actor ? Object.values(actor.classes ?? {}).map((c) => c.name).filter(Boolean).join(" / ")
    || (actor.itemTypes?.class ?? []).map((c) => c.name).join(" / ") : "";
  const tpl = String(getSetting("bylinePlayer") || t("BylinePlayerDefault"));
  return tpl.replace("{name}", actor?.name || user.name).replace(/\{(klasse|class)\}/, classes).replace(/,\s*$/, "").replace(/,\s*([.!?]|$)/, "$1").trim();
}

/** GM: create a new session entry and mark the start of a new session for "Neu seit der letzten Sitzung". */
export async function createSession({ title, chronicler, chapter, date, image, links, content }) {
  const f = folder();
  if (!f) throw new Error(t("NoChronicleFolder"));
  const no = nextSessionNumber();
  const ownership = { default: OWN().NONE };
  if (chronicler) ownership[chronicler] = OWN().OWNER;
  const entry = await JournalEntry.create({
    name: t("SessionName", { no, title: title || t("Untitled") }), folder: f.id, ownership,
    flags: { [MODULE_ID]: { session: { no, title: title || t("Untitled"), chronicler: chronicler || null, chapter: chapter || currentChapter()?.id || null, date: date || worldDate() || "", image: image || "", links: links || [] } } },
    pages: [{ name: t("RecapPage"), type: "text", text: { content: content || "" } }]
  });
  await setSetting("lastSessionStart", Date.now());
  return entry;
}

export async function releaseSession(entry) {
  return entry.update({ "ownership.default": OWN().OBSERVER });
}

/** Group notes pinned to a session (from all users). */
export function sessionNotes(uuid, allNotes) {
  return allNotes.filter((n) => n.pin?.uuid === uuid);
}

/** Update title, date, chapter, picture and (GM only) chronicler of a session. */
export async function updateSessionMeta(entry, { title, date, chapter, image, chronicler, links }) {
  const meta = { ...(entry.getFlag(MODULE_ID, "session") || {}) };
  const update = {};
  if (title !== undefined) { meta.title = title || t("Untitled"); update.name = t("SessionName", { no: meta.no, title: meta.title }); }
  if (date !== undefined) meta.date = date;
  if (chapter !== undefined) meta.chapter = chapter || null;
  if (image !== undefined) meta.image = image;
  if (links !== undefined) meta.links = links;
  if (game.user.isGM && chronicler !== undefined && (chronicler || null) !== (meta.chronicler || null)) {
    // Writing rights follow the chronicler.
    if (meta.chronicler) update[`ownership.-=${meta.chronicler}`] = null;
    if (chronicler) update[`ownership.${chronicler}`] = OWN().OWNER;
    meta.chronicler = chronicler || null;
  }
  update[`flags.${MODULE_ID}.session`] = meta;
  return entry.update(update);
}

/** GM: move a session to the archive (hidden for everyone, number kept) or back. */
export async function setSessionArchived(entry, archived) {
  if (!game.user.isGM || !entry) return;
  return entry.setFlag(MODULE_ID, "session", { ...(entry.getFlag(MODULE_ID, "session") || {}), archived: !!archived });
}

/** People and places that players already know (Beobachter for at least one player): the only ones that can be linked to a session. */
export function linkable() {
  const players = game.users.filter((u) => !u.isGM);
  const LABEL = { npc: t("Type.npc"), location: t("Type.location"), region: t("Type.region") };
  return game.journal
    .map((j) => ({ j, type: codex.codexType(j) }))
    .filter(({ j, type }) => LABEL[type] && players.some((u) => safe(() => j.testUserPermission(u, OWN().OBSERVER), false)))
    .map(({ j, type }) => ({ uuid: j.uuid, name: j.name, type, group: type === "npc" ? "npc" : type, typeLabel: LABEL[type], img: codex.image(j) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
