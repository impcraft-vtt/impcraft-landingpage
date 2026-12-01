import { MODULE_ID, getSetting, safe, fromUuidSafe, t } from "../util.js";

/** Coin abbreviation as dnd5e shows it in the user's language (pp/gp/… or PM/GM/…). */
function currencyAbbr(k) {
  const a = CONFIG.DND5E?.currencies?.[k]?.abbreviation;
  return a ? game.i18n.localize(a) : t(`Coin.${k}`);
}

/** The configured dnd5e group actor (if any). */
export function groupActor() {
  const uuid = getSetting("groupActor");
  const a = uuid ? fromUuidSafe(uuid) : null;
  if (a) return a;
  return game.actors.find((x) => x.type === "group") ?? null;
}

/** Active player characters: group members, else characters assigned to players. */
export function characters() {
  const g = groupActor();
  const fromGroup = safe(() => Array.from(g.system.members ?? []).map((m) => m?.actor ?? m).filter((a) => a?.documentName === "Actor" && a.type === "character"), []);
  if (fromGroup.length) return fromGroup;
  const assigned = game.users.filter((u) => !u.isGM && u.character).map((u) => u.character);
  if (assigned.length) return [...new Set(assigned)];
  return game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner);
}

export function playerOf(actor) {
  const u = game.users.find((x) => !x.isGM && x.character?.id === actor.id)
    ?? game.users.find((x) => !x.isGM && actor.testUserPermission(x, "OWNER"));
  return u ?? null;
}

export function myCharacter() {
  if (game.user.character) return game.user.character;
  return characters().find((a) => a.isOwner) ?? characters()[0] ?? null;
}

function traitLabel(key, trait) {
  const T = game.dnd5e?.documents?.Trait ?? globalThis.dnd5e?.documents?.Trait;
  const label = safe(() => T.keyLabel(key, { trait }));
  return label || key;
}

function signedNumber(n) {
  const v = Number(n) || 0;
  return v >= 0 ? `+${v}` : `${v}`;
}

/** All values the module shows for a character, read defensively from dnd5e 5.x/6.x. */
export function sheet(actor) {
  const s = actor.system ?? {};
  const at = s.attributes ?? {};
  const hp = at.hp ?? {};
  const classes = actor.items.filter((i) => i.type === "class").map((c) => `${c.name} ${c.system?.levels ?? ""}`.trim());
  const species = actor.items.find((i) => i.type === "race" || i.type === "species")?.name ?? "";
  const background = actor.items.find((i) => i.type === "background")?.name ?? "";
  const mv = at.movement ?? {};
  const units = mv.units === "m" ? "m" : mv.units || "ft";
  const statuses = Array.from(actor.statuses ?? []);
  const effectName = (id) => {
    const e = CONFIG.statusEffects?.find((x) => x.id === id);
    return e ? game.i18n.localize(e.name ?? e.label ?? id) : id;
  };
  const langs = Array.from(safe(() => s.traits.languages.value, []) ?? []).map((k) => traitLabel(k, "languages"));
  const customLang = safe(() => s.traits.languages.custom, "");
  if (customLang) langs.push(...String(customLang).split(/[;,]/).map((x) => x.trim()).filter(Boolean));
  const tools = Object.keys(s.tools ?? {}).map((k) => traitLabel(k, "tool"));
  const hd = at.hd ?? {};
  return {
    hp: Number(hp.value) || 0, max: Number(hp.max) || 1, temp: Number(hp.temp) || 0,
    ac: safe(() => at.ac.value, "–"),
    init: signedNumber(safe(() => at.init.total ?? at.init.mod, 0)),
    speed: mv.walk ? `${mv.walk} ${units}` : "–",
    pp: safe(() => s.skills.prc.passive, "–"), pi: safe(() => s.skills.ins.passive, "–"), pu: safe(() => s.skills.inv.passive, "–"),
    hd: hd.max ? `${hd.value ?? "?"} / ${hd.max}` : "–",
    inspiration: !!at.inspiration, exhaustion: Number(at.exhaustion) || 0,
    statuses: statuses.filter((id) => id !== "exhaustion").map((id) => ({ id, label: effectName(id), concentration: id === "concentrating" })),
    death: { s: Number(safe(() => at.death.success, 0)) || 0, f: Number(safe(() => at.death.failure, 0)) || 0 },
    classes: classes.join(" / "), species, background, level: safe(() => s.details.level, ""),
    languages: langs.join(", ") || "–", tools: tools.join(", ") || "–"
  };
}

export function portrait(actor) {
  return safe(() => actor.getFlag(MODULE_ID, "portrait"), "") || "";
}

export function coins() {
  const c = safe(() => groupActor().system.currency, null);
  if (!c) return null;
  return ["pp", "gp", "sp", "cp"].map((k) => ({ k: currencyAbbr(k), v: Number(c[k]) || 0 }));
}

/** Renown scores of a dnd5e faction actor: Map(actorUuid -> score). */
export function renownScores(faction) {
  if (!faction) return new Map();
  return safe(() => game.dnd5e.registry.renown.forFaction(faction), new Map()) ?? new Map();
}

export async function factionMembers(faction) {
  if (!faction) return [];
  try {
    const m = await faction.system.getMembers();
    return (m || []).map((x) => x?.actor ?? x).filter(Boolean);
  } catch { return []; }
}
