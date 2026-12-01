import { t, realDate, MODULE_ID, PATH, ICON, getSetting, safe, visibility, fromUuidSafe, plain, paragraphs, enrich, referencedUuids, attitude, renownTier, signed, seesAll, previewUser, worldDate, calendarDate, sanitizeHTML, escapeHTML } from "./util.js";
import * as codex from "./data/codex.js";
import * as party from "./data/party.js";
import * as chron from "./data/chronicle.js";
import * as lore from "./data/lore.js";
import * as notes from "./data/notes.js";
import * as titlesApi from "./data/titles.js";
import { news, newCounts } from "./data/news.js";

export const PAGES = [
  { key: "overview", get label() { return t("Nav.overview"); }, icon: ICON.overview },
  { key: "group", get label() { return t("Nav.group"); }, icon: ICON.group },
  { key: "chronicle", get label() { return t("Nav.chronicle"); }, icon: ICON.chronicle },
  { key: "quests", get label() { return t("Nav.quests"); }, icon: ICON.quests },
  { key: "people", get label() { return t("Nav.people"); }, icon: ICON.people },
  { key: "places", get label() { return t("Nav.places"); }, icon: ICON.places },
  { key: "factions", get label() { return t("Nav.factions"); }, icon: ICON.factions },
  { key: "notes", get label() { return t("Nav.notes"); }, icon: ICON.notes },
  { key: "lore", get label() { return t("Nav.lore"); }, icon: ICON.lore },
  { key: "admin", get label() { return t("Nav.admin"); }, icon: ICON.admin, gm: true }
];

const UI = (f) => `${PATH}/assets/ui/${f}`;
const initial = (n) => (n || "?").trim().charAt(0).toUpperCase();
const matches = (text, q) => !q || String(text).toLowerCase().includes(q.toLowerCase());
const pips = (objs) => objs.map((o) => ({ src: UI(o.completed ? "pip-full.svg" : "pip-empty.svg"), done: !!o.completed }));

/* ---------------------------------------------------------------- common */

/** Absolute URL for a Data path (respects a Foundry route prefix). */
function route(path) {
  if (/^(https?:|data:|\/)/.test(path)) return path;
  return foundry.utils.getRoute?.(path) ?? `/${path}`;
}

/** The actor's own portrait, unless it is Foundry's placeholder. */
function tokenArt(actor) {
  const img = actor?.img || "";
  return !img || /mystery-man|icons\/svg\//.test(img) ? "" : img;
}

export function common(state) {
  const enabled = getSetting("menu") || {};
  const counts = newCounts();
  const nav = PAGES.filter((p) => (!p.gm || game.user.isGM) && (p.gm || p.key === "overview" || enabled[p.key] !== false))
    .map((p) => ({ ...p, active: p.key === state.page, badge: counts[p.key] ? `${counts[p.key]} neu` : "" }));
  return {
    title: getSetting("campaignTitle") || game.world.title,
    uppercase: getSetting("titleUppercase") !== false,
    nav, isGM: game.user.isGM, page: state.page,
    players: game.user.isGM ? game.users.filter((u) => !u.isGM).map((u) => ({ id: u.id, name: u.name, selected: u.id === previewUser()?.id })) : [],
    previewing: !!previewUser(),
    mood: route(getSetting("mood") || `${PATH}/assets/moods/stadt.jpg`)
  };
}

/* ---------------------------------------------------------------- overview */

function activeQuest() {
  const list = codex.entries("quest").filter((j) => visibility(j) === "known")
    .map((j) => ({ j, q: codex.quest(j) })).filter((x) => codex.questStatus(x.q) === "active");
  if (!list.length) return null;
  list.sort((a, b) => (b.q.pinned - a.q.pinned) || (b.q.updatedAt - a.q.updatedAt));
  const top = list[0];
  const objs = top.q.objectives.filter((o) => seesAll() || o.visible);
  return { id: top.j.id, name: top.j.name, pips: pips(objs), more: list.length - 1 };
}

export async function overview() {
  const ch = chron.currentChapter();
  const all = chron.sessions().filter((x) => !x.archived);
  // Only released sessions appear on the overview – for players and the GM alike.
  const last = all.find((s) => s.released);
  return {
    chapter: ch ? { name: ch.name, label: ch.label || "", teaser: ch.teaser || "" } : null,
    // Full text of the latest session; it scrolls inside its own box on the overview.
    recap: last ? { no: last.no, title: last.title, byline: chron.byline(last), image: last.image || "", draft: !last.released, html: await enrich(chron.sessionText(last.entry)), empty: !plain(chron.sessionText(last.entry)).trim() } : null,
    quest: activeQuest(),
    news: news(6).map((n) => ({ ...n, hasImg: !!n.img })),
    // Nothing new since the last session: show the latest reveals instead of an empty box.
    recent: news(6).length ? [] : news(3, 0).map((n) => ({ ...n, hasImg: !!n.img })),
    schedule: { next: getSetting("nextSession") || t("DateOpen"), ingame: worldDate(), icon: ICON.lore },
    party: partyRow()
  };
}

/** Small portrait row for the overview; HP only where the "Werte anderer Charaktere" setting allows it. */
function partyRow() {
  const showOthers = getSetting("showOthers") || "all";
  return party.characters().map((a) => {
    const sh = party.sheet(a);
    const mine = a.isOwner;
    const showHp = seesAll() || mine || showOthers !== "none";
    const pct = Math.max(0, Math.min(100, Math.round(sh.hp / sh.max * 100)));
    return { id: a.id, name: a.name, img: a.img, init: initial(a.name), showHp, pct, low: pct < 34 };
  });
}

/* ---------------------------------------------------------------- group */

