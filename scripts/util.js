export const MODULE_ID = "impcraft-landingpage";
export const PATH = `modules/${MODULE_ID}`;
export const CODEX = "campaign-codex";

export const OWN = () => CONST.DOCUMENT_OWNERSHIP_LEVELS;

/** Localise a module text: t("Saved") → game.i18n "LP.Saved"; with data it is formatted ({name} placeholders). */
export function t(key, data) {
  const k = `LP.${key}`;
  return data ? game.i18n.format(k, data) : game.i18n.localize(k);
}
/** Date of a real-world timestamp in the user's Foundry language. */
export function realDate(ms) { return new Date(ms).toLocaleDateString(game.i18n.lang || "de"); }

/** Read a module setting without throwing if it is not registered yet. */
export function getSetting(key) {
  try { return game.settings.get(MODULE_ID, key); } catch { return undefined; }
}
export function setSetting(key, value) {
  return game.settings.set(MODULE_ID, key, value);
}

/** Permission level of the current user on a document: "none" | "heard" | "known". GM always "known". */
/* GM preview: render the hub as a chosen player would see it (client-only, not saved). */
let previewId = null;
export function setPreview(id) { previewId = id || null; }
export function previewUser() { return previewId && game.user.isGM ? game.users.get(previewId) ?? null : null; }
/** True if the current view shows GM-only content (GM without player preview). */
export function seesAll() { return game.user.isGM && !previewUser(); }

export function visibility(doc) {
  if (!doc) return "none";
  const user = previewUser() ?? game.user;
  if (user.isGM) return "known";
  try {
    if (doc.testUserPermission(user, OWN().OBSERVER)) return "known";
    if (doc.testUserPermission(user, OWN().LIMITED)) return "heard";
  } catch { /* ignore */ }
  return "none";
}

export function safe(fn, fallback = undefined) {
  try { const v = fn(); return v === undefined || v === null ? fallback : v; } catch { return fallback; }
}

export function fromUuidSafe(uuid) {
  if (!uuid) return null;
  try { return fromUuidSync(uuid, { strict: false }) ?? null; } catch { return null; }
}

/** Strip HTML to plain text. */
export function plain(html) {
  if (!html) return "";
  const div = document.createElement("div");
  // Line breaks between blocks (headings, paragraphs, list items), so words don't run together.
  div.innerHTML = String(html).replace(/<\/(p|h[1-6]|li|div|blockquote|tr)>|<br\s*\/?>/gi, "$& ");
  return (div.textContent || "").replace(/\s+/g, " ").trim();
}

/** Split HTML into plain-text paragraphs. */
export function paragraphs(html) {
  if (!html) return [];
  const div = document.createElement("div");
  div.innerHTML = String(html);
  const blocks = Array.from(div.querySelectorAll("p, li, h1, h2, h3, h4, blockquote"));
  const list = blocks.length ? blocks.map((b) => b.textContent) : [div.textContent];
  return list.map((t) => (t || "").replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** All document UUIDs referenced in a text (@UUID[...] or content-link anchors). */
export function referencedUuids(html) {
  const out = new Set();
  if (!html) return out;
  for (const m of String(html).matchAll(/@UUID\[([^\]]+)\]/g)) out.add(m[1]);
  for (const m of String(html).matchAll(/data-uuid="([^"]+)"/g)) out.add(m[1]);
  return out;
}

export async function enrich(html) {
  if (!html) return "";
  const TE = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
  return TE.enrichHTML(html, { secrets: game.user.isGM, documents: true, links: true });
}

export const G = (code) => String.fromCharCode(code);
/** RPG Awesome glyphs used across the module. */
export const ICON = {
  overview: G(0xE95E), group: G(0xE9FE), chronicle: G(0xE93A), quests: G(0xE981),
  people: G(0xEA6F), places: G(0xEA31), factions: G(0xEA96), notes: G(0xEA75),
  lore: G(0xE982), admin: G(0xE97F), beast: G(0xE9FE), handout: G(0xE981), rumor: G(0xE982), world: G(0xE93A)
};

export const ATTITUDE = {
  "-2": { key: "hostile", get label() { return t("Att.hostile"); } },
  "-1": { key: "unfriendly", get label() { return t("Att.unfriendly"); } },
  "0": { key: "indifferent", get label() { return t("Att.indifferent"); } },
  "1": { key: "friendly", get label() { return t("Att.friendly"); } },
  "2": { key: "helpful", get label() { return t("Att.helpful"); } }
};
export function attitude(value) {
  const v = Math.max(-2, Math.min(2, Math.round(Number(value) || 0)));
  const a = ATTITUDE[String(v)];
  return { ...a, value: v, img: `${PATH}/assets/ui/att-${a.key}.svg` };
}

export function renownTier(avg) {
  const tiers = getSetting("renownTiers") || { allied: 3, friendly: 1, wary: -1, hostile: -3 };
  if (avg >= tiers.allied) return { label: t("Tier.allied"), cls: "pos" };
  if (avg >= tiers.friendly) return { label: t("Tier.friendly"), cls: "pos" };
  if (avg <= tiers.hostile) return { label: t("Tier.hostile"), cls: "neg" };
  if (avg <= tiers.wary) return { label: t("Tier.wary"), cls: "neg" };
  return { label: t("Tier.neutral"), cls: "neu" };
}

export function signed(v) {
  const n = Math.round(Number(v) * 10) / 10;
  const s = Math.abs(n).toLocaleString(game.i18n.lang || "de", { maximumFractionDigits: 1 });
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s;
}

/**
 * In-game date as text, e.g. "1. Hammer 1492".
 * Source: the manual "Ingame-Datum" field if filled, otherwise Foundry's world calendar
 * (core CalendarData; dnd5e 5.2+ ships Harptos & co. and enables it in the system settings).
 */
export function calendarDate(time) {
  const cal = game.time?.calendar;
  if (!cal?.timeToComponents) return "";
  try {
    const c = cal.timeToComponents(time ?? game.time.worldTime);
    const month = cal.months?.values?.[c.month];
    const year = c.year + (cal.years?.yearZero ?? 0);
    if (!month) return String(year);
    const name = game.i18n.localize(month.name);
    if (month.intercalary && (month.days ?? 1) <= 1) return `${name} ${year}`;
    return t("CalDate", { d: c.dayOfMonth + 1 + (month.dayOffset ?? 0), month: name, year });
  } catch (err) {
    console.warn("impcraft-landingpage | Kalenderdatum nicht lesbar", err);
    return "";
  }
}
export function worldDate() {
  return String(getSetting("ingameDate") || "").trim() || calendarDate();
}

/** Remove scripts, embeds, event handlers and javascript: links from user-written HTML (notes live in user flags, unsanitised by Foundry). */
export function sanitizeHTML(html) {
  const doc = new DOMParser().parseFromString(`<div>${html ?? ""}</div>`, "text/html");
  doc.querySelectorAll("script,style,iframe,object,embed,link,meta,form,input,button,textarea,select").forEach((el) => el.remove());
  for (const el of doc.querySelectorAll("*")) {
    for (const a of [...el.attributes]) {
      if (/^on/i.test(a.name) || (/^(href|src|xlink:href)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name);
    }
  }
  return doc.body.firstElementChild?.innerHTML ?? "";
}
export function escapeHTML(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
