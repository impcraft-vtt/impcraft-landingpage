import { MODULE_ID, PATH, getSetting } from "./util.js";
import { LandingpageApp, AdminLauncher } from "./app.js";
import { stampRevealed } from "./data/news.js";

let app = null;
function instance() { return (app ??= new LandingpageApp()); }

/** Open the landingpage, optionally on a page and entry. */
function open(page = "overview", id = null) { return instance().show(page, id); }
function toggle() { return app?.rendered ? app.close() : open(); }

/* ------------------------------------------------------------ settings */
function registerSettings() {
  const world = (key, type, def, extra = {}) => game.settings.register(MODULE_ID, key, { scope: "world", config: false, type, default: def, onChange: rerender, ...extra });
  world("campaignTitle", String, "");
  world("titleUppercase", Boolean, true);
  world("autoOpen", Boolean, true);
  world("menu", Object, {});
  world("chapters", Array, []);
  world("currentChapter", String, "");
  world("nextSession", String, "");
  world("ingameDate", String, "");
  world("moodFolder", String, "");
  world("mood", String, `${PATH}/assets/moods/stadt.jpg`);
  world("chronicleFolder", String, "");
  world("loreFolder", String, "");
  world("groupActor", String, "");
  world("showOthers", String, "all");
  world("gmReadsPrivate", Boolean, false);
  world("renownTiers", Object, { allied: 3, friendly: 1, wary: -1, hostile: -3 });
  world("lastSessionStart", Number, 0);
  world("chronicleImageFolder", String, "");
  world("chronicleImages", Array, []);
  world("gmNoteImage", String, "");
  world("bylineGm", String, "Aus den Chroniken des Erzählers");
  world("bylinePlayer", String, "Aus dem Tagebuch von {name}, {klasse}");

  game.settings.registerMenu(MODULE_ID, "admin", {
    name: "Verwaltung", label: "Verwaltung öffnen", hint: "Kampagnentitel, Kapitel, Datenquellen, Sichtbarkeit und Titel.",
    icon: "fa-solid fa-crown", type: AdminLauncher, restricted: true
  });
}

/* ------------------------------------------------------------ live refresh */
let timer = null;
function rerender() {
  if (!app?.rendered) return;
  clearTimeout(timer);
  timer = setTimeout(() => app.render(), 150);
}

Hooks.once("init", async () => {
  registerSettings();
  game.keybindings.register(MODULE_ID, "toggle", {
    name: "Landingpage öffnen/schließen", editable: [{ key: "KeyL", modifiers: ["Shift"] }],
    onDown: () => { toggle(); return true; }
  });
  const T = (f) => `${PATH}/templates/${f}`;
  await foundry.applications.handlebars.loadTemplates({
    questDetail: T("partials/quest-detail.hbs"), personDetail: T("partials/person-detail.hbs"),
    placeDetail: T("partials/place-detail.hbs"), factionDetail: T("partials/faction-detail.hbs")
  });
  await foundry.applications.handlebars.loadTemplates(
    ["overview", "group", "chronicle", "quests", "people", "places", "factions", "notes", "lore", "admin"].map((p) => T(`pages/${p}.hbs`))
  );
});

Hooks.once("ready", () => {
  game.modules.get(MODULE_ID).api = { open, toggle, close: () => app?.close() };
  game.socket.on(`module.${MODULE_ID}`, (msg) => {
    if (msg?.action === "open" && !game.user.isGM) open(msg.page || "overview");
  });
  if (!game.user.isGM && getSetting("autoOpen") !== false) open("overview");
});

/* Button in the token controls (V13+ object form, V12 array form). */
Hooks.on("getSceneControlButtons", (controls) => {
  const tool = { name: "landingpage", title: "Landingpage", icon: "fa-solid fa-book-open-reader", button: true, visible: true, order: 99, onChange: () => open() };
  if (Array.isArray(controls)) controls.find((c) => c.name === "token")?.tools.push({ ...tool, onClick: () => open() });
  else if (controls.tokens) controls.tokens.tools.landingpage = tool;
});

/* Remember when content was revealed to players ("Neu seit der letzten Sitzung"). */
Hooks.on("createJournalEntry", (doc) => { stampRevealed(doc); rerender(); });
Hooks.on("updateJournalEntry", (doc, changes) => { if (changes.ownership) stampRevealed(doc); rerender(); });
for (const h of ["deleteJournalEntry", "createJournalEntryPage", "updateJournalEntryPage", "deleteJournalEntryPage", "updateActor", "updateUser", "createActiveEffect", "deleteActiveEffect", "updateWorldTime", "updateFolder", "createFolder", "deleteFolder"]) Hooks.on(h, rerender);