export async function group(state) {
  const chars = party.characters();
  const mine = party.myCharacter();
  const selId = state.group?.sel ?? mine?.id ?? chars[0]?.id;
  const showOthers = getSetting("showOthers") || "all";
  const list = chars.map((a) => {
    const sh = party.sheet(a);
    const at = titlesApi.activeTitle(a);
    const pl = party.playerOf(a);
    return { id: a.id, name: a.name, init: initial(a.name), img: a.img, sub: at?.name || (pl ? t("PlayedBy", { name: pl.isSelf ? t("YouDat") : pl.name }) : ""),
      hpPct: Math.round(sh.hp / sh.max * 100), low: sh.hp / sh.max < 0.34, selected: a.id === selId };
  });
  const actor = game.actors.get(selId);
  let me = null;
  if (actor) {
    const sh = party.sheet(actor);
    const full = actor.isOwner || showOthers === "all";
    const vitals = full || showOthers === "vitals";
    const pl = party.playerOf(actor);
    const tl = titlesApi.titles(actor);
    const act = tl.find((t) => t.active);
    const rel = codex.entries("npc").filter((j) => visibility(j) === "known").map((j) => {
      const v = codex.attitudeTowards(j, actor);
      return v === null ? null : { id: j.id, name: j.name, img: codex.image(j), init: initial(j.name), att: attitude(v) };
    }).filter(Boolean).slice(0, 6);
    const rep = codex.entries("faction").filter((j) => visibility(j) === "known").map((j) => {
      const score = party.renownScores(codex.factionActor(j)).get(actor.uuid);
      return score === undefined ? null : { name: j.name, tier: renownTier(score) };
    }).filter(Boolean);
    const conds = [];
    if (sh.inspiration) conds.push({ t: t("Cond.inspiration"), cls: "gold" });
    if (sh.exhaustion) conds.push({ t: t("Cond.exhaustion", { n: sh.exhaustion }), cls: "neg" });
    for (const s of sh.statuses) conds.push({ t: s.label, cls: s.concentration ? "blue" : "neg" });
    if (!conds.length) conds.push({ t: t("Cond.none"), cls: "neu" });
    me = {
      id: actor.id, name: actor.name, first: actor.name.split(" ")[0], portrait: party.portrait(actor) || tokenArt(actor), portraitFallback: !party.portrait(actor) && !!tokenArt(actor), canEdit: actor.isOwner,
      species: sh.species, classes: sh.classes, background: sh.background, player: pl ? (pl.isSelf ? t("YouDat") : pl.name) : "–",
      activeTitle: act?.name || "", full, vitals,
      hp: `${sh.hp} / ${sh.max}`, temp: sh.temp ? t("TempHp", { n: sh.temp }) : "", hpPct: Math.max(0, Math.min(100, Math.round(sh.hp / sh.max * 100))), ac: sh.ac,
      stats: [{ k: t("Stat.init"), v: sh.init }, { k: t("Stat.speed"), v: sh.speed }, { k: t("Stat.hd"), v: sh.hd }, { k: t("Stat.pp"), v: sh.pp }, { k: t("Stat.pi"), v: sh.pi }, { k: t("Stat.pu"), v: sh.pu }],
      conds, ds: { s: "●".repeat(sh.death.s) + "○".repeat(3 - sh.death.s), f: "●".repeat(sh.death.f) + "○".repeat(3 - sh.death.f) },
      languages: sh.languages, tools: sh.tools,
      titles: tl.map((t) => ({ ...t, official: t.kind === "official", kindLabel: t.kind === "official" ? game.i18n.localize("LP.TitleKind.official") : game.i18n.localize("LP.TitleKind.epithet"), icon: t.kind === "official" ? ICON.factions : ICON.notes })),
      rel, rep
    };
  }
  return {
    party: list, me, coins: party.coins(),
    glance: showOthers === "none" ? [] : chars.map((a) => { const s = party.sheet(a); return { n: a.name.split(" ")[0], p: s.pp, i: s.pi, u: s.pu }; })
  };
}

/* ---------------------------------------------------------------- chronicle */

export async function chronicle(state) {
  const c = state.chronicle || {};
  const showArchive = !!c.archive && game.user.isGM;
  const all = chron.sessions().filter((s) => s.canSee && (showArchive ? s.archived : !s.archived));
  const grouped = [];
  const faceCount = new Map();   // npc uuid -> { doc, sessions }
  for (const s of all) {
    const html = chron.sessionText(s.entry);
    // Recurring faces: count each Codex person once per session (over all visible sessions, before the search filter).
    for (const d of new Set([...referencedUuids(html), ...s.links].map(fromUuidSafe).filter((d) => d && codex.codexType(d) === "npc" && visibility(d) === "known"))) {
      const f = faceCount.get(d.uuid) ?? { doc: d, n: 0 };
      f.n++; faceCount.set(d.uuid, f);
    }
    if (!matches(`${s.title} ${s.date} ${plain(html)}`, c.search)) continue;
    const name = s.chapter ? [s.chapter.label, s.chapter.name].filter(Boolean).join(" · ") : t("NoChapter");
    let g = grouped.find((x) => x.name === name);
    if (!g) grouped.push((g = { name, sessions: [], idx: grouped.length }));
    const faces = [...referencedUuids(html)].map(fromUuidSafe).filter((d) => d && codex.codexType(d) === "npc" && visibility(d) === "known").slice(0, 5)
      .map((d) => ({ name: d.name, img: codex.image(d), init: initial(d.name) }));
    g.sessions.push({ ...s, entry: undefined, excerpt: plain(html).slice(0, 320), faces, draft: !s.released, canEdit: s.entry.isOwner });
  }
  let sel = null;
  if (c.mode === "read" && c.sel) {
    const s = all.find((x) => x.id === c.sel);
    if (s) {
      const html = chron.sessionText(s.entry);
      // Linked in the text or added in the editor ("Personen & Orte"), each once.
      const refs = [...new Set([...s.links, ...referencedUuids(html)])].map(fromUuidSafe).filter((d) => d && visibility(d) === "known");
      const released = all.filter((x) => x.released || seesAll()).map((x) => x.id);
      const i = released.indexOf(s.id);
      sel = {
        ...s, entry: undefined, html: await enrich(html),
        chapterLabel: s.chapter?.label || "", chapterName: s.chapter ? [s.chapter.label, s.chapter.name].filter(Boolean).join(" · ") : "",
        canEdit: s.entry.isOwner, draft: !s.released, byline: chron.byline(s),
        links: refs.filter((d) => ["npc", "location", "region"].includes(codex.codexType(d))).map((d) => {
          const t = codex.codexType(d);
          return { id: d.id, name: d.name, img: codex.image(d), init: initial(d.name), page: t === "npc" ? "people" : "places", type: t === "npc" ? game.i18n.localize("LP.Type.npc") : t === "region" ? game.i18n.localize("LP.Type.region") : game.i18n.localize("LP.Type.location") };
        }),
        people: refs.filter((d) => codex.codexType(d) === "npc").map((d) => ({ id: d.id, name: d.name, img: codex.image(d), init: initial(d.name) })),
        places: refs.filter((d) => ["location", "region"].includes(codex.codexType(d))).map((d) => ({ id: d.id, name: d.name, img: codex.image(d), init: initial(d.name),
          type: codex.codexType(d) === "region" ? t("Type.region") : t("Type.location"), region: codex.codexType(d) === "region" })),
        notes: chron.sessionNotes(s.uuid, notes.groupNotes().filter((n) => !n.archived)).map((n) => ({ ...n, text: n.html ? plain(n.text) : n.text })),
        prev: i >= 0 && i < released.length - 1 ? all.find((x) => x.id === released[i + 1]) : null,
        next: i > 0 ? all.find((x) => x.id === released[i - 1]) : null
      };
      sel.navPresent = !!(sel.prev || sel.next);
      sel.hasLinks = !!(sel.people.length || sel.places.length);
    }
  }
  const faces = [...faceCount.values()].sort((a, b) => b.n - a.n || a.doc.name.localeCompare(b.doc.name)).slice(0, 8)
    .map((f) => ({ id: f.doc.id, name: f.doc.name, img: codex.image(f.doc), init: initial(f.doc.name), n: f.n, count: t(f.n === 1 ? "InNSessionsOne" : "InNSessions", { n: f.n }) }));
  const toc = grouped.map((g) => ({ idx: g.idx, name: g.name, n: g.sessions.length }));
  return { chapters: grouped, toc, faces, search: c.search || "", hits: grouped.reduce((n, g) => n + g.sessions.length, 0),
    sel, reading: !!sel, empty: !all.length, hasFolder: !!getSetting("chronicleFolder"), showArchive,
    archivedCount: game.user.isGM ? chron.sessions().filter((s) => s.archived).length : 0 };
}

