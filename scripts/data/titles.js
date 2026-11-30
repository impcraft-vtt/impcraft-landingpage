import { MODULE_ID, safe } from "../util.js";

/** Titles live as a flag on the character actor, so they travel with exports. */
export function titles(actor) {
  const v = safe(() => actor.getFlag(MODULE_ID, "titles"), []);
  return Array.isArray(v) ? v : [];
}

export function activeTitle(actor) {
  return titles(actor).find((t) => t.active) ?? null;
}

export async function awardTitle(actor, { name, kind, source, why, session, announce }) {
  if (!game.user.isGM || !actor || !name?.trim()) return;
  const list = titles(actor);
  const first = list.length === 0;
  list.push({ id: foundry.utils.randomID(), name: name.trim(), kind: kind === "official" ? "official" : "nickname", source: source || "", why: why || "", session: session || "", announce: !!announce, awardedAt: Date.now(), active: first });
  return actor.setFlag(MODULE_ID, "titles", list);
}

export async function revokeTitle(actor, id) {
  if (!game.user.isGM) return;
  let list = titles(actor).filter((t) => t.id !== id);
  if (list.length && !list.some((t) => t.active)) list = list.map((t, i) => ({ ...t, active: i === 0 }));
  return actor.setFlag(MODULE_ID, "titles", list);
}

/** Owner (player) or GM chooses which title is shown under the name. */
export async function setActiveTitle(actor, id) {
  if (!actor?.isOwner) return;
  return actor.setFlag(MODULE_ID, "titles", titles(actor).map((t) => ({ ...t, active: t.id === id })));
}
