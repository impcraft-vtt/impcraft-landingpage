import { EditorWindow } from "./editor.js";
import { pickChronicleImage, refreshChronicleImages } from "./gallery.js";
import { MODULE_ID, PATH, getSetting, setSetting, fromUuidSafe, setPreview, worldDate } from "./util.js";
import { common, BUILDERS } from "./pages.js";
import * as chron from "./data/chronicle.js";
import * as notes from "./data/notes.js";
import * as titles from "./data/titles.js";
import { cycleRumor } from "./data/lore.js";
import { characters } from "./data/party.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const FP = () => foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
const DialogV2 = () => foundry.applications.api.DialogV2;

export class LandingpageApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "impcraft-landingpage",
    classes: ["lp-app"],
    tag: "div",
    window: { frame: false, positioned: false },
    actions: {
      nav: LandingpageApp.#nav, goto: LandingpageApp.#goto, select: LandingpageApp.#select,
      read: LandingpageApp.#read, back: LandingpageApp.#back, lpTab: LandingpageApp.#tab, filter: LandingpageApp.#filter,
      close: LandingpageApp.#close, openDoc: LandingpageApp.#openDoc,
      setTitle: LandingpageApp.#setTitle, setPortrait: LandingpageApp.#setPortrait,
      newSession: LandingpageApp.#newSession, releaseSession: LandingpageApp.#releaseSession,
      rumor: LandingpageApp.#rumor, setLoreImage: LandingpageApp.#setLoreImage, loreJump: LandingpageApp.#loreJump, addNote: LandingpageApp.#addNote, editNote: LandingpageApp.#editNote, archiveNote: LandingpageApp.#archiveNote, noteToggle: LandingpageApp.#noteToggle, composeOpen: LandingpageApp.#composeOpen, composeClose: LandingpageApp.#composeClose, shareNote: LandingpageApp.#shareNote, editSession: LandingpageApp.#editSession, archiveSession: LandingpageApp.#archiveSession, deleteSession: LandingpageApp.#deleteSession, chronArchive: LandingpageApp.#chronArchive, chronJump: LandingpageApp.#chronJump, deleteNote: LandingpageApp.#deleteNote,
      save: LandingpageApp.#save, setMood: LandingpageApp.#setMood, browseMoods: LandingpageApp.#browseMoods, browseChronicleImages: LandingpageApp.#browseChronicleImages, browseGmImage: LandingpageApp.#browseGmImage,
      addChapter: LandingpageApp.#addChapter, award: LandingpageApp.#award, revoke: LandingpageApp.#revoke,
      openForAll: LandingpageApp.#openForAll, newSessionStart: LandingpageApp.#newSessionStart
    }
  };

  static PARTS = { main: { template: `${PATH}/templates/app.hbs`, scrollable: [".lp-scroll"] } };

  state = { page: "overview" };

  /** Open (or bring to front) on a page. */
  show(page, id) {
    if (page) this.state.page = page;
    if (page && id) this.state[page] = { ...(this.state[page] || {}), sel: id, mode: ["lore", "people", "places", "factions"].includes(page) ? "read" : "list" };
    return this.render({ force: true });
  }

  /** "Anheften an": search field with type filters over a pre-rendered list. */
  #bindPinPicker() {
    const root = this.element.querySelector("[data-pinpick]");
    if (!root) return;
    const hidden = root.querySelector("input[name=pin]"), search = root.querySelector(".pin-search"), pop = root.querySelector(".pin-pop");
    const chip = root.querySelector(".pin-chip"), box = root.querySelector(".pin-box"), none = root.querySelector(".pin-none");
    const items = [...root.querySelectorAll(".pin-results li")];
    let group = "all";
    const filter = () => {
      const q = search.value.trim().toLowerCase();
      let shown = 0;
      for (const li of items) {
        const ok = (group === "all" || li.dataset.group === group) && (!q || li.dataset.label.toLowerCase().includes(q)) && shown < 40;
        li.hidden = !ok; if (ok) shown++;
      }
      none.hidden = shown > 0;
    };
    const choose = (li) => {
      hidden.value = li?.dataset.value || "";
      chip.hidden = !li; box.hidden = !!li;
      if (li) chip.querySelector(".pin-chip-label").textContent = `${li.dataset.label}`;
      pop.hidden = true; search.value = "";
    };
    // Keep the list inside the surrounding frame: open to the right, shift left only as far as needed.
    const place = () => {
      pop.style.left = "0px"; pop.style.right = "auto";
      const frame = root.closest(".frame")?.getBoundingClientRect(); if (!frame) return;
      const r = pop.getBoundingClientRect();
      const over = r.right - (frame.right - 12);
      if (over > 0) pop.style.left = `${-Math.min(over, r.left - frame.left - 12)}px`;
    };
    search.addEventListener("focus", () => { pop.hidden = false; filter(); place(); });
    search.addEventListener("input", filter);
    search.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { pop.hidden = true; search.blur(); } if (ev.key === "Enter") { ev.preventDefault(); choose(items.find((li) => !li.hidden)); } });
    root.querySelectorAll("[data-pin-filter]").forEach((b) => b.addEventListener("mousedown", (ev) => {
      ev.preventDefault(); group = b.dataset.pinFilter;
      root.querySelectorAll("[data-pin-filter]").forEach((x) => x.classList.toggle("on", x === b)); filter();
    }));
    items.forEach((li) => li.addEventListener("mousedown", (ev) => { ev.preventDefault(); choose(li); }));
    search.addEventListener("blur", () => setTimeout(() => { pop.hidden = true; }, 120));
    root.querySelector("[data-pin-clear]").addEventListener("click", () => { choose(null); search.focus(); });
  }

  /** Keep an unsaved note draft when the page re-renders (e.g. because someone else changed data). */
  render(...args) {
    const ed = this.element?.querySelector?.("[data-note-form] prose-mirror");
    if (ed && !this._skipDraft) { try { (this.state.notes ??= {}).draft = ed.value || ""; } catch {} }
    this._skipDraft = false;
    return super.render(...args);
  }

  async _prepareContext(options) {
    const ctx = common(this.state);
    const page = BUILDERS[this.state.page] ? this.state.page : "overview";
    if (page === "admin" && !game.user.isGM) this.state.page = "overview";
    ctx.p = await BUILDERS[this.state.page](this.state);
    ctx.is = { [this.state.page]: true };
    return ctx;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    for (const input of this.element.querySelectorAll("input[data-search]")) {
      input.addEventListener("input", (ev) => {
        clearTimeout(this._searchTimer);
        this._searchTimer = setTimeout(() => {
          const page = ev.target.dataset.search;
          this.state[page] = { ...(this.state[page] || {}), search: ev.target.value };
          this._refocus = page;
          this.render();
        }, 250);
      });
    }
    // Shrink the campaign title until its longest word fits the sidebar (no hyphenation dictionary in Foundry's browser).
    const title = this.element.querySelector(".lp-campaign");
    if (title) {
      // Measure again once the web font is in: the fallback font is narrower and would leave the title too large.
      const fitTitle = () => {
        // Width of the widest line box (an over-long word sticks out of the element) plus a little air.
        const range = document.createRange(); range.selectNodeContents(title);
        const wide = () => range.getBoundingClientRect().width > title.clientWidth - 6;
        let size = 32; title.style.fontSize = `${size}px`;
        while (wide() && size > 18) title.style.fontSize = `${--size}px`;
      };
      fitTitle();
      document.fonts?.ready?.then(() => { if (title.isConnected) fitTitle(); });
    }
    // Fit the Gruppe stage to the chosen picture (no cropping), within sensible bounds.
    const stageImg = this.element.querySelector(".stage > img:not(.fallback)");
    if (stageImg) {
      const fit = () => { if (stageImg.naturalWidth) stageImg.parentElement.style.aspectRatio = String(Math.min(1.6, Math.max(0.75, stageImg.naturalWidth / stageImg.naturalHeight))); };
      if (stageImg.complete) fit(); else stageImg.addEventListener("load", fit, { once: true });
    }
    // Lore reader: highlight the contents entry of the section currently in view.
    const loreBox = this.element.querySelector("[data-lore-scroll]");
    if (loreBox) {
      const items = [...this.element.querySelectorAll(".lp-toc [data-sec]")];
      const spy = () => {
        let cur = items[0]?.dataset.sec;
        for (const sec of loreBox.querySelectorAll("[data-sec]")) if (sec.offsetTop - loreBox.offsetTop - 40 <= loreBox.scrollTop) cur = sec.dataset.sec;
        for (const li of items) li.classList.toggle("on", li.dataset.sec === cur);
      };
      loreBox.addEventListener("scroll", spy, { passive: true });
    }
    // Side columns start level with the first box of the main column (search box, first entry).
    for (const aside of this.element.querySelectorAll("aside[data-align]")) {
      const main = aside.parentElement?.querySelector(":scope > main");
      const target = main?.querySelector(aside.dataset.align);
      aside.style.marginTop = "0px";
      if (target) aside.style.marginTop = `${Math.max(0, target.getBoundingClientRect().top - aside.getBoundingClientRect().top)}px`;
    }
    this.#bindPinPicker();
    // Long notes: show "Weiterlesen" only where the text is actually cut off.
    for (const clip of this.element.querySelectorAll("[data-note-clip]")) {
      const more = clip.nextElementSibling;
      const cut = clip.classList.contains("open") || clip.scrollHeight > clip.clientHeight + 4;
      clip.classList.toggle("clipped", cut);
      if (more) more.hidden = !cut;
    }
    this.element.querySelector("select[data-preview]")?.addEventListener("change", (ev) => { setPreview(ev.target.value); this.render(); });
    if (!this._keysBound) {
      this._keysBound = true;
      this.element.addEventListener("keydown", (ev) => {
        if (ev.key !== "Enter" && ev.key !== " ") return;
        const t = ev.target.closest?.('[role="button"][data-action], [role="tab"][data-action]');
        if (t) { ev.preventDefault(); t.click(); }
      });
    }
    if (this._refocus) {
      const el = this.element.querySelector(`input[data-search="${this._refocus}"]`);
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      this._refocus = null;
    }
  }

  #pageState() {
    const p = this.state.page;
    return (this.state[p] = this.state[p] || {});
  }

  /* ---------------- navigation */
  static #nav(event, target) { this.state.page = target.dataset.page; this.render(); }
  static #goto(event, target) { this.show(target.dataset.page, target.dataset.id); }
  static #select(event, target) { const st = this.#pageState(); st.sel = target.dataset.id; st.mode = "list"; this.render(); }
  static #read(event, target) { const st = this.#pageState(); if (target.dataset.id) st.sel = target.dataset.id; st.mode = "read"; this.render(); }
  static #loreJump(event, target) {
    const box = this.element.querySelector("[data-lore-scroll]");
    const sec = box?.querySelector(`[data-sec="${target.dataset.sec}"]`);
    if (box && sec) box.scrollTo({ top: sec.offsetTop - box.offsetTop - 12, behavior: "smooth" });
  }
  static #back() { this.#pageState().mode = "list"; this.render(); }
  static #tab(event, target) { const st = this.#pageState(); st.tab = target.dataset.tab; st.sel = null; st.mode = "list"; if (this.state.page === "lore") st.cat = st.cat === target.dataset.tab ? null : target.dataset.tab; this.render(); }
  static #filter(event, target) { const st = this.#pageState(); st[target.dataset.key || "filter"] = target.dataset.value; this.render(); }
  static #close() { this.close(); }
  static #openDoc(event, target) { const d = fromUuidSafe(target.dataset.uuid) ?? game.journal.get(target.dataset.id); d?.sheet?.render(true); }

  /* ---------------- group */
  static async #setTitle(event, target) { await titles.setActiveTitle(game.actors.get(target.dataset.actor), target.dataset.id); }
  static #setPortrait(event, target) {
    const actor = game.actors.get(target.dataset.actor);
    if (!actor?.isOwner) return;
    new (FP())({ type: "image", current: actor.getFlag(MODULE_ID, "portrait") || "", callback: (path) => actor.setFlag(MODULE_ID, "portrait", path) }).render(true);
  }

  static #setLoreImage(event, target) {
    event.stopPropagation();
    const folder = game.folders.get(target.dataset.folder);
    if (!game.user.isGM || !folder) return;
    new (FP())({ type: "image", current: folder.getFlag(MODULE_ID, "image") || "", callback: (path) => folder.setFlag(MODULE_ID, "image", path) }).render(true);
  }

  /* ---------------- chronicle */
  static async #newSession() {
    if (!game.user.isGM) return;
    if (!getSetting("chronicleFolder")) return ui.notifications.warn("Kein Chronik-Ordner gewählt (Verwaltung › Datenquellen).");
    // The session is only created when the editor is saved – cancelling leaves nothing behind.
    new EditorWindow({ newSession: true, title: `Neue Sitzung ${chron.nextSessionNumber()}` }).render(true);
  }
  static async #releaseSession(event, target) { if (game.user.isGM) await chron.releaseSession(game.journal.get(target.dataset.id)); }
  static async #newSessionStart() { if (game.user.isGM) { await setSetting("lastSessionStart", Date.now()); ui.notifications.info("„Neu seit der letzten Sitzung“ zurückgesetzt."); } }

  /* ---------------- lore & notes */
  static async #rumor(event, target) { if (game.user.isGM) await cycleRumor(game.journal.get(target.dataset.id)); }
  static async #addNote(event, target) {
    const form = target.closest("[data-note-form]");
    const editor = form.querySelector("prose-mirror");
    const text = editor?.value ?? form.querySelector("textarea")?.value;
    if (!String(text ?? "").replace(/<[^>]*>|&nbsp;/g, "").trim()) return;
    const parse = (raw) => { const [type, uuid, ...rest] = (raw || "").split("|"); return { type, uuid, label: rest.join("|") }; };
    const pin = parse(form.querySelector("[name=pin]")?.value);
    const as = parse(form.querySelector("select[name=as]")?.value);
    if (form.hasAttribute("data-voice") && !as.type) return ui.notifications.warn("Bitte zuerst einen NSC bzw. eine Art wählen (im Codex muss mindestens ein NSC existieren).");
    if (this.state.notes) { this.state.notes.draft = ""; this.state.notes.compose = false; }
    this._skipDraft = true;
    await notes.addNote(form.dataset.kind, { text, html: !!editor, pin: pin.uuid ? pin : null, as: as.type ? { type: as.type, uuid: as.uuid || null, label: as.label } : null });
  }
  static #editNote(event, target) {
    const kind = target.dataset.kind;
    const note = (kind === "groupNotes" ? notes.groupNotes() : notes.privateNotes(false)).find((n) => n.id === target.dataset.id && n.mine);
    if (note) new EditorWindow({ note: { ...note, kind }, title: "Notiz bearbeiten" }).render(true);
  }
  static #noteToggle(event, target) {
    const st = (this.state.notes ??= {});
    const open = new Set(st.open || []);
    open.has(target.dataset.id) ? open.delete(target.dataset.id) : open.add(target.dataset.id);
    st.open = [...open];
    const clip = this.element.querySelector(`[data-note-clip="${target.dataset.id}"]`);
    clip?.classList.toggle("open", open.has(target.dataset.id));
    target.textContent = open.has(target.dataset.id) ? "Weniger" : "Weiterlesen";
  }
  static async #composeOpen() {
    (this.state.notes ??= {}).compose = true;
    await this.render();
    this.element.querySelector("[data-note-form] prose-mirror")?.querySelector?.(".editor-content")?.focus?.();
  }
  static #composeClose() {
    const st = (this.state.notes ??= {});
    st.compose = false; st.draft = "";
    this._skipDraft = true;
    this.render();
  }
  static async #archiveNote(event, target) { await notes.setArchived(target.dataset.kind, target.dataset.id, target.dataset.author, !target.dataset.off); }
  static async #shareNote(event, target) { await notes.shareNote(target.dataset.id); ui.notifications.info("Notiz für die Gruppe freigegeben."); }
  static async #archiveSession(event, target) { await chron.setSessionArchived(game.journal.get(target.dataset.id), !target.dataset.off); }
  static async #deleteSession(event, target) {
    const entry = game.journal.get(target.dataset.id);
    if (!game.user.isGM || !entry) return;
    const ok = await DialogV2().confirm({ window: { title: "Sitzung löschen" },
      content: `<p><strong>${entry.name}</strong> wird endgültig gelöscht, samt allen Seiten. Das lässt sich nicht rückgängig machen.</p>` }).catch(() => false);
    if (ok) { await entry.delete(); await chron.renumberSessions(); ui.notifications.info(`Gelöscht: ${entry.name}`); }
  }
  static #chronJump(event, target) {
    this.element.querySelector(`[data-chapter="${target.dataset.chapter}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  static #chronArchive() { const st = (this.state.chronicle ??= {}); st.archive = !st.archive; st.mode = "list"; this.render(); }
  static #editSession(event, target) {
    const entry = game.journal.get(target.dataset.id);
    if (entry?.isOwner) new EditorWindow({ entry, title: `Chronik bearbeiten: ${entry.name}` }).render(true);
  }
  static async #deleteNote(event, target) { await notes.deleteNote(target.dataset.kind, target.dataset.id, target.dataset.author); }

  /* ---------------- admin (GM) */
  static async #save(event, target) {
    if (!game.user.isGM) return;
    const form = target.closest("[data-admin-form]");
    const fd = new foundry.applications.ux.FormDataExtended(form).object;
    const section = form.dataset.adminForm;
    if (section === "general") {
      await setSetting("campaignTitle", fd.campaignTitle || "");
      await setSetting("titleUppercase", !!fd.titleUppercase);
      await setSetting("autoOpen", !!fd.autoOpen);
      await setSetting("gmNoteImage", (fd.gmNoteImage || "").trim());
      await setSetting("bylineGm", (fd.bylineGm ?? "").trim());
      await setSetting("bylinePlayer", (fd.bylinePlayer || "").trim() || "Aus dem Tagebuch von {name}, {klasse}");
      const menu = {};
      for (const k of ["group", "chronicle", "quests", "people", "places", "factions", "notes", "lore"]) menu[k] = !!fd[`menu.${k}`];
      await setSetting("menu", menu);
    } else if (section === "start") {
      const list = chron.chapters().map((c) => (c.id === fd.currentChapter ? { ...c, label: fd.chapterLabel || "", name: fd.chapterName || c.name, teaser: fd.chapterTeaser || "" } : c));
      await setSetting("chapters", list);
      await setSetting("currentChapter", fd.currentChapter || "");
      await setSetting("nextSession", fd.nextSession || "");
      await setSetting("ingameDate", fd.ingameDate || "");
      await setSetting("moodFolder", fd.moodFolder || "");
    } else if (section === "sources") {
      await setSetting("chronicleFolder", fd.chronicleFolder || "");
      await setSetting("loreFolder", fd.loreFolder || "");
      await setSetting("groupActor", fd.groupActor || "");
      await setSetting("chronicleImageFolder", (fd.chronicleImageFolder || "").trim());
      await refreshChronicleImages();
    } else if (section === "visibility") {
      await setSetting("showOthers", fd.showOthers || "all");
      await setSetting("gmReadsPrivate", !!fd.gmReadsPrivate);
      await setSetting("renownTiers", { allied: Number(fd.allied), friendly: Number(fd.friendly), wary: Number(fd.wary), hostile: Number(fd.hostile) });
    }
    ui.notifications.info("Gespeichert.");
  }
  static async #setMood(event, target) { if (game.user.isGM) await setSetting("mood", target.dataset.path); }
  static #browseGmImage() {
    if (!game.user.isGM) return;
    new (FP())({ type: "image", current: getSetting("gmNoteImage") || "", callback: (path) => setSetting("gmNoteImage", path) }).render(true);
  }
  static #browseChronicleImages() {
    if (!game.user.isGM) return;
    new (FP())({ type: "folder", current: getSetting("chronicleImageFolder") || "", callback: async (path) => { await setSetting("chronicleImageFolder", path); await refreshChronicleImages(); } }).render(true);
  }
  static #browseMoods() {
    new (FP())({ type: "folder", current: getSetting("moodFolder") || "", callback: (path) => setSetting("moodFolder", path) }).render(true);
  }
  static async #addChapter() {
    const list = chron.chapters();
    const id = foundry.utils.randomID();
    list.push({ id, label: `Kapitel ${list.length + 1}`, name: "Neues Kapitel", teaser: "" });
    await setSetting("chapters", list);
    await setSetting("currentChapter", id);
  }
  static async #award(event, target) {
    const form = target.closest("[data-admin-form]");
    const fd = new foundry.applications.ux.FormDataExtended(form).object;
    await titles.awardTitle(game.actors.get(fd.actor), { name: fd.name, kind: fd.kind, source: fd.source, why: fd.why, announce: !!fd.announce });
    ui.notifications.info("Titel verliehen.");
  }
  static async #revoke(event, target) { await titles.revokeTitle(game.actors.get(target.dataset.actor), target.dataset.id); }
  static #openForAll() {
    if (!game.user.isGM) return;
    game.socket.emit(`module.${MODULE_ID}`, { action: "open", page: this.state.page === "admin" ? "overview" : this.state.page });
    ui.notifications.info("Landingpage bei allen Spielern geöffnet.");
  }
}

/** Launcher used by the "Verwaltung" entry in Foundry's module settings. */
export class AdminLauncher extends ApplicationV2 {
  async render() { game.modules.get(MODULE_ID).api.open("admin"); return this; }
}

export { characters };