/* ---------------------------------------------------------------- quests */

function objectiveTree(list, depth = 0) {
  const out = [];
  for (const o of list || []) {
    if (!seesAll() && !o.visible) continue;
    out.push({ text: o.text || "", done: !!o.completed, failed: !!o.failed, depth, src: UI(o.completed ? "pip-full.svg" : "pip-empty.svg") });
    out.push(...objectiveTree(o.objectives, depth + 1));
  }
  return out;
}

export async function quests(state) {
  const st = state.quests || {};
  const tab = st.tab || "active";
  const all = codex.entries("quest").filter((j) => visibility(j) === "known").map((j) => {
    const q = codex.quest(j);
    const giver = fromUuidSafe(q.giver);
    const top = q.objectives.filter((o) => seesAll() || o.visible);
    const blocked = q.dependencies.map(fromUuidSafe).filter((d) => d && codex.questStatus(codex.quest(d)) !== "done");
    return { j, q, id: j.id, name: j.name, status: codex.questStatus(q), pinned: q.pinned, urgency: q.urgency,
      giverName: giver && visibility(giver) !== "none" ? giver.name : "", giverImg: giver ? codex.image(giver) : "",
      pips: pips(top), progress: t("GoalsDone", { done: top.filter((o) => o.completed).length, all: top.length }),
      locked: blocked.length > 0, lockBy: blocked.map((d) => d.name).join(", "), image: codex.image(j) };
  });
  const LABEL = { active: t("Q.active"), available: t("Q.available"), done: t("Q.done"), failed: t("Q.failed") };
  const URG = { high: t("Urg.high"), medium: t("Urg.medium"), low: t("Urg.low") };
  const tabs = Object.keys(LABEL).map((k) => ({ key: k, label: LABEL[k], n: all.filter((x) => x.status === k).length, active: k === tab }));
  const list = all.filter((x) => x.status === tab && matches(x.name, st.search))
    .sort((a, b) => (b.pinned - a.pinned) || (b.q.updatedAt - a.q.updatedAt))
    .map((x) => ({ ...x, j: undefined, q: undefined, urgLabel: URG[x.urgency] || URG.medium, selected: x.id === st.sel }));
  const selRow = all.find((x) => x.id === (st.sel ?? list[0]?.id));
  let sel = null;
  if (selRow) {
    const { j, q } = selRow;
    const html = codex.description(j);
    sel = { ...selRow, j: undefined, q: undefined, statusLabel: LABEL[selRow.status], urgLabel: URG[q.urgency] || URG.medium,
      desc: plain(html), html: await enrich(html), long: plain(html).length > 600,
      objectives: objectiveTree(q.objectives), hideRewards: q.hideRewards && !seesAll(),
      xp: q.xp, gold: q.gold, rep: q.rep,
      related: codex.visibleDocs(q.related).map((d) => ({ id: d.id, name: d.name, img: codex.image(d), init: initial(d.name), type: codex.codexType(d) })),
      unlocks: codex.visibleDocs(q.unlocks).map((d) => d.name).join(", ") };
  }
  return { tabs, list, sel, reading: st.mode === "read" && !!sel, search: st.search || "", empty: !list.length };
}

/* ---------------------------------------------------------------- people */

