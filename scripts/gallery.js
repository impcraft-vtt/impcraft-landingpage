import { getSetting, setSetting, escapeHTML } from "./util.js";

const FP = () => foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
const IMG = /\.(jpe?g|png|webp|gif|avif)$/i;

/**
 * Pictures for chronicle sessions come only from one folder (Verwaltung › Datenquellen).
 * Players usually may not use Foundry's file browser, so the GM's client stores the folder
 * listing in a world setting; everybody picks from that list.
 */
export async function refreshChronicleImages() {
  if (!game.user.isGM) return getSetting("chronicleImages") || [];
  const folder = getSetting("chronicleImageFolder");
  let files = [];
  if (folder) {
    try { files = (await FP().browse("data", folder)).files.filter((f) => IMG.test(f)); }
    catch (err) { console.warn("impcraft-landingpage | Bildordner nicht lesbar", err); }
  }
  await setSetting("chronicleImages", files);
  return files;
}

/** Let the user choose one picture from the chronicle folder. Resolves to a path, "" (no picture) or null (cancelled). */
export async function pickChronicleImage(current = "") {
  const files = game.user.isGM ? await refreshChronicleImages() : (getSetting("chronicleImages") || []);
  if (!files.length) {
    ui.notifications.warn(game.user.isGM
      ? "Kein Bildordner gewählt oder er ist leer (Verwaltung › Datenquellen › Bildordner für die Chronik)."
      : "Der SL hat noch keine Bilder für die Chronik bereitgestellt.");
    return null;
  }
  const name = (f) => decodeURIComponent(f.split("/").pop().replace(/\.[^.]+$/, ""));
  const tiles = files.map((f) => `<label class="lp-gal-tile" title="${escapeHTML(name(f))}">
      <input type="radio" name="img" value="${escapeHTML(f)}" ${f === current ? "checked" : ""}>
      <img src="${escapeHTML(f)}" alt="" loading="lazy"><span>${escapeHTML(name(f))}</span></label>`).join("");
  return foundry.applications.api.DialogV2.wait({
    window: { title: "Beitragsbild wählen", resizable: true },
    position: { width: 760, height: 620 },
    classes: ["lp-gallery-app"],
    content: `<div class="lp-gal">${tiles}</div>`,
    buttons: [
      { action: "none", label: "Kein Bild", callback: () => "" },
      { action: "ok", label: "Übernehmen", default: true, icon: "fa-solid fa-check",
        callback: (ev, button) => button.form.querySelector("input[name=img]:checked")?.value ?? current }
    ],
    rejectClose: false
  }).then((r) => (r === undefined ? null : r)).catch(() => null);
}
