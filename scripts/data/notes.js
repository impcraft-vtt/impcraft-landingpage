import { MODULE_ID, safe, worldDate as currentWorldDate, t } from "../util.js";

/**
 * Notes are stored as flags on User documents:
 *  - groupNotes:   every user can read them (shown to the whole group)
 *  - privateNotes: shown only to the author (and optionally the GM).
 * A player may always update the flags of their own User, so no GM needs to be online.
 */
const KINDS = ["groupNotes", "privateNotes"];

function list(user, kind) {
  const v = safe(() => user.getFlag(MODULE_ID, kind), []);
  return Array.isArray(v) ? v : [];
}

export function groupNotes() {
  return game.users.contents.flatMap((u) => list(u, "groupNotes").map((n) => ({ ...n, kind: "groupNotes", author: u.name, authorId: u.id, mine: u.isSelf })))
    .sort((a, b) => (b.created || 0) - (a.created || 0));
}

export function privateNotes(gmReads = false) {
  const users = game.user.isGM && gmReads ? game.users.contents : [game.user];
  return users.flatMap((u) => list(u, "privateNotes").map((n) => ({ ...n, kind: "privateNotes", author: u.name, authorId: u.id, mine: u.isSelf })))
    .sort((a, b) => (b.created || 0) - (a.created || 0));
}

/** Voices the GM can post group notes as. `as` is stored on the note: {type: "npc"|"rumor"|"notice", uuid?, label}. */
export const VOICES = { get rumor() { return t("Voice.rumor"); }, get notice() { return t("Voice.notice"); } };

export async function addNote(kind, { text, pin, as, html = false }) {
  if (!KINDS.includes(kind) || !text?.trim()) return;
  const notes = list(game.user, kind);
  const voice = game.user.isGM && kind === "groupNotes" && as?.type ? as : null;
  // In-game date at the moment of writing (the "Ingame-Datum" field in Verwaltung → Startseite).
  const worldDate = currentWorldDate() || null;
  notes.push({ id: foundry.utils.randomID(), text: text.trim(), pin: pin || null, as: voice, html: !!html, worldDate, worldTime: game.time?.worldTime ?? null, created: Date.now() });
  return game.user.setFlag(MODULE_ID, kind, notes);
}

export async function deleteNote(kind, id, authorId) {
  const user = game.users.get(authorId) ?? game.user;
  if (!user.isSelf && !game.user.isGM) return;
  return user.setFlag(MODULE_ID, kind, list(user, kind).filter((n) => n.id !== id));
}

export async function editNote(kind, id, text) {
  // Only the author edits their own notes; edited notes become formatted (html) and get an "edited" stamp.
  const notes = list(game.user, kind).map((n) => (n.id === id ? { ...n, text, html: true, edited: Date.now() } : n));
  return game.user.setFlag(MODULE_ID, kind, notes);
}

/** Archive or restore a note. Allowed for the author and the GM (the archive is shared for group notes). */
export async function setArchived(kind, id, authorId, archived) {
  const user = game.users.get(authorId) ?? game.user;
  if (!user.isSelf && !game.user.isGM) return;
  return user.setFlag(MODULE_ID, kind, list(user, kind).map((n) => (n.id === id ? { ...n, archived: !!archived } : n)));
}

/** Turn one of your own private notes into a group note. */
export async function shareNote(id) {
  const mine = list(game.user, "privateNotes");
  const note = mine.find((n) => n.id === id);
  if (!note) return;
  await game.user.setFlag(MODULE_ID, "groupNotes", [...list(game.user, "groupNotes"), { ...note, archived: false, shared: Date.now() }]);
  return game.user.setFlag(MODULE_ID, "privateNotes", mine.filter((n) => n.id !== id));
}