/* Shared bits for the person and place detail pages. */
const live = () => notes.groupNotes().filter((n) => !n.archived);
async function pinnedNotes(uuid) {
  const list = live().filter((n) => n.pin?.uuid === uuid && !n.as).sort((a, b) => (b.created || 0) - (a.created || 0));
  return Promise.all(list.map(async (n) => ({ face: noteFace(n, null), author: n.author,
    body: n.html ? await enrich(sanitizeHTML(n.text)) : escapeHTML(n.text).replace(/\n/g, "<br>"),
    date: n.worldDate || realDate(n.created) })));
}
function sessionsWith(uuid) {
  return chron.sessions().filter((x) => !x.archived && (x.released || seesAll()) && (x.links.includes(uuid) || referencedUuids(chron.sessionText(x.entry)).has(uuid)))
    .sort((a, b) => a.no - b.no).map((x) => ({ id: x.id, no: x.no, title: x.title, date: x.date }));
}
function questsWith(uuid) {
  return codex.entries("quest").filter((q) => visibility(q) === "known").map((q) => ({ q, d: codex.quest(q) }))
    .filter(({ d }) => d.giver === uuid || d.related.includes(uuid))
    .map(({ q, d }) => ({ id: q.id, name: q.name, role: d.giver === uuid ? t("Role.giver") : t("Role.involved") }));
}
const label = (from, uuid) => safe(() => codex.linkLabels(from).get(uuid), "") || "";

/** Known Codex NPCs belonging to a faction: tagged with it, linked from either side, or members of its dnd5e faction actor. */
function factionNPCs(f, actorMemberIds = new Set()) {
  const fd = codex.data(f);
  const direct = new Set([...codex.uuids(fd.linkedNPCs), ...codex.uuids(fd.associates)]);
  return codex.entries("npc").filter((n) => {
    if (visibility(n) !== "known") return false;
    const d = codex.data(n);
    return direct.has(n.uuid) || codex.uuids(d.tags).includes(f.uuid) || codex.uuids(d.associates).includes(f.uuid) || actorMemberIds.has(codex.linkedActor(n)?.id);
  });
}
/** Visible factions of an NPC, from every link style. */
function factionsOf(n) {
  const d = codex.data(n);
  const out = new Map();
  for (const f of codex.visibleDocs([...(d.tags || []), ...(d.associates || [])])) if (codex.codexType(f) === "tag") out.set(f.uuid, f);
  for (const f of codex.entries("faction")) if (visibility(f) === "known" && factionNPCs(f).some((x) => x.uuid === n.uuid)) out.set(f.uuid, f);
  return [...out.values()];
}

export async function people(state) {
  const st = state.people || {};
  const chars = party.characters();
  const me = party.myCharacter();
  const filter = st.filter || "all";
  const all = codex.entries("npc").filter((j) => visibility(j) !== "none").map((j) => {
    const d = codex.data(j);
    const known = visibility(j) === "known";
    const place = codex.visibleDocs(d.linkedLocations || (d.linkedLocation ? [d.linkedLocation] : []))[0];
    const faction = known ? factionsOf(j)[0] : null;
    const myAtt = known && me ? codex.attitudeTowards(j, me) : null;
    return { j, id: j.id, name: j.name, known, img: known ? codex.image(j) : "", init: initial(j.name), place,
      sub: known ? [faction?.name, place?.name].filter(Boolean).join(" · ") : t("Heard"),
      att: myAtt === null ? null : attitude(myAtt) };
  });
  const list = all.filter((p) => (filter === "all" || (filter === "known" ? p.known : !p.known)) && matches(p.name + p.sub, st.search))
    .sort((a, b) => (b.known - a.known) || a.name.localeCompare(b.name))
    .map((p) => ({ ...p, j: undefined, place: undefined }));
  const chips = [["all", t("All")], ["known", t("Met")], ["heard", t("HeardOf")]].map(([k, l]) => ({ key: k, label: l, active: k === filter }));
  const base = { list, chips, search: st.search || "", count: t("NofM", { n: list.length, m: all.length }) };

  const row = st.mode === "read" ? all.find((p) => p.id === st.sel) : null;
  if (!row) return { ...base, reading: false };
  const j = row.j, uuid = j.uuid, d = codex.data(j);
  const sel = { id: row.id, name: row.name, img: row.img, init: row.init, known: row.known, sub: row.sub,
    kind: [t("Type.npc"), row.place?.name].filter(Boolean).join(" · "), meAtt: row.att };
  if (row.known) {
    sel.html = await enrich(codex.description(j));
    const vals = chars.map((a) => ({ a, v: codex.attitudeTowards(j, a) })).filter((x) => x.v !== null);
    sel.rel = vals.map(({ a, v }) => ({ name: a.name, me: a.id === me?.id, att: attitude(v) }));
    if (vals.length) {
      const nums = vals.map((x) => x.v);
      const avg = nums.reduce((t, n) => t + n, 0) / nums.length;
      sel.avg = attitude(Math.round(avg)).label;
      sel.span = Math.min(...nums) === Math.max(...nums) ? "" : `${attitude(Math.min(...nums)).label} bis ${attitude(Math.max(...nums)).label}`;
    }
    // What this NPC said: GM notes posted as this person ("Aussagen").
    const said = live().filter((n) => n.as?.type === "npc" && n.as.uuid === uuid).sort((a, b) => (b.created || 0) - (a.created || 0));
    sel.quotes = await Promise.all(said.map(async (n) => ({ body: n.html ? await enrich(sanitizeHTML(n.text)) : escapeHTML(n.text),
      when: [n.worldDate, realDate(n.created)].filter(Boolean).join(" · ") })));
    sel.notes = await pinnedNotes(uuid);
    sel.factions = factionsOf(j).map((f) => ({ id: f.id, name: f.name, role: label(f, uuid) || label(j, f.uuid) }));
    const placeDocs = new Map();
    for (const l of codex.visibleDocs([...(d.linkedLocations || []), ...(d.linkedLocation ? [d.linkedLocation] : [])])) placeDocs.set(l.uuid, l);
    for (const l of [...codex.entries("location"), ...codex.entries("region")])
      if (visibility(l) === "known" && codex.uuids(codex.data(l).linkedNPCs).includes(uuid)) placeDocs.set(l.uuid, l);
    sel.places = [...placeDocs.values()].map((l) => ({ id: l.id, name: l.name, img: codex.image(l), init: initial(l.name), role: label(l, uuid) || label(j, l.uuid) }));
    sel.assoc = codex.visibleDocs([...(d.associates || []), ...(d.linkedNPCs || [])])
      .filter((x) => x.uuid !== uuid && codex.codexType(x) === "npc").map((x) => ({ id: x.id, name: x.name, img: codex.image(x), init: initial(x.name) }));
    sel.quests = questsWith(uuid);
    sel.sessions = sessionsWith(uuid);
    sel.hasConnections = !!(sel.factions.length || sel.places.length || sel.assoc.length);
  }
  return { ...base, reading: true, sel };
}

