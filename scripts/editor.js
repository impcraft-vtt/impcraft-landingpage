import { MODULE_ID, escapeHTML, worldDate, fromUuidSafe } from "./util.js";
import * as notes from "./data/notes.js";
import * as chron from "./data/chronicle.js";
import { pickChronicleImage } from "./gallery.js";
import { pickLinks } from "./linkpicker.js";
import * as codex from "./data/codex.js";

const { ApplicationV2 } = foundry.applications.api;

/**
 * Separate window with Foundry's rich-text editor (<prose-mirror>), used for
 *  - chronicle sessions: edits the text pages of the session journal, saved back into the journal;
 *  - notes: edits the text of one of the user's own notes.
 */
export class EditorWindow extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes: ["lp-editor-app", "themed", "theme-dark"],
    window: { title: "Bearbeiten", resizable: true, icon: "fa-solid fa-feather" },
    position: { width: 900, height: 700 },
    actions: {
      save: EditorWindow.#onSave,
      cancel: EditorWindow.#onCancel,
      openFoundry: EditorWindow.#onOpenFoundry,
      pickImage: EditorWindow.#onPickImage,
      pickLinks: EditorWindow.#onPickLinks,
      removeLink: EditorWindow.#onRemoveLink,
      clearImage: EditorWindow.#onClearImage
    }
  };

  /** @param {{entry?: JournalEntry, note?: {kind: string, id: string, text: string, html?: boolean}, title?: string}} target */
  constructor(target, options = {}) {
    super({ ...options, id: `lp-editor-${target.entry?.id ?? target.note?.id ?? "new-session"}`, window: { title: target.title ?? "Bearbeiten" } });
    this.target = target;
    this.drafts = new Map();   // pageId -> unsaved html while switching pages
    this.pageId = this.#pages()[0]?.id ?? null;
    // Session details (title, date, chapter, picture, chronicler), kept across re-renders until saved.
    const m = target.newSession
      ? { title: "", date: worldDate(), chapter: chron.currentChapter()?.id || "", image: "", chronicler: "", links: [] }
      : target.entry?.getFlag(MODULE_ID, "session");
    this.meta = m ? { title: m.title || "", date: m.date || "", chapter: m.chapter || "", image: m.image || "", chronicler: m.chronicler || "",
      links: Array.isArray(m.links) ? [...m.links] : [] } : null;
  }

  /** Copy the header fields into this.meta before a re-render. */
  #readMeta() {
    if (!this.meta || !this.element) return;
    for (const k of ["title", "date", "chapter", "chronicler"]) {
      const el = this.element.querySelector(`[name="meta-${k}"]`);
      if (el) this.meta[k] = el.value;
    }
  }

  #metaHTML() {
    const m = this.meta;
    if (!m) return "";
    const chapters = chron.chapters().map((c) => `<option value="${c.id}" ${c.id === m.chapter ? "selected" : ""}>${escapeHTML(c.name)}</option>`).join("");
    const users = game.users.filter((u) => !u.isGM).map((u) => `<option value="${u.id}" ${u.id === m.chronicler ? "selected" : ""}>${escapeHTML(u.name)}</option>`).join("");
    return `<div class="lp-ed-meta">
      <div class="lp-ed-fields">
        <label>Titel <input name="meta-title" type="text" value="${escapeHTML(m.title)}"></label>
        <label>Ingame-Datum <input name="meta-date" type="text" value="${escapeHTML(m.date)}"></label>
        <label>Kapitel <select name="meta-chapter"><option value="">—</option>${chapters}</select></label>
        ${game.user.isGM ? `<label>Chronist <select name="meta-chronicler"><option value="">SL schreibt selbst</option>${users}</select></label>` : ""}
      <div class="lp-ed-links" style="grid-column:1 / -1">
          <span>Personen &amp; Orte:</span>
          ${m.links.map((u) => { const d = fromUuidSafe(u); if (!d) return ""; const img = codex.image(d);
            return `<span class="lp-ed-chip">${img ? `<img src="${escapeHTML(img)}" alt="">` : ""}${escapeHTML(d.name)}<a data-action="removeLink" data-uuid="${escapeHTML(u)}" title="entfernen">✕</a></span>`; }).join("")}
          <a data-action="pickLinks">+ hinzufügen</a>
        </div>
      </div>
      <div class="lp-ed-image">
        ${m.image ? `<img src="${escapeHTML(m.image)}" alt="">` : `<span class="lp-ed-noimg">Kein Beitragsbild</span>`}
        <span><a data-action="pickImage">Bild wählen …</a>${m.image ? ` · <a data-action="clearImage">entfernen</a>` : ""}</span>
      </div>
    </div>`;
  }

  #pages() {
    const e = this.target.entry;
    if (!e) return [];
    return Array.from(e.pages).filter((p) => p.type === "text").sort((a, b) => a.sort - b.sort);
  }

  #currentHTML() {
    if (this.target.note) {
      const n = this.target.note;
      return n.html ? n.text : escapeHTML(n.text).replace(/\n/g, "<br>");
    }
    if (this.target.newSession) return this.drafts.get(null) ?? "";
    if (this.drafts.has(this.pageId)) return this.drafts.get(this.pageId);
    return this.#pages().find((p) => p.id === this.pageId)?.text?.content ?? "";
  }

  #editor() { return this.element?.querySelector("prose-mirror"); }

  async _renderHTML() {
    const pages = this.#pages();
    const select = pages.length > 1
      ? `<label class="lp-ed-pages">Seite <select data-page>${pages.map((p) => `<option value="${p.id}" ${p.id === this.pageId ? "selected" : ""}>${escapeHTML(p.name)}</option>`).join("")}</select></label>`
      : "";
    const noText = this.target.entry && !pages.length
      ? `<p class="lp-ed-hint">Dieses Journal hat noch keine Textseite. Beim Speichern wird eine angelegt.</p>` : "";
    return `
      <div class="lp-ed">
        ${this.#metaHTML()}
        ${select}${noText}
        <prose-mirror name="text" value="${escapeHTML(this.#currentHTML())}"></prose-mirror>
        <footer class="lp-ed-foot">
          ${this.target.entry && !this.target.newSession ? `<a data-action="openFoundry">In Foundry öffnen (Seiten, Bilder, Rechte)</a>` : "<span></span>"}
          <span class="lp-ed-buttons">
            <button type="button" data-action="cancel">Abbrechen</button>
            <button type="button" data-action="save" class="lp-ed-save"><i class="fa-solid fa-floppy-disk"></i> Speichern</button>
          </span>
        </footer>
      </div>`;
  }

  _replaceHTML(result, content) {
    content.innerHTML = result;
  }

  _onRender() {
    this.element.querySelector("select[data-page]")?.addEventListener("change", (ev) => {
      this.drafts.set(this.pageId, this.#editor()?.value ?? "");
      this.#readMeta();
      this.pageId = ev.target.value;
      this.render();
    });
  }

  static async #onSave() {
    const html = this.#editor()?.value ?? "";
    try {
      if (this.target.note) {
        const n = this.target.note;
        await notes.editNote(n.kind, n.id, html);
      } else if (this.target.newSession) {
        this.#readMeta();
        await chron.createSession({ ...this.meta, content: html });
      } else {
        this.drafts.set(this.pageId, html);
        const entry = this.target.entry;
        if (this.meta) { this.#readMeta(); await chron.updateSessionMeta(entry, this.meta); }
        if (!this.#pages().length) {
          await entry.createEmbeddedDocuments("JournalEntryPage", [{ name: entry.name, type: "text", text: { content: html } }]);
        } else {
          const updates = [...this.drafts].map(([_id, content]) => ({ _id, "text.content": content }));
          await entry.updateEmbeddedDocuments("JournalEntryPage", updates);
        }
      }
      ui.notifications.info("Gespeichert.");
      this.close();
    } catch (err) {
      console.error(`${MODULE_ID} | Speichern fehlgeschlagen`, err);
      ui.notifications.error(`Speichern fehlgeschlagen: ${err.message || "siehe Konsole (F12)"}`);
    }
  }

  static #onCancel() { this.close(); }

  static async #onPickImage() {
    this.#readMeta();
    this.drafts.set(this.pageId, this.#editor()?.value ?? "");
    const path = await pickChronicleImage(this.meta.image);
    if (path === null) return;
    this.meta.image = path;
    this.render();
  }

  static async #onPickLinks() {
    this.#readMeta();
    this.drafts.set(this.pageId, this.#editor()?.value ?? "");
    const list = await pickLinks(this.meta.links);
    if (!list) return;
    this.meta.links = list;
    this.render();
  }

  static #onRemoveLink(event, target) {
    this.#readMeta();
    this.drafts.set(this.pageId, this.#editor()?.value ?? "");
    this.meta.links = this.meta.links.filter((u) => u !== target.dataset.uuid);
    this.render();
  }

  static #onClearImage() {
    this.#readMeta();
    this.drafts.set(this.pageId, this.#editor()?.value ?? "");
    this.meta.image = "";
    this.render();
  }

  static #onOpenFoundry() {
    this.target.entry?.sheet?.render(true);
    this.close();
  }
}
