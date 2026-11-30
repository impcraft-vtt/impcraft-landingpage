import { CODEX, safe, fromUuidSafe, visibility, seesAll } from "../util.js";

/**
 * Thin, defensive adapter around Campaign Codex data.
 * Codex keeps everything as flags on JournalEntries; there is no public read API.
 * Field names verified against Campaign Codex 7.0.15b.
 */
const SHEET_TYPES = {
  "campaign-codex.LocationSheet": "location",
  "campaign-codex.ShopSheet": "shop",
  "campaign-codex.NPCSheet": "npc",
  "campaign-codex.RegionSheet": "region",
  "campaign-codex.GroupSheet": "group",
  "campaign-codex.TagSheet": "tag",
  "campaign-codex.QuestSheet": "quest"
};

export function codexActive() {
  return !!game.modules.get(CODEX)?.active;
}

export function codexType(j) {
  if (!j) return null;
  const explicit = String(safe(() => j.getFlag(CODEX, "type"), "") || "").trim();
  if (explicit) return explicit;
  return SHEET_TYPES[safe(() => j.flags?.core?.sheetClass, "")] || null;
}

/** All Codex journals of a type (faction = Codex "tag"). */
export function entries(type) {
  const t = type === "faction" ? "tag" : type;
  return game.journal.filter((j) => codexType(j) === t);
}

export function data(j) {
  return safe(() => j.getFlag(CODEX, "data"), {}) || {};
}

export function linkedActor(j) {
  return fromUuidSafe(data(j).linkedActor);
}

export function image(j) {
  const custom = String(safe(() => j.getFlag(CODEX, "image"), "") || "").trim();
  if (custom) return custom;
  const actor = linkedActor(j);
  if (actor?.img && !actor.img.includes("mystery-man")) return actor.img;
  return "";
}

/** Player-visible description HTML (the Codex "info" page, or legacy flag). */
export function description(j) {
  if (!j) return "";
  const page = Array.from(j.pages ?? []).find((p) => safe(() => p.getFlag(CODEX, "contentKey")) === "info");
  if (page) {
    if (!game.user.isGM && visibility(page) !== "known" && visibility(j) !== "known") return "";
    return page.text?.content ?? "";
  }
  if (visibility(j) !== "known") return "";
  return data(j).description ?? "";
}

export function uuids(list) {
  return Array.isArray(list) ? list.filter((u) => typeof u === "string" && u) : [];
}

/**
 * Link labels (Codex ≥ 7.0.22: "Label" on faction members, stored as card notes).
 * flags.campaign-codex.data.linkCardNotes.<field> = [{uuid, note}] (legacy: {uuid: note}).
 * Returns Map(uuid → label) across all fields.
 */
export function linkLabels(j) {
  const out = new Map();
  const all = data(j).linkCardNotes;
  if (!all || typeof all !== "object") return out;
  for (const raw of Object.values(all)) {
    const list = Array.isArray(raw) ? raw : (raw && typeof raw === "object" ? Object.entries(raw).map(([uuid, note]) => ({ uuid, note })) : []);
    for (const e of list) if (e?.uuid && typeof e.note === "string" && e.note.trim()) out.set(e.uuid, e.note.trim());
  }
  return out;
}

/** Resolve a list of uuids to visible Codex journals. */
export function visibleDocs(list, minimum = "known") {
  return uuids(list).map(fromUuidSafe).filter((d) => {
    if (!d) return false;
    const v = visibility(d);
    return minimum === "heard" ? v !== "none" : v === "known";
  });
}

/**
 * Relationship entries of an NPC journal from the Codex
 * "Relationship Tracker Extended" / "Scale" widgets.
 * Players only get widgets marked visible for players and entries not hidden.
 */
export function relationships(j) {
  const widgets = data(j).widgets || {};
  const out = [];
  // Extended first: it wins if a character appears in both trackers.
  for (const type of ["relationshiptrackerextended", "relationshiptrackerscale"]) {
    for (const w of Object.values(widgets[type] || {})) {
      if (!w || typeof w !== "object") continue;
      if (!seesAll() && w.showPlayers === false) continue;
      const mode = type === "relationshiptrackerscale" ? "scale" : (w.mode || "numeric");
      for (const r of w.relationships || []) {
        if (!r?.uuid) continue;
        if (!seesAll() && r.visible === false) continue;
        const raw = Number(r.value) || 0;
        out.push({ uuid: r.uuid, raw, mode, value: toAttitude(raw, mode) });
      }
    }
  }
  return out;
}

/**
 * Map a tracker value to the 5 attitude steps (-2 feindselig … +2 hilfsbereit).
 *  attitude: already -2..2 · scale: -10..10 · numeric (hearts): open-ended.
 */
export function toAttitude(v, mode) {
  if (mode === "attitude") return Math.max(-2, Math.min(2, Math.trunc(v)));
  const [strong, mild] = mode === "scale" ? [6, 2] : [5, 1];
  if (v >= strong) return 2;
  if (v >= mild) return 1;
  if (v <= -strong) return -2;
  if (v <= -mild) return -1;
  return 0;
}

/** Attitude value of an NPC towards a character actor, or null. */
export function attitudeTowards(j, actor) {
  if (!actor) return null;
  for (const r of relationships(j)) {
    if (r.uuid === actor.uuid) return r.value;
    const doc = fromUuidSafe(r.uuid);
    if (doc?.documentName === "JournalEntry" && data(doc).linkedActor === actor.uuid) return r.value;
  }
  return null;
}

/** The single quest record of a Codex quest journal. */
export function quest(j) {
  const q = (data(j).quests || [])[0] || {};
  return {
    pinned: !!q.pinned, urgency: q.urgency || "medium",
    completed: !!q.completed, failed: !!q.failed, inactive: !!q.inactive,
    hideRewards: !!q.hideRewards,
    giver: q.questGiverUuid || "", related: uuids(q.relatedUuids),
    dependencies: uuids((q.dependencies || []).map((d) => (typeof d === "string" ? d : d?.uuid))),
    unlocks: uuids((q.unlocks || []).map((d) => (typeof d === "string" ? d : d?.uuid))),
    objectives: Array.isArray(q.objectives) ? q.objectives : [],
    xp: Number(q.rewardXP) || 0, gold: Number(q.rewardCurrency) || 0, rep: Number(q.rewardReputation) || 0,
    updatedAt: Number(q.updatedAt) || 0
  };
}

export function questStatus(q) {
  if (q.failed) return "failed";
  if (q.completed) return "done";
  if (q.inactive) return "available";
  return "active";
}

/** dnd5e faction actor behind a Codex faction (tag) journal. */
export function factionActor(j) {
  const linked = linkedActor(j);
  if (linked?.type === "faction") return linked;
  const renown = data(j).widgets?.factionrenown || {};
  for (const w of Object.values(renown)) {
    const a = fromUuidSafe(w?.factionUuid);
    if (a?.type === "faction") return a;
  }
  return null;
}