/* ---------------------------------------------------------------- places */
export async function places(state) {
  const st = state.places || {};
  const filter = st.filter || "all";
  const regions = codex.entries("region").filter((j) => visibility(j) !== "none");
  const locs = codex.entries("location").filter((j) => visibility(j) !== "none");
  const kindOf = (j) => codex.codexType(j) === "region" ? t("Type.region") : (codex.data(j).sheetTypeLabelOverride || t("Type.location"));
  const toCard = (j) => ({ id: j.id, name: j.name, known: visibility(j) === "known", img: visibility(j) === "known" ? codex.image(j) : "",
    sub: visibility(j) === "known" ? kindOf(j) : t("Heard") });
  const keep = (c) => (filter === "all" || (filter === "known" ? c.known : !c.known)) && matches(c.name, st.search);
  const groups = regions.map((r) => {
    const own = locs.filter((l) => codex.data(l).parentRegion === r.uuid);
    return { id: r.id, name: r.name, known: visibility(r) === "known", count: t("RegionCount", { known: own.filter((l) => visibility(l) === "known").length, heard: own.filter((l) => visibility(l) === "heard").length }), places: own.map(toCard).filter(keep) };
  });
  const orphan = locs.filter((l) => !regions.some((r) => r.uuid === codex.data(l).parentRegion));
  if (orphan.length) groups.push({ id: "", name: t("NoRegion"), count: "", places: orphan.map(toCard).filter(keep) });
  const chips = [["all", t("All")], ["known", t("Visited")], ["heard", t("HeardOf")]].map(([k, l]) => ({ key: k, label: l, active: k === filter }));
  const base = { groups: groups.filter((g) => g.places.length || g.id), chips, search: st.search || "" };

  const doc = st.mode === "read" ? game.journal.get(st.sel) : null;
  if (!doc || visibility(doc) !== "known") return { ...base, reading: false };
  const uuid = doc.uuid, d = codex.data(doc);
  const isRegion = codex.codexType(doc) === "region";
  const parent = isRegion ? null : fromUuidSafe(d.parentRegion);
  const sessions = sessionsWith(uuid);
  const sel = { id: doc.id, name: doc.name, img: codex.image(doc), kind: kindOf(doc), region: isRegion,
    parent: parent && visibility(parent) === "known" ? { id: parent.id, name: parent.name } : null,
    html: await enrich(codex.description(doc)) };
  sel.children = isRegion ? locs.filter((l) => codex.data(l).parentRegion === uuid).map(toCard) : [];
  // Rumours and notices the GM pinned to this place.
  sel.rumors = await Promise.all(live().filter((n) => n.pin?.uuid === uuid && n.as && n.as.type !== "npc")
    .map(async (n) => ({ tag: notes.VOICES[n.as.type] || notes.VOICES.rumor, body: n.html ? await enrich(sanitizeHTML(n.text)) : escapeHTML(n.text) })));
  sel.notes = await pinnedNotes(uuid);
  sel.facts = [[t("Fact.kind"), sel.kind], [t("Type.region"), sel.parent?.name], [t("Fact.firstVisit"), sessions[0] ? `${t("SessionNo", { no: sessions[0].no })}${sessions[0].date ? ` · ${sessions[0].date}` : ""}` : ""]]
    .filter(([, v]) => v).map(([k, v]) => ({ k, v }));
  const npcs = new Map();
  for (const n of codex.visibleDocs(d.linkedNPCs)) if (codex.codexType(n) === "npc") npcs.set(n.uuid, n);
  for (const n of codex.entries("npc")) if (visibility(n) === "known" && codex.uuids(codex.data(n).linkedLocations).includes(uuid)) npcs.set(n.uuid, n);
  sel.people = [...npcs.values()].map((n) => ({ id: n.id, name: n.name, img: codex.image(n), init: initial(n.name), role: label(doc, n.uuid) || label(n, uuid) }));
  sel.subs = codex.visibleDocs(d.linkedShops).map((x) => ({ id: x.id, name: x.name, kind: codex.data(x).sheetTypeLabelOverride || t("Entry") }));
  sel.factions = codex.visibleDocs(d.tags).map((f) => ({ id: f.id, name: f.name }));
  sel.quests = questsWith(uuid);
  sel.sessions = sessions;
  return { ...base, reading: true, sel };
}

/* ---------------------------------------------------------------- factions */

