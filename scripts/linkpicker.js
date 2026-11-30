import { escapeHTML } from "./util.js";
import * as chron from "./data/chronicle.js";

/**
 * Small window to pick several people and places (only ones the players already know) for a chronicle session.
 * Resolves to the new list of uuids, or null when cancelled.
 */
export async function pickLinks(current = []) {
  const items = chron.linkable();
  if (!items.length) { ui.notifications.warn("Noch keine Personen oder Orte, die die Spieler kennen."); return null; }
  const chosen = new Set(current);
  const rows = items.map((x) => `<label class="lp-lp-row" data-group="${x.group}" data-name="${escapeHTML(x.name.toLowerCase())}">
      <input type="checkbox" name="link" value="${escapeHTML(x.uuid)}" ${chosen.has(x.uuid) ? "checked" : ""}>
      <span class="lp-lp-img">${x.img ? `<img src="${escapeHTML(x.img)}" alt="">` : escapeHTML(x.name.charAt(0))}</span>
      <span class="lp-lp-name">${escapeHTML(x.name)}</span><span class="lp-lp-type">${x.typeLabel}</span></label>`).join("");
  const filters = [["all", "Alle"], ["npc", "Personen"], ["location", "Orte"], ["region", "Regionen"]]
    .map(([k, l], i) => `<button type="button" class="lp-lp-filter ${i ? "" : "on"}" data-f="${k}">${l}</button>`).join("");

  Hooks.once("renderDialogV2", (dlg, el) => {
    const root = (el instanceof HTMLElement ? el : el?.[0])?.querySelector?.(".lp-lp");
    if (!root) return;
    const search = root.querySelector(".lp-lp-search");
    let group = "all";
    const apply = () => {
      const q = search.value.trim().toLowerCase();
      for (const row of root.querySelectorAll(".lp-lp-row"))
        row.hidden = !((group === "all" || row.dataset.group === group) && (!q || row.dataset.name.includes(q)));
    };
    search.addEventListener("input", apply);
    root.querySelectorAll(".lp-lp-filter").forEach((b) => b.addEventListener("click", () => {
      group = b.dataset.f; root.querySelectorAll(".lp-lp-filter").forEach((x) => x.classList.toggle("on", x === b)); apply();
    }));
    setTimeout(() => search.focus(), 50);
  });

  const result = await foundry.applications.api.DialogV2.wait({
    window: { title: "Personen & Orte hinzufügen", resizable: true },
    position: { width: 520, height: 600 },
    classes: ["lp-linkpicker-app"],
    content: `<div class="lp-lp"><input type="text" class="lp-lp-search" placeholder="Suchen …"><div class="lp-lp-filters">${filters}</div><div class="lp-lp-list">${rows}</div></div>`,
    buttons: [
      { action: "cancel", label: "Abbrechen", callback: () => null },
      { action: "ok", label: "Übernehmen", default: true, icon: "fa-solid fa-check",
        callback: (ev, button) => [...button.form.querySelectorAll("input[name=link]:checked")].map((i) => i.value) }
    ],
    rejectClose: false
  }).catch(() => null);
  return Array.isArray(result) ? result : null;
}
