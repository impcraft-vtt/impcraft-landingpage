import { MODULE_ID, getSetting, safe, visibility, OWN, ICON, t } from "../util.js";
import { codexType, image } from "./codex.js";
import { categories, entries as loreEntries } from "./lore.js";
import { characters } from "./party.js";
import { titles } from "./titles.js";

/** True if at least one player can see the document (Limited or better). */
function visibleToPlayers(doc) {
  return game.users.some((u) => !u.isGM && safe(() => doc.testUserPermission(u, OWN().LIMITED), false));
}

/** Called by the active GM when a journal is created or its ownership changes: remember when it was revealed. */
export async function stampRevealed(doc) {
  if (!game.users.activeGM?.isSelf) return;
  if (safe(() => doc.getFlag(MODULE_ID, "revealedAt"))) return;
  if (!visibleToPlayers(doc)) return;
  await doc.setFlag(MODULE_ID, "revealedAt", Date.now());
}

const TYPE = {
  npc: { get label() { return t("Type.npc"); }, page: "people", icon: ICON.people },
  location: { get label() { return t("Type.location"); }, page: "places", icon: ICON.places },
  region: { get label() { return t("Type.region"); }, page: "places", icon: ICON.places },
  tag: { get label() { return t("Type.tag"); }, page: "factions", icon: ICON.factions },
  quest: { get label() { return t("Type.quest"); }, page: "quests", icon: ICON.quests }
};
const LORE = { get rumor() { return t("LoreKind.rumor"); }, get handout() { return t("LoreKind.handout"); }, get beast() { return t("LoreKind.beast"); }, get world() { return t("LoreKind.world"); } };

/**
 * When a journal became visible to players: the stamp set by the GM client, or – for entries
 * revealed before the module was installed or while no GM was online – its creation time.
 */
function revealedAt(j) {
  const at = safe(() => j.getFlag(MODULE_ID, "revealedAt"), 0) || 0;
  if (at) return at;
  return visibleToPlayers(j) ? (j._stats?.createdTime || 0) : 0;
}

/** Everything revealed since the start of the last session (or since `since`), newest first. */
export function news(limit = 6, since = Number(getSetting("lastSessionStart")) || 0) {
  const items = [];
  for (const j of game.journal) {
    const at = revealedAt(j);
    if (at <= since || visibility(j) === "none") continue;
    const t = TYPE[codexType(j)];
    if (t) items.push({ at, name: j.name, label: t.label, page: t.page, id: j.id, img: image(j), icon: t.icon });
  }
  for (const cat of categories()) {
    for (const e of loreEntries(cat)) {
      const at = revealedAt(e.entry);
      if (at > since) items.push({ at, name: e.name, label: LORE[cat.kind], page: "lore", id: e.id, img: "", icon: ICON[cat.kind] });
    }
  }
  for (const a of characters()) {
    for (const ti of titles(a)) {
      if (ti.announce && ti.awardedAt > since) items.push({ at: ti.awardedAt, name: `${a.name.split(" ")[0]}: „${ti.name}“`, label: t("Type.title"), page: "group", id: a.id, img: "", icon: ICON.admin });
    }
  }
  return items.sort((a, b) => b.at - a.at).slice(0, limit);
}

/** Count of new items per page, for the "neu" badges in the menu. */
export function newCounts() {
  const counts = {};
  for (const n of news(999)) counts[n.page] = (counts[n.page] || 0) + 1;
  return counts;
}