export async function factions(state) {
  const st = state.factions || {};
  const chars = party.characters();
  const me = party.myCharacter();
  const filter = st.filter || "all";
  const all = codex.entries("faction").filter((j) => visibility(j) === "known").map((j) => {
    const actor = codex.factionActor(j);
    const scores = party.renownScores(actor);
    const vals = chars.map((a) => scores.get(a.uuid) ?? 0);
    const avg = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : 0;
    const kind = codex.data(j).sheetTypeLabelOverride || t("Type.tag");
    const img = codex.image(j) || (actor?.img && !/mystery-man/.test(actor.img) ? actor.img : "");
    return { j, actor, id: j.id, name: j.name, img, icon: /\.svg($|\?)/i.test(img) || img.startsWith("icons/"), avg, tier: renownTier(avg), vals, kind };
  });
  const keep = (f) => filter === "all" || (filter === "pos" ? f.avg >= 1 : filter === "neg" ? f.avg <= -1 : f.avg > -1 && f.avg < 1);
  const list = all.filter((f) => keep(f) && matches(f.name, st.search)).sort((a, b) => b.avg - a.avg || a.name.localeCompare(b.name))
    .map((f) => ({ id: f.id, name: f.name, img: f.img, icon: f.icon, tier: f.tier, kind: f.kind, members: factionNPCs(f.j).length }));
  const chips = [["all", t("All")], ["pos", t("Tier.friendly")], ["neu", t("Tier.neutral")], ["neg", t("Tier.hostile")]].map(([k, l]) => ({ key: k, label: l, active: k === filter }));
  const base = { list, chips, search: st.search || "", shield: UI("shield.svg"), count: t("NofM", { n: list.length, m: all.length }) };

  const row = st.mode === "read" ? all.find((f) => f.id === st.sel) : null;
  if (!row) return { ...base, reading: false };
  const j = row.j, uuid = j.uuid, fd = codex.data(j);
  const actorMembers = await party.factionMembers(row.actor);
  const memberIds = new Set(actorMembers.map((m) => m.id));
  const labels = codex.linkLabels(j);
  const npcMembers = factionNPCs(j, memberIds);
  const lo = Math.min(...(row.vals.length ? row.vals : [0])), hi = Math.max(...(row.vals.length ? row.vals : [0]));
  const pcMembers = chars.filter((a) => memberIds.has(a.id)).map((a) => a.name.split(" ")[0]);
  const sel = { id: row.id, name: row.name, img: row.img, icon: row.icon, kind: row.kind, tier: row.tier,
    html: await enrich(codex.description(j)),
    spread: row.vals.length > 1 ? t("Spread", { lo: signed(lo), hi: signed(hi) }) : "",
    pcMembers: pcMembers.length ? t(pcMembers.length > 1 ? "PcMembersMany" : "PcMembersOne", { names: pcMembers.join(", ") }) : "",
    reps: chars.map((a, i) => { const v = row.vals[i]; const w = Math.min(Math.abs(v), 5) * 10;
      return { name: a.name.split(" ")[0], me: a.id === me?.id, member: memberIds.has(a.id), label: signed(v), cls: v >= 1 ? "pos" : v <= -1 ? "neg" : "neu", style: `width:${w}%;${v >= 0 ? "left:50%" : "right:50%"}` }; }) };
  sel.members = [
    ...npcMembers.map((n) => ({ id: n.id, name: n.name, img: codex.image(n), init: initial(n.name), role: labels.get(n.uuid) || label(n, uuid),
      att: me ? (() => { const v = codex.attitudeTowards(n, me); return v === null ? null : attitude(v); })() : null })),
    // Members of the dnd5e faction actor without a Codex entry (shown if the viewer may see the actor, like Codex does).
    ...actorMembers.filter((a) => a.type !== "character" && !npcMembers.some((n) => codex.linkedActor(n)?.id === a.id) && visibility(a) !== "none")
      .map((a) => ({ id: null, actorOnly: true, name: a.name, img: a.img && !/mystery-man/.test(a.img) ? a.img : "", init: initial(a.name), role: labels.get(a.uuid) || "" }))
  ];
  // Places of the faction: linked from either side or tagged with it.
  const placeDocs = new Map();
  for (const l of codex.visibleDocs([...(fd.linkedLocations || []), ...(fd.associates || [])])) if (["location", "region"].includes(codex.codexType(l))) placeDocs.set(l.uuid, l);
  for (const l of [...codex.entries("location"), ...codex.entries("region")]) {
    const ld = codex.data(l);
    if (visibility(l) === "known" && [...codex.uuids(ld.tags), ...codex.uuids(ld.linkedNPCs), ...codex.uuids(ld.associates)].includes(uuid)) placeDocs.set(l.uuid, l);
  }
  sel.places = [...placeDocs.values()].map((l) => ({ id: l.id, name: l.name, img: codex.image(l), init: initial(l.name), role: label(j, l.uuid) || label(l, uuid) }));
  sel.allies = codex.visibleDocs([...(fd.associates || []), ...(fd.linkedNPCs || [])]).filter((x) => x.uuid !== uuid && codex.codexType(x) === "tag")
    .map((x) => ({ id: x.id, name: x.name, role: label(j, x.uuid) }));
  sel.notes = await pinnedNotes(uuid);
  sel.rumors = await Promise.all(live().filter((n) => n.pin?.uuid === uuid && n.as && n.as.type !== "npc")
    .map(async (n) => ({ tag: notes.VOICES[n.as.type] || notes.VOICES.rumor, body: n.html ? await enrich(sanitizeHTML(n.text)) : escapeHTML(n.text) })));
  sel.quests = questsWith(uuid);
  sel.sessions = sessionsWith(uuid);
  return { ...base, reading: true, sel };
}

/* ---------------------------------------------------------------- notes */

