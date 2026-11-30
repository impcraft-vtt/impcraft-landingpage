import { MODULE_ID, getSetting, safe, visibility, seesAll, t } from "../util.js";

export const RUMOR = {
  unconfirmed: { get label() { return t("Rumor.unconfirmed"); }, cls: "neu" },
  confirmed: { get label() { return t("Rumor.confirmed"); }, cls: "pos" },
  false: { get label() { return t("Rumor.false"); }, cls: "neg" }
};

function kindOf(name) {
  if (/gerücht|rumou?r/i.test(name)) return "rumor";
  if (/handout/i.test(name)) return "handout";
  if (/bestiar|kreatur|monster|creature/i.test(name)) return "beast";
  return "world";
}

/** Lore categories = direct subfolders of the configured lore folder. */
export function categories() {
  const root = getSetting("loreFolder") ? game.folders.get(getSetting("loreFolder")) : null;
  if (!root) return [];
  return game.folders
    .filter((f) => f.type === "JournalEntry" && f.folder?.id === root.id)
    .sort((a, b) => a.sort - b.sort)
    .map((f) => ({ id: f.id, name: f.name, kind: kindOf(f.name), image: f.getFlag?.(MODULE_ID, "image") || "" }));
}

/** Pages of a lore journal the viewer may see, in journal order (text and image pages). */
export function pages(j) {
  return Array.from(j.pages ?? [])
    .filter((p) => (p.type === "text" || p.type === "image") && (seesAll() || visibility(p) === "known"))
    .sort((a, b) => a.sort - b.sort);
}

export function entryText(j) {
  return pages(j).filter((p) => p.type === "text").map((p) => p.text?.content ?? "").join("\n");
}

/** Picture of an entry: first visible image page, otherwise the first <img> in a visible text page. */
export function entryImage(j) {
  const list = pages(j);
  const page = list.find((p) => p.type === "image" && p.src);
  if (page) return page.src;
  for (const p of list) {
    const m = /<img[^>]+src="([^"]+)"/i.exec(p.text?.content ?? "");
    if (m) return m[1];
  }
  return "";
}

/** Visible entries of a category. Limited permission = only title ("gehört davon"). */
export function entries(cat) {
  return game.journal
    .filter((j) => j.folder?.id === cat.id && visibility(j) !== "none")
    .sort((a, b) => (b.getFlag(MODULE_ID, "revealedAt") || 0) - (a.getFlag(MODULE_ID, "revealedAt") || 0))
    .map((j) => ({
      entry: j, id: j.id, uuid: j.uuid, name: j.name, cat, known: visibility(j) === "known",
      status: safe(() => j.getFlag(MODULE_ID, "rumorStatus"), "unconfirmed") || "unconfirmed",
      source: safe(() => j.getFlag(MODULE_ID, "source"), "") || "",
      revealedAt: safe(() => j.getFlag(MODULE_ID, "revealedAt"), 0) || 0
    }));
}

export async function cycleRumor(j) {
  const order = ["unconfirmed", "confirmed", "false"];
  const cur = j.getFlag(MODULE_ID, "rumorStatus") || "unconfirmed";
  return j.setFlag(MODULE_ID, "rumorStatus", order[(order.indexOf(cur) + 1) % order.length]);
}