/** Picture in front of a note: NPC for statements, a symbol for rumours/notices, otherwise the author. */
function noteFace(n, voice) {
  if (voice) return voice.kind === "npc" ? { img: voice.img, init: voice.init } : { icon: voice.kind === "notice" ? ICON.chronicle : ICON.lore };
  const user = game.users.get(n.authorId);
  const real = (src) => (src && !/mystery-man|icons\/svg\//.test(src) ? src : "");
  const img = user?.isGM ? (getSetting("gmNoteImage") || real(user.avatar)) : (real(user?.character?.img) || real(user?.avatar));
  return { img, init: initial(user?.character?.name || n.author || "?") };
}

export async function notesPage(state) {
  const st = state.notes || {};
  const tab = st.tab || "groupNotes";
  const pin = st.pin || "all";
  const live = (list) => list.filter((n) => !n.archived);
  const TABS = {
    groupNotes: { label: t("Tab.groupNotes"), get: () => live(notes.groupNotes()).filter((n) => !n.as) },
    statements: { label: t("Tab.statements"), get: () => live(notes.groupNotes()).filter((n) => n.as?.type === "npc") },
    rumors: { label: t("Tab.rumors"), get: () => live(notes.groupNotes()).filter((n) => n.as && n.as.type !== "npc") },
    privateNotes: { label: t("Tab.privateNotes"), get: () => live(notes.privateNotes(getSetting("gmReadsPrivate"))) },
    archive: { label: t("Tab.archive"), get: () => [...notes.groupNotes(), ...notes.privateNotes(getSetting("gmReadsPrivate"))].filter((n) => n.archived)
      .sort((a, b) => (b.created || 0) - (a.created || 0)) }
  };
  const source = (TABS[tab] ?? TABS.groupNotes).get();
  const PIN_GROUP = { region: "location", tag: "tag" };
  const typeOf = (n) => PIN_GROUP[n.pin?.type] || n.pin?.type || "none";
  const filtered = source.filter((n) => (pin === "all" || typeOf(n) === pin) && matches(n.html ? plain(n.text) : n.text, st.search));
  const bodies = await Promise.all(filtered.map((n) => n.html ? enrich(sanitizeHTML(n.text)) : escapeHTML(n.text).replace(/\n/g, "<br>")));
  const sessionImg = new Map(chron.sessions().map((x) => [x.uuid, x.image]));
  const sessionByUuid = new Map(chron.sessions().map((x) => [x.uuid, x]));
  const list = filtered.map((n, i) => {
    const d = n.pin?.uuid ? fromUuidSafe(n.pin.uuid) : null;
    const voiceDoc = n.as?.uuid ? fromUuidSafe(n.as.uuid) : null;
    const voice = n.as ? { label: voiceDoc?.name || n.as.label, img: voiceDoc ? codex.image(voiceDoc) : "", kind: n.as.type,
      cls: `voice-${n.as.type}`, tag: n.as.type === "npc" ? "" : (notes.VOICES[n.as.type] || ""), init: initial(voiceDoc?.name || n.as.label) } : null;
    const pinImg = d ? (codex.codexType(d) ? codex.image(d) : (sessionImg.get(n.pin.uuid) || "")) : "";
    const sess = n.pin?.type === "session" ? sessionByUuid.get(n.pin.uuid) : null;
    if (sess) n = { ...n, pin: { ...n.pin, label: `${t("SessionNo", { no: sess.no })} · ${sess.title}` } };
    return { ...n, body: bodies[i], voice, face: noteFace(n, voice), pinLabel: n.pin?.label || "", pinImg, pinInit: initial(n.pin?.label || ""),
      when: n.session ? t("SessionNo", { no: n.session }) : realDate(n.created), worldDate: n.worldDate || "",
      open: (st.open || []).includes(n.id),
      canDelete: n.mine || game.user.isGM, canArchive: n.mine || game.user.isGM, canShare: n.mine && n.kind === "privateNotes" && !n.archived,
      isGroupNote: n.kind === "groupNotes" };
  });
  const PT = [["all", t("All")], ["session", t("Sessions")], ["quest", t("Nav.quests")], ["npc", t("People")], ["location", t("Nav.places")], ["tag", t("Nav.factions")], ["none", t("Unpinned")]];
  const pins = PT.map(([k, l]) => ({ key: k, label: l, n: k === "all" ? source.length : source.filter((n) => typeOf(n) === k).length, active: k === pin }));
  // Everything a note can be pinned to; the picker filters this list on the client.
  const opt = (type, group, typeLabel, doc, label, img) => ({ value: `${type}|${doc.uuid}|${label}`, label, group, typeLabel, img: img || "", init: initial(label) });
  const known = (type) => codex.entries(type).filter((j) => visibility(j) === "known").sort((a, b) => a.name.localeCompare(b.name));
  const options = [
    ...chron.sessions().filter((x) => x.canSee && !x.archived).map((x) => opt("session", "session", t("Session"), x.entry, `${t("SessionNo", { no: x.no })} · ${x.title}`, x.image)),
    ...known("quest").map((j) => opt("quest", "quest", t("Type.quest"), j, j.name, codex.image(j))),
    ...known("npc").map((j) => opt("npc", "npc", t("Type.npc"), j, j.name, codex.image(j))),
    ...known("location").map((j) => opt("location", "location", t("Type.location"), j, j.name, codex.image(j))),
    ...known("region").map((j) => opt("region", "location", t("Type.region"), j, j.name, codex.image(j))),
    ...known("tag").map((j) => opt("tag", "tag", t("Type.tag"), j, j.name, codex.image(j)))
  ];
  const pinFilters = PT.filter(([k]) => k !== "none").map(([k, l]) => ({ key: k, label: l }));
  const tabs = Object.entries(TABS).map(([k, t]) => ({ key: k, label: t.label, active: k === tab, n: t.get().length }));
  const voices = !game.user.isGM ? [] : tab === "rumors" ? Object.entries(notes.VOICES).map(([k, l]) => ({ value: `${k}||${l}`, label: l }))
    : tab !== "statements" ? [] : [
    ...codex.entries("npc").sort((a, b) => a.name.localeCompare(b.name)).map((j) => ({ value: `npc|${j.uuid}|${j.name}`,
      label: `${j.name}${j.testUserPermission?.(game.users.find((u) => !u.isGM) ?? game.user, CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED) ? "" : " (unbekannt)"}` }))
  ];
  const voiceTab = tab === "statements" || tab === "rumors";
  return { tabs, list, pins, options, pinFilters, isArchive: tab === "archive", voices, voiceTab, draft: st.draft || "",
    composing: !!st.compose || !!(st.draft || "").replace(/<[^>]*>|&nbsp;/g, "").trim(), worldDate: worldDate(), isStatements: tab === "statements",
    showForm: tab !== "archive" && (!voiceTab || game.user.isGM), isGroup: tab !== "privateNotes", search: st.search || "", empty: !list.length,
    emptyText: tab === "statements" ? t("Empty.statements") : tab === "rumors" ? t("Empty.rumors") : tab === "archive" ? t("ArchiveEmpty") : t("Empty.filter") };
}

/* ---------------------------------------------------------------- lore */

export async function lorePage(state) {
  const st = state.lore || {};
  const cats = lore.categories();
  const catSel = st.cat || "all";
  const pool = cats.flatMap((c) => lore.entries(c));
  const tiles = cats.map((c) => ({ ...c, icon: ICON[c.kind], count: lore.entries(c).length, active: c.id === catSel, mood: route(c.image || `${PATH}/assets/moods/${{ handout: "taverne", rumor: "stadt", beast: "dungeon", world: "wildnis" }[c.kind]}.jpg`) }));
  const cur = cats.find((c) => c.id === catSel);
  const items = (cur ? lore.entries(cur) : pool.slice(0, 12)).filter((e) => matches(e.name, st.search)).map((e) => ({
    id: e.id, name: e.name, known: e.known, icon: ICON[e.cat.kind], catName: e.cat.name, rumor: e.cat.kind === "rumor",
    status: lore.RUMOR[e.status] || lore.RUMOR.unconfirmed, source: e.source,
    sub: e.known ? (e.source || plain(lore.entryText(e.entry)).slice(0, 90)) : t("OnlyHeard")
  }));
  let sel = null;
  if (st.mode === "read" && st.sel) {
    const e = pool.find((x) => x.id === st.sel);
    if (e && e.known) {
      const list = lore.pages(e.entry);
      const refs = [...referencedUuids(lore.entryText(e.entry))].map(fromUuidSafe).filter((d) => d && visibility(d) === "known");
      const sections = [];
      for (const [i, p] of list.entries()) {
        sections.push({ id: p.id, n: i + 1, name: p.name, image: p.type === "image",
          src: p.type === "image" ? p.src : "", caption: p.type === "image" ? (p.image?.caption || "") : "",
          html: p.type === "text" ? await enrich(p.text?.content ?? "") : "" });
      }
      sel = { id: e.id, name: e.name, catName: e.cat.name, kind: e.cat.kind, source: e.source, sections,
        multi: sections.length > 1, links: refs.map((d) => ({ name: d.name })) };
    }
  }
  return { tiles, items, sel, reading: !!sel, listHead: cur ? cur.name : t("RecentlyReleased"), search: st.search || "", hasFolder: !!getSetting("loreFolder") };
}

/* ---------------------------------------------------------------- admin */

async function moodImages() {
  const folder = getSetting("moodFolder");
  const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
  let files = [];
  if (folder) {
    try { files = (await FP.browse("data", folder)).files.filter((f) => /\.(jpe?g|png|webp)$/i.test(f)); } catch { files = []; }
  }
  if (!files.length) files = ["stadt", "wildnis", "dungeon", "taverne"].map((n) => `${PATH}/assets/moods/${n}.jpg`);
  const cur = getSetting("mood");
  return files.map((f) => ({ path: f, name: decodeURIComponent(f.split("/").pop().replace(/\.[^.]+$/, "")), active: f === cur }));
}

function folderOptions(selected) {
  const path = (f) => (f.folder ? `${path(f.folder)} › ` : "") + f.name;
  return game.folders.filter((f) => f.type === "JournalEntry").map((f) => ({ id: f.id, label: path(f), selected: f.id === selected })).sort((a, b) => a.label.localeCompare(b.label));
}

export async function admin(state) {
  const tab = state.admin?.tab || "general";
  const menu = getSetting("menu") || {};
  const chars = party.characters();
  return {
    tab, tabs: [["general", t("Admin.general")], ["start", t("Admin.start")], ["sources", t("Admin.sources")], ["visibility", t("Admin.visibility")], ["titles", t("Admin.titles")]].map(([k, l]) => ({ key: k, label: l, active: k === tab })),
    is: { general: tab === "general", start: tab === "start", sources: tab === "sources", visibility: tab === "visibility", titles: tab === "titles" },
    s: {
      campaignTitle: getSetting("campaignTitle") || "", titleUppercase: getSetting("titleUppercase") !== false, autoOpen: getSetting("autoOpen") !== false,
      nextSession: getSetting("nextSession") || "", ingameDate: getSetting("ingameDate") || "", calendarDate: calendarDate(), chronicleImageFolder: getSetting("chronicleImageFolder") || "", gmNoteImage: getSetting("gmNoteImage") || "", bylineGm: getSetting("bylineGm") ?? "", bylinePlayer: getSetting("bylinePlayer") || "", moodFolder: getSetting("moodFolder") || "",
      showOthers: getSetting("showOthers") || "all", so: { [getSetting("showOthers") || "all"]: true }, gmReadsPrivate: !!getSetting("gmReadsPrivate"), tiers: getSetting("renownTiers")
    },
    menu: PAGES.filter((p) => !p.gm && p.key !== "overview").map((p) => ({ key: p.key, label: p.label, on: menu[p.key] !== false })),
    chapters: chron.chapters().map((c) => ({ ...c, current: c.id === chron.currentChapter()?.id })),
    current: chron.currentChapter(),
    moods: tab === "start" ? await moodImages() : [],
    chronicleFolders: folderOptions(getSetting("chronicleFolder")), loreFolders: folderOptions(getSetting("loreFolder")),
    groups: game.actors.filter((a) => a.type === "group").map((a) => ({ uuid: a.uuid, name: a.name, selected: a.uuid === getSetting("groupActor") })),
    detect: [
      { ok: codex.codexActive(), label: `Campaign Codex ${game.modules.get("campaign-codex")?.version ?? ""}` },
      { ok: game.system.id === "dnd5e", label: `dnd5e ${game.system.version}` },
      { ok: !!game.dnd5e?.registry?.renown, label: "dnd5e-Ruf-Register" },
      { ok: !!game.modules.get("calendaria")?.active, label: t("CalendariaOptional") }
    ],
    chars: chars.map((a) => ({ id: a.id, name: a.name })),
    sources: [
      ...codex.entries("faction").map((j) => ({ value: j.name, label: `${j.name} (${t("Type.tag")})` })),
      ...codex.entries("npc").map((j) => ({ value: j.name, label: `${j.name} (${t("Type.npc")})` })),
      ...codex.entries("location").map((j) => ({ value: j.name, label: `${j.name} (${t("Type.location")})` }))
    ],
    awarded: chars.flatMap((a) => titlesApi.titles(a).map((t) => ({ ...t, actorId: a.id, who: a.name.split(" ")[0], kindLabel: t.kind === "official" ? game.i18n.localize("LP.TitleKind.official") : game.i18n.localize("LP.TitleKind.epithet") })))
  };
}

export const BUILDERS = { overview, group, chronicle, quests, people, places, factions, notes: notesPage, lore: lorePage, admin };
