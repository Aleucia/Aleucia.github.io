/**
 * Aleucia World Pages
 *
 * One generic list+detail page (world.html) for every entity table besides
 * characters (which keep their own dedicated pages) — locations,
 * organisations, npcs, quests, items, correspondence. Which table and,
 * optionally, which record to show come from the URL:
 * world.html?table=items or world.html?table=items&id=<id>. This avoids
 * ten near-duplicate HTML files for what's really one layout with a
 * per-table field list.
 *
 * List views get the same filter sidebar as assets.html (search plus
 * per-table facets from TABLE_FACETS, and tags), reusing its CSS.
 */

const TABLE_META = {
  locations: {
    label: "Locations",
    lead: "Lands, regions, and points of interest across Aleucia.",
    empty: "No locations recorded yet."
  },
  organisations: {
    label: "Factions",
    lead: "The powers that move in shadow and in light.",
    empty: "No factions recorded yet."
  },
  npcs: {
    label: "People",
    lead: "Notable figures your party has encountered.",
    empty: "No one recorded yet."
  },
  quests: {
    label: "Quests",
    lead: "Threads, deeds, and rumours across the world.",
    empty: "No quests recorded yet."
  },
  items: {
    label: "Items",
    lead: "Artefacts, treasures, and trade goods found across Aleucia.",
    empty: "No items recorded yet."
  },
  correspondence: {
    label: "Correspondence",
    lead: "Letters, notes, and rumours passed between the people of Aleucia.",
    empty: "No correspondence recorded yet."
  },
  recipes: {
    label: "Recipes",
    lead: "Crafting recipes recorded across Aleucia.",
    empty: "No recipes recorded yet."
  }
};

async function initWorldPage() {
  const params = new URLSearchParams(window.location.search);
  const table = params.get("table");
  const id = params.get("id");
  const meta = TABLE_META[table];

  // A bare world.html is The World's own page: a card per page inside it.
  if (!table) {
    renderWorldHub();
    return;
  }

  if (!meta) {
    document.getElementById("pageBody").appendChild(emptyState("Unknown section."));
    return;
  }

  // Correspondence has no list of its own here — it's browsed alongside
  // maps on assets.html, so old links to the list land there instead.
  if (table === "correspondence" && !id) {
    window.location.replace("assets.html");
    return;
  }

  if (id) {
    const backLink = document.getElementById("backLink");
    if (table === "correspondence") {
      backLink.href = "assets.html";
      backLink.textContent = "← Back to Assets";
    } else {
      backLink.href = "world.html?table=" + encodeURIComponent(table);
    }
    if (typeof applyBackLink === "function") applyBackLink();
    await renderDetail(table, id, meta);
  } else {
    const backLink = document.getElementById("backLink");
    const parent = worldTableParent(table);
    backLink.href = parent.href;
    backLink.textContent = "← Back to " + parent.label;
    if (typeof applyBackLink === "function") applyBackLink();
    await renderList(table, meta);
  }
}

// Which top-level section (see nav-menu.js's SITE_NAV) a table's list page
// sits under: items and recipes are Equipment, the rest are The World.
function worldTableParent(table) {
  if (table === "items" || table === "recipes") return { href: "equipment.html", label: "Equipment" };
  return { href: "world.html", label: "The World" };
}

function renderWorldHub() {
  document.title = "Aleucia — The World";
  document.getElementById("pageTitle").textContent = "The World";
  document.getElementById("pageLead").textContent = "Lands, powers, people and the threads that bind them.";
  if (typeof renderSiteHub === "function") renderSiteHub("world", document.getElementById("pageBody"));
}

// Sidebar filters for each table's list view. Each facet names the URL
// parameter that can preselect it (e.g. world.html?table=items&rarity=Rare)
// and pulls a string or string[] off a record; values that resolve to
// nothing are skipped, and a facet with no values at all isn't shown.
// Every table also gets name/summary search and a Tags facet.
const TABLE_FACETS = {
  locations: [
    { key: "type", label: "Type", value: function (r) { return r.locationType; }, format: capitalize },
    { key: "within", label: "Within", value: function (r, index) { return linkedName(r.parentLocation, index); } }
  ],
  npcs: [
    { key: "status", label: "Status", value: function (r) { return r.status; } },
    { key: "group", label: "Groups", value: function (r, index) { return linkNames(r.connectedGroups, index); } },
    { key: "quest", label: "Quests", value: function (r, index) { return linkNames(r.connectedQuests, index); } }
  ],
  quests: [
    { key: "status", label: "Status", value: function (r) { return r.status; } },
    { key: "group", label: "Groups", value: function (r, index) { return linkNames(r.connectedGroups, index); } },
    { key: "person", label: "People", value: function (r, index) { return linkNames(r.connectedPeople, index); } }
  ],
  items: [
    { key: "type", label: "Type", value: function (r) { return r.itemType; } },
    { key: "subtype", label: "Subtype", value: function (r) { return r.itemSubType; } },
    { key: "rarity", label: "Rarity", value: function (r) { return r.rarity; } },
    { key: "attunement", label: "Attunement", value: function (r) { return r.requiresAttunement ? "Required" : "Not required"; } }
  ],
  recipes: [
    { key: "tier", label: "Tier", value: function (r) { return r.craftingTier; } },
    { key: "rarity", label: "Rarity", value: function (r) { return r.rarity; } },
    { key: "crafter", label: "Crafter", value: function (r) { return r.crafter; } }
  ]
};

// Every exported note carries a Category/<Table> tag (it's how the exporter
// sorts notes into tables), so within one table's list it says nothing.
const TAG_FACET = {
  key: "tag",
  label: "Tags",
  value: function (r) { return (r.tags || []).filter(function (tag) { return tag.indexOf("Category/") !== 0; }); }
};

const worldListState = {
  table: null,
  records: [],
  index: new Map(),
  maps: [],
  facets: [],
  search: "",
  selected: {}
};

function tableFacets(table) {
  return (TABLE_FACETS[table] || []).concat([TAG_FACET]);
}

function facetValues(facet, record, index) {
  const value = facet.value(record, index);
  const values = Array.isArray(value) ? value : [value];
  return values.filter(function (v) { return v !== undefined && v !== null && v !== ""; }).map(String);
}

// Distinct values (with counts against the full, unfiltered list) for one
// facet, sorted alphabetically.
function facetOptions(records, facet, index) {
  const counts = new Map();
  records.forEach(function (record) {
    facetValues(facet, record, index).forEach(function (v) { counts.set(v, (counts.get(v) || 0) + 1); });
  });
  return Array.from(counts.keys())
    .sort(function (a, b) { return a.localeCompare(b); })
    .map(function (value) { return { value: value, count: counts.get(value) }; });
}

// A record passes when it matches the search text and, for every facet with
// something ticked, carries at least one of the ticked values.
function matchesWorldFilters(record, state) {
  if (state.search) {
    const haystack = ((record.name || "") + " " + (record.vaultName || "") + " " + (record.summary || "")).toLowerCase();
    if (haystack.indexOf(state.search) === -1) return false;
  }
  return state.facets.every(function (facet) {
    const selected = state.selected[facet.key];
    if (!selected || selected.size === 0) return true;
    return facetValues(facet, record, state.index).some(function (v) { return selected.has(v); });
  });
}

async function renderList(table, meta) {
  document.title = "Aleucia — " + meta.label;
  document.getElementById("pageTitle").textContent = meta.label;
  document.getElementById("pageLead").textContent = meta.lead;

  const [records, index, maps] = await Promise.all([
    ContentStore.getTable(table),
    ContentStore.getEntityIndex(),
    table === "locations" ? ContentStore.getMapIndex() : Promise.resolve([])
  ]);
  const body = document.getElementById("pageBody");

  // Recipe books are read and printed whole on books.html; the Recipes
  // page is where they live in the site's structure.
  if (table === "recipes") {
    const booksLink = document.createElement("a");
    booksLink.className = "section-link";
    booksLink.href = "books.html";
    booksLink.textContent = "Read the Recipe Books →";
    body.appendChild(booksLink);
  }

  if (!records || records.length === 0) {
    body.appendChild(emptyState(meta.empty + " Check back as the chronicle grows."));
    return;
  }

  const params = new URLSearchParams(window.location.search);
  worldListState.table = table;
  worldListState.records = records.slice().sort(function (a, b) { return (a.name || "").localeCompare(b.name || ""); });
  worldListState.index = index;
  worldListState.maps = maps;
  worldListState.search = "";
  worldListState.facets = tableFacets(table);
  worldListState.selected = {};
  worldListState.facets.forEach(function (facet) {
    worldListState.selected[facet.key] = new Set(params.getAll(facet.key));
  });

  document.querySelector(".page-content").classList.add("page-content--wide");

  const layout = document.createElement("div");
  layout.className = "assets-layout";

  const sidebar = document.createElement("aside");
  sidebar.className = "assets-sidebar";
  sidebar.appendChild(buildWorldSearchFilter(meta));
  worldListState.facets.forEach(function (facet) {
    const group = buildWorldCheckboxFilter(facet, facetOptions(worldListState.records, facet, index));
    if (group) sidebar.appendChild(group);
  });
  sidebar.appendChild(buildWorldClearButton());

  const results = document.createElement("div");
  results.className = "assets-results";

  const count = document.createElement("p");
  count.className = "filter-results-count";
  count.id = "worldResultsCount";
  results.appendChild(count);

  const grid = document.createElement("div");
  grid.className = "card-grid";
  grid.id = "worldGrid";
  results.appendChild(grid);

  const empty = emptyState("Nothing matches the selected filters.");
  empty.id = "worldEmptyState";
  empty.hidden = true;
  results.appendChild(empty);

  layout.appendChild(sidebar);
  layout.appendChild(results);
  body.appendChild(layout);

  renderWorldGrid();
}

function buildWorldSearchFilter(meta) {
  const wrap = document.createElement("div");
  wrap.className = "filter-group";

  const label = document.createElement("label");
  label.className = "filter-label";
  label.setAttribute("for", "worldSearchInput");
  label.textContent = "Search";
  wrap.appendChild(label);

  const input = document.createElement("input");
  input.type = "search";
  input.id = "worldSearchInput";
  input.className = "filter-search-input";
  input.placeholder = "Search " + meta.label.toLowerCase() + "…";
  input.addEventListener("input", function () {
    worldListState.search = input.value.trim().toLowerCase();
    renderWorldGrid();
  });
  wrap.appendChild(input);

  return wrap;
}

function buildWorldCheckboxFilter(facet, options) {
  if (!options.length) return null;
  const selectedSet = worldListState.selected[facet.key];

  const wrap = document.createElement("div");
  wrap.className = "filter-group";

  const list = document.createElement("div");
  list.className = "filter-checkbox-list";
  wrap.appendChild(buildCollapseToggle(facet.label, list));
  options.forEach(function (option) {
    const optionLabel = document.createElement("label");
    optionLabel.className = "filter-checkbox";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = option.value;
    input.checked = selectedSet.has(option.value);
    input.addEventListener("change", function () {
      if (input.checked) selectedSet.add(option.value);
      else selectedSet.delete(option.value);
      renderWorldGrid();
    });
    optionLabel.appendChild(input);

    const text = document.createElement("span");
    text.textContent = facet.format ? facet.format(option.value) : option.value;
    optionLabel.appendChild(text);

    const countTag = document.createElement("span");
    countTag.className = "filter-checkbox-count";
    countTag.textContent = "(" + option.count + ")";
    optionLabel.appendChild(countTag);

    list.appendChild(optionLabel);
  });
  wrap.appendChild(list);

  return wrap;
}

function buildWorldClearButton() {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "filter-clear-btn";
  btn.textContent = "Clear filters";
  btn.addEventListener("click", function () {
    worldListState.search = "";
    Object.keys(worldListState.selected).forEach(function (key) { worldListState.selected[key].clear(); });
    document.querySelectorAll(".assets-sidebar input").forEach(function (el) {
      if (el.type === "checkbox") el.checked = false;
      else el.value = "";
    });
    renderWorldGrid();
  });
  return btn;
}

function renderWorldGrid() {
  const state = worldListState;
  const grid = document.getElementById("worldGrid");
  const empty = document.getElementById("worldEmptyState");
  const count = document.getElementById("worldResultsCount");

  const filtered = state.records.filter(function (record) { return matchesWorldFilters(record, state); });
  count.textContent = filtered.length + " of " + state.records.length + " shown";

  grid.innerHTML = "";
  grid.hidden = filtered.length === 0;
  empty.hidden = filtered.length !== 0;

  filtered.forEach(function (record) {
    if (state.table === "locations") grid.appendChild(locationCard(record, state.index, state.maps));
    else if (state.table === "quests") grid.appendChild(questCard(record, state.index));
    else if (state.table === "organisations") grid.appendChild(organisationCard(record));
    else if (state.table === "items") grid.appendChild(itemCard(record));
    else if (state.table === "npcs") grid.appendChild(personCard(record));
    else grid.appendChild(recordCard(state.table, record));
  });
}

function recordCard(table, record) {
  const card = document.createElement("a");
  card.className = "card";
  card.href = ContentStore.detailHref(table, record.id);
  card.innerHTML =
    '<p class="card-title">' + escapeHtml(record.name) + "</p>" +
    '<p class="card-body">' + escapeHtml(cardSubtitle(table, record)) + "</p>";
  return card;
}

// Shared by location, item, and faction cards: a background-image thumbnail
// with just the name shown by default; hovering slides the name up and
// reveals a list of facts over a blurred, darkened copy of the same image
// (an overlay with a backdrop-filter blur sitting on top of the thumbnail,
// rather than a second blurred image).
function mediaCard(modifierClass, href, imageUrl, name, facts, emptyFactsText) {
  const card = document.createElement("a");
  card.className = "card " + modifierClass;
  card.href = href;

  const thumb = document.createElement("div");
  thumb.className = "card-thumb" + (imageUrl ? "" : " card-thumb--empty");
  if (imageUrl) thumb.style.backgroundImage = 'url("' + imageUrl + '")';
  card.appendChild(thumb);

  const overlay = document.createElement("div");
  overlay.className = "card-media-overlay";

  const title = document.createElement("p");
  title.className = "card-title";
  title.textContent = name;
  overlay.appendChild(title);

  const factsWrap = document.createElement("div");
  factsWrap.className = "card-media-facts";
  if (facts.length) {
    facts.forEach(function (pair) {
      const line = document.createElement("p");
      line.className = "card-media-fact";
      line.innerHTML = escapeHtml(pair[0]) + ": <strong>" + escapeHtml(pair[1]) + "</strong>";
      factsWrap.appendChild(line);
    });
  } else {
    const line = document.createElement("p");
    line.className = "card-media-fact";
    line.textContent = emptyFactsText;
    factsWrap.appendChild(line);
  }
  overlay.appendChild(factsWrap);

  card.appendChild(overlay);
  return card;
}

function locationCard(record, index, maps) {
  const mapMeta = findMapMeta(record, maps);
  // Cards show a small, cropped preview, so a compressed thumbFile (when the
  // export provides one) spares the list page from pulling every map's
  // full-resolution image — several MB apiece — just to paint a ~200px tile.
  const imageUrl = mapMeta ? encodeURI("data/" + (mapMeta.thumbFile || mapMeta.imageFile)) : null;
  return mediaCard(
    "card--location",
    ContentStore.detailHref("locations", record.id),
    imageUrl,
    record.name,
    locationFacts(record, index),
    record.summary || "No further details recorded."
  );
}

// An item card previews its image with just the name beneath it; hovering
// reveals the item's type and rarity, same as a location card's map preview.
function itemCard(record) {
  return mediaCard(
    "card--item",
    ContentStore.detailHref("items", record.id),
    (record.thumbFile || record.image) ? encodeURI("data/" + (record.thumbFile || record.image)) : null,
    record.name,
    itemFacts(record),
    record.summary || "No further details recorded."
  );
}

function itemFacts(record) {
  const facts = [];
  if (record.itemType && record.itemType.length) facts.push(["Type", record.itemType.join(", ")]);
  if (record.rarity) facts.push(["Rarity", record.rarity]);
  return facts;
}

// A faction card shows its symbol (record.image) as the background, its
// name always visible, and its type revealed on hover — same treatment as
// a location card's map thumbnail.
function organisationCard(record) {
  return mediaCard(
    "card--faction",
    ContentStore.detailHref("organisations", record.id),
    (record.thumbFile || record.image) ? encodeURI("data/" + (record.thumbFile || record.image)) : null,
    record.name,
    organisationFacts(record),
    record.summary || "No further details recorded."
  );
}

function organisationFacts(record) {
  const facts = [];
  if (record.organisationType) facts.push(["Type", capitalize(record.organisationType)]);
  return facts;
}

// A People-page (npcs table) card: portrait, name and occupation, with
// species/gender/age revealed on hover or tap (see person-card.js).
function personCard(record) {
  return buildPersonCard({
    href: ContentStore.detailHref("npcs", record.id),
    image: (record.thumbFile || record.image) ? "data/" + (record.thumbFile || record.image) : null,
    name: record.name,
    species: record.race || record.species,
    gender: record.gender,
    age: record.age,
    occupation: record.occupation,
    summary: record.summary,
    deceased: isDeceased(record.status),
    status: record.status
  });
}

// A quest card paints the quest's own image behind its name. Unlike other
// media cards, the quest giver and status stay visible instead of revealing
// on hover (see .card--quest in style.css).
function questCard(record, index) {
  return mediaCard(
    "card--quest",
    ContentStore.detailHref("quests", record.id),
    (record.thumbFile || record.image) ? encodeURI("data/" + (record.thumbFile || record.image)) : null,
    record.name,
    questFacts(record, index),
    ""
  );
}

function questFacts(record, index) {
  return [
    ["Quest Giver", linkedName(record.questGiver, index) || linkText(record.contact) || "Unknown"],
    ["Status", record.status || "Unknown"]
  ];
}

function cardSubtitle(table, record) {
  if (table === "locations") return record.locationType ? capitalize(record.locationType) : record.summary || "";
  if (table === "items") return record.rarity || record.summary || "";
  if (table === "correspondence") return record.correspondenceType || record.summary || "";
  if (table === "recipes") return record.craftingTier || record.rarity || "";
  if (table === "quests") return record.status || coinsInText(record.summary) || "";
  return coinsInText(record.summary) || "";
}

async function renderDetail(table, id, meta) {
  const records = await ContentStore.getTable(table);
  const matches = ContentStore.findRecords(records, id);
  const record = matches.length === 1 ? matches[0] : null;
  const body = document.getElementById("pageBody");

  // Two notes sharing a short id: let the reader pick rather than guess.
  if (matches.length > 1) {
    document.title = "Aleucia — " + meta.label;
    document.getElementById("pageTitle").textContent = meta.label;
    document.getElementById("pageLead").textContent = "";
    body.appendChild(emptyState("More than one entry matches this link:"));
    const list = document.createElement("div");
    list.className = "tag-list";
    matches.forEach(function (r) {
      const a = document.createElement("a");
      a.className = "tag";
      a.href = "world.html?table=" + encodeURIComponent(table) + "&id=" + encodeURIComponent(r.id);
      a.textContent = r.name + " (" + r.id + ")";
      list.appendChild(a);
    });
    body.appendChild(list);
    return;
  }

  // An old full-id link: show the tidy short-id URL in the address bar,
  // when that short id names only this record.
  if (record && id !== ContentStore.shortId(record.id) &&
      ContentStore.findRecords(records, ContentStore.shortId(record.id)).length === 1 &&
      window.history && typeof window.history.replaceState === "function") {
    const url = new URL(window.location.href);
    url.searchParams.set("id", ContentStore.shortId(record.id));
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }

  if (!record) {
    document.title = "Aleucia — " + meta.label;
    document.getElementById("pageTitle").textContent = meta.label;
    document.getElementById("pageLead").textContent = "";
    body.appendChild(emptyState("This entry could not be found."));
    return;
  }

  document.title = "Aleucia — " + record.name;
  document.getElementById("pageTitle").textContent = record.name;
  const lead = document.getElementById("pageLead");
  lead.textContent = "";
  detailBreadcrumb(table, record, meta).forEach(function (crumb, i) {
    if (i) lead.appendChild(document.createTextNode(" \u203A "));
    const a = document.createElement("a");
    a.className = "page-lead__crumb";
    a.href = crumb.href;
    a.textContent = crumb.label;
    lead.appendChild(a);
  });

  const index = await ContentStore.getEntityIndex();

  // A quest is a poster pinned to the guild board: its title, image and
  // summary live on the poster itself instead of the usual header layout.
  if (table === "quests") {
    document.getElementById("pageTitle").classList.add("visually-hidden");
    body.appendChild(questPoster(record, index));
    // A quest that's still open can be printed and pinned up at the table.
    if (!questOutcome(record.status)) {
      document.body.classList.add("quest-printable");
      body.appendChild(questPrintBar());
    }
  } else if (record.image && !isPlaceholderImage(record.image) &&
             (table !== "items" || itemHasBanner(record))) {
    const img = document.createElement("img");
    img.className = "entry-portrait" +
      (table === "npcs" && isDeceased(record.status) ? " entry-portrait--deceased" : "");
    img.src = "data/" + record.image;
    img.alt = record.name;
    body.appendChild(img);
  }

  if (record.summary && table !== "quests") {
    body.appendChild(entrySummary(record.summary));
  }

  await renderEntityFields(table, record, index, body);

  if (table === "items") renderItemNeighbours(record, records, body);

  if (["npcs", "organisations", "locations", "quests", "items"].indexOf(table) !== -1) {
    await renderAppearances(record, body);
  }

  if (["npcs", "organisations", "locations"].indexOf(table) !== -1) {
    body.appendChild(sectionHeading("Relationships"));
    const graphContainer = document.createElement("div");
    body.appendChild(graphContainer);
    // People and groups only, as on a character's Relationships page.
    await renderRelationshipGraph(graphContainer, record.id, record.name, {
      tables: RELATIONSHIP_GRAPH_PEOPLE_TABLES
    });
  }

  if (body.children.length === 0) {
    body.appendChild(emptyState("No further details recorded yet."));
  }
}

async function renderEntityFields(table, record, index, body) {
  if (table === "locations") await renderLocationFields(record, index, body);
  if (table === "items") {
    renderItemFields(record, index, body);
    await renderItemSources(record, index, body);
  }
  if (table === "correspondence") renderCorrespondenceFields(record, index, body);
  if (table === "recipes") renderRecipeFields(record, index, body);
  if (table === "quests") renderQuestFields(record, index, body);
  if (table === "npcs") await renderNpcFields(record, index, body);
  if (table === "organisations") appendFacts(body, organisationFacts(record));

  const tags = visibleTags(record.tags);
  if (tags.length) {
    body.appendChild(sectionHeading("Tags"));
    body.appendChild(tagList(tags));
  }
}

// Every exported note carries a Category/<Table> tag, which is how the
// exporter files it — it means nothing to a reader of the page itself.
function visibleTags(tags) {
  return (tags || []).filter(function (tag) { return String(tag).indexOf("Category/") !== 0; });
}

// The vault's templates point a new note at a stock picture
// (z_assets/Template_Item_Placeholder.jpg and friends) until real art is
// added. On a detail page that reads as the wrong picture, so it's skipped.
function isPlaceholderImage(path) {
  return /(^|\/)Template_[^/]*Placeholder[^/]*$/i.test(path || "");
}

// The detail page's lead line: the list it sits in, then — for items — its
// type and subtype, each a link to that list filtered down to it.
function detailBreadcrumb(table, record, meta) {
  const listHref = "world.html?table=" + encodeURIComponent(table);
  const crumbs = [{ label: meta.label, href: table === "correspondence" ? "assets.html" : listHref }];
  if (table === "items") {
    const type = (record.itemType || [])[0];
    const subtype = (record.itemSubType || [])[0];
    if (type) crumbs.push({ label: type, href: listHref + "&type=" + encodeURIComponent(type) });
    if (subtype) crumbs.push({ label: subtype, href: listHref + "&subtype=" + encodeURIComponent(subtype) });
  }
  return crumbs;
}

async function renderLocationFields(record, index, body) {
  appendFacts(body, locationFacts(record, index));
  await renderLocationMap(record, index, body);
}

function locationFacts(record, index) {
  const facts = [];
  if (record.locationType) facts.push(["Type", capitalize(record.locationType)]);
  if (linkedName(record.parentLocation, index)) facts.push(["Within", linkedName(record.parentLocation, index)]);
  if (linkedName(record.owner, index)) facts.push(["Owner", linkedName(record.owner, index)]);
  return facts;
}

// The exporter's mapId field is the intended join to data/maps/index.json,
// but not every export populates it yet. A map's own id is always its
// source location's fileToSlug basename (see maps-exporter.ts), which is
// also always a location's own id's last path segment — so falling back to
// that keeps the map showing up even before mapId is wired up on the vault
// side, and costs nothing when mapId is already present.
function findMapMeta(record, maps) {
  if (!maps || maps.length === 0) return null;
  const fallbackId = (record.id || "").split("/").pop();
  return maps.find(function (m) { return m.id === record.mapId; }) ||
    maps.find(function (m) { return m.id === fallbackId; }) ||
    null;
}

async function renderLocationMap(record, index, body) {
  const maps = await ContentStore.getMapIndex();
  const mapMeta = findMapMeta(record, maps);

  const map = await ContentStore.getMap(mapMeta.id);
  if (!map) return;

  body.appendChild(sectionHeading("Map"));

  const container = document.createElement("div");
  container.className = "map-container map-container--embedded";
  body.appendChild(container);

  // renderMap depends on Leaflet loading from its CDN (see map-render.js's
  // loadLeaflet). It isn't awaited: a slow or blocked request there shouldn't
  // hold up the rest of this page (tags, relationships, etc. below have
  // nothing to do with maps), so the map fills its slot when Leaflet arrives.
  const showMap = function () { renderMap(container, map, index); };
  const mapFailed = function (err) {
    console.warn("Aleucia: could not render the inline map.", err);
    const note = emptyState("The map could not be loaded.");
    container.replaceWith(note);
  };
  if (typeof loadLeaflet === "function") {
    loadLeaflet().then(showMap).catch(mapFailed);
  } else {
    try { showMap(); } catch (err) { mapFailed(err); }
  }

  const link = document.createElement("a");
  link.className = "map-container__expand";
  link.href = "map.html?id=" + encodeURIComponent(mapMeta.id);
  link.textContent = "Open full-screen map ↗";
  body.appendChild(link);
}

// "Where to find it": every note whose relationships point at this item
// (an "owns" edge today — a party member carrying it, or a shop, tavern,
// person or group listed as owning it), grouped by what kind of note it is.
const ITEM_SOURCE_GROUPS = [
  { table: "locations", label: "Found at" },
  { table: "organisations", label: "Held by groups" },
  { table: "npcs", label: "Held by" },
  { table: "characters", label: "Carried by the party" }
];

function itemSources(itemId, edges, index) {
  const seen = new Set();
  const byTable = {};
  (edges || []).forEach(function (edge) {
    if (edge.object !== itemId || seen.has(edge.subject)) return;
    const entry = index.get(edge.subject);
    const href = entry && ContentStore.getEntityHref(edge.subject, index);
    if (!href) return;
    seen.add(edge.subject);
    (byTable[entry.table] = byTable[entry.table] || []).push(href);
  });
  return ITEM_SOURCE_GROUPS
    .filter(function (group) { return byTable[group.table]; })
    .map(function (group) {
      const entries = byTable[group.table].sort(function (a, b) { return a.label.localeCompare(b.label); });
      return { label: group.label, entries: entries };
    });
}

async function renderItemSources(record, index, body) {
  const groups = itemSources(record.id, await ContentStore.getTable("relationships"), index);
  if (!groups.length) return;
  body.appendChild(sectionHeading("Where to find it"));
  groups.forEach(function (group) {
    const label = document.createElement("p");
    label.className = "item-sources__label";
    label.textContent = group.label;
    body.appendChild(label);
    body.appendChild(linkedTagList(group.entries));
  });
}

// Up to RELATED_ITEM_LIMIT other items like this one: same subtype first,
// then same type, each tier in name order.
const RELATED_ITEM_LIMIT = 4;

function relatedItems(record, records) {
  const types = record.itemType || [];
  const subtypes = record.itemSubType || [];
  const shares = function (a, b) { return (a || []).some(function (v) { return b.indexOf(v) !== -1; }); };
  const byName = function (a, b) { return (a.name || "").localeCompare(b.name || ""); };
  const others = (records || []).filter(function (r) { return r.id !== record.id; });
  const sameSubtype = others.filter(function (r) { return shares(r.itemSubType, subtypes); }).sort(byName);
  const sameType = others
    .filter(function (r) { return sameSubtype.indexOf(r) === -1 && shares(r.itemType, types); })
    .sort(byName);
  return sameSubtype.concat(sameType).slice(0, RELATED_ITEM_LIMIT);
}

// The items either side of this one in the items list's own (name) order,
// so a reader can page through without going back to the list.
function itemNeighbours(record, records) {
  const sorted = (records || []).slice().sort(function (a, b) { return (a.name || "").localeCompare(b.name || ""); });
  const i = sorted.findIndex(function (r) { return r.id === record.id; });
  if (i === -1) return { prev: null, next: null };
  return { prev: sorted[i - 1] || null, next: sorted[i + 1] || null };
}

function renderItemNeighbours(record, records, body) {
  const related = relatedItems(record, records);
  if (related.length) {
    body.appendChild(sectionHeading("Related items"));
    const grid = document.createElement("div");
    grid.className = "card-grid card-grid--related";
    related.forEach(function (r) { grid.appendChild(itemCard(r)); });
    body.appendChild(grid);
  }

  const near = itemNeighbours(record, records);
  if (!near.prev && !near.next) return;
  const nav = document.createElement("nav");
  nav.className = "item-pager";
  nav.setAttribute("aria-label", "Browse items");
  [["prev", "\u2190 ", ""], ["next", "", " \u2192"]].forEach(function (spec) {
    const target = near[spec[0]];
    if (!target) {
      nav.appendChild(document.createElement("span"));
      return;
    }
    const a = document.createElement("a");
    a.className = "item-pager__link item-pager__link--" + spec[0];
    a.href = ContentStore.detailHref("items", target.id);
    a.setAttribute("rel", spec[0]);
    const hint = document.createElement("span");
    hint.className = "item-pager__hint";
    hint.textContent = spec[0] === "prev" ? "Previous" : "Next";
    const name = document.createElement("span");
    name.className = "item-pager__name";
    name.textContent = spec[1] + target.name + spec[2];
    a.appendChild(hint);
    a.appendChild(name);
    nav.appendChild(a);
  });
  body.appendChild(nav);
}

// "Appears in": the played sessions whose write-up links to this note (a
// session's `mentions`, see data-schema.json), oldest first. A Planned
// session is the GM's prep, so it never counts — same rule as the journal.
function sessionOrder(session) {
  if (typeof session.sessionNumber === "number") return session.sessionNumber;
  const match = /^\s*session\s*(\d+)/i.exec(session.name || "");
  return match ? Number(match[1]) : Infinity;
}

function sessionsMentioning(id, sessions) {
  return (sessions || [])
    .filter(function (s) { return s.status !== "Planned" && (s.mentions || []).indexOf(id) !== -1; })
    .map(function (s, i) { return { session: s, order: sessionOrder(s), i: i }; })
    .sort(function (a, b) { return a.order - b.order || a.i - b.i; })
    .map(function (entry) { return entry.session; });
}

async function renderAppearances(record, body) {
  const sessions = sessionsMentioning(record.id, await ContentStore.getTable("sessions"));
  if (!sessions.length) return;
  body.appendChild(sectionHeading("Appears in"));
  body.appendChild(linkedTagList(sessions.map(function (s) {
    return { url: "session.html?id=" + encodeURIComponent(s.id), label: s.name };
  })));
}

// One link per value to the items list with that facet ticked (the facet
// keys are TABLE_FACETS.items'), e.g. world.html?table=items&subtype=Drink.
function itemFilterLinks(facetKey, values) {
  return values.map(function (value) {
    return {
      label: String(value),
      href: "world.html?table=items&" + facetKey + "=" + encodeURIComponent(value)
    };
  });
}

// Artifacts and Rare-or-better items keep the full-width banner above their
// stat card; everyday gear shows its picture small, beside the stats.
const BANNER_RARITIES = ["rare", "very rare", "legendary", "artifact"];

function itemHasBanner(record) {
  if ((record.itemType || []).indexOf("Artifact") !== -1) return true;
  return BANNER_RARITIES.indexOf(String(record.rarity || "").trim().toLowerCase()) !== -1;
}

function itemStatList(facts) {
  const list = document.createElement("dl");
  list.className = "item-stats";
  facts.forEach(function (pair) {
    const row = document.createElement("div");
    row.className = "item-stats__row";
    const dt = document.createElement("dt");
    dt.textContent = pair[0];
    const dd = document.createElement("dd");
    // A value is plain text, or a list of {label, href} links to the items
    // list filtered down to that value.
    if (Array.isArray(pair[1])) {
      pair[1].forEach(function (entry, i) {
        if (i) dd.appendChild(document.createTextNode(", "));
        const a = document.createElement("a");
        a.className = "item-stats__link";
        a.href = entry.href;
        a.textContent = entry.label;
        dd.appendChild(a);
      });
    } else {
      dd.textContent = String(pair[1]);
    }
    row.appendChild(dt);
    row.appendChild(dd);
    list.appendChild(row);
  });
  return list;
}

function renderItemFields(record, index, body) {
  const facts = [];
  if (record.itemType && record.itemType.length) facts.push(["Type", itemFilterLinks("type", record.itemType)]);
  if (record.itemSubType && record.itemSubType.length) facts.push(["Subtype", itemFilterLinks("subtype", record.itemSubType)]);
  if (record.rarity) facts.push(["Rarity", itemFilterLinks("rarity", [record.rarity])]);
  if (record.cost != null && record.cost !== "") facts.push(["Cost", formatCoins(record.cost)]);
  if (record.weight != null && record.weight !== "") facts.push(["Weight", formatWeight(record.weight)]);
  if (record.requiresAttunement) facts.push(["Attunement", itemFilterLinks("attunement", ["Required"])]);
  if (record.cursed) facts.push(["Cursed", "Yes"]);

  // A stat card: the item's own picture (when it has one and it isn't
  // already the banner above) beside its stats and description.
  const card = document.createElement("div");
  card.className = "item-card";
  const showImage = record.image && !isPlaceholderImage(record.image) && !itemHasBanner(record);
  if (showImage) {
    const img = document.createElement("img");
    img.className = "item-card__image";
    img.src = "data/" + record.image;
    img.alt = record.name || "";
    card.appendChild(img);
  } else {
    card.classList.add("item-card--no-image");
  }

  const details = document.createElement("div");
  details.className = "item-card__details";
  if (facts.length) details.appendChild(itemStatList(facts));

  // The note's own "# Description" section (damage/properties lines, lore),
  // line breaks kept — see data-schema.json's items.body.
  // Always shown, so an item still waiting on its write-up reads as
  // unfinished rather than as a broken page.
  const heading = document.createElement("h3");
  heading.className = "item-card__heading";
  heading.textContent = "Description";
  details.appendChild(heading);
  const text = itemBodyText(record);
  const description = document.createElement("p");
  description.className = "item-description";
  if (text) {
    description.textContent = coinsInText(text);
  } else {
    description.classList.add("item-description--empty");
    description.textContent = "No description yet.";
  }
  details.appendChild(description);
  card.appendChild(details);
  body.appendChild(card);

  if ((record.itemType || []).indexOf("Recipe Book") !== -1) appendBookLink(record, body);
}

// "1 lb", "2.5 lb" — the vault stores weight as a bare number of pounds.
function formatWeight(weight) {
  const n = Number(weight);
  if (!isFinite(n)) return String(weight);
  return n + " lb";
}

// An item note's description often repeats its frontmatter as bullet lines
// ("- Cost: 4 cp", "- Weight: 6.0 lbs."). Those already show as chips above,
// so they're dropped here, along with any blank lines they leave behind.
const ITEM_BODY_FIELDS = {
  cost: function (r) { return r.cost != null && r.cost !== ""; },
  weight: function (r) { return r.weight != null && r.weight !== ""; },
  rarity: function (r) { return !!r.rarity; }
};

function itemBodyText(record) {
  if (!record.body) return "";
  return String(record.body)
    .split("\n")
    .filter(function (line) {
      const m = /^\s*[-*]\s*([A-Za-z]+)\s*:/.exec(line);
      const field = m && ITEM_BODY_FIELDS[m[1].toLowerCase()];
      return !(field && field(record));
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// A recipe book's item record shares its id with its data/books.json entry
// (see data-schema.json's "books" table), where the whole book can be read
// and printed. The link only appears once that entry is confirmed, since an
// older export may not include books yet.
function appendBookLink(record, body) {
  const link = document.createElement("a");
  link.className = "book-read-link";
  link.href = "books.html?book=" + encodeURIComponent(record.id);
  link.textContent = "Read and print this book \u2192";
  return ContentStore.getTable("books").then(function (books) {
    if ((books || []).some(function (b) { return b.id === record.id; })) body.appendChild(link);
  });
}

// A Category/Correspondence note (see data-schema.json's "correspondence"
// table): sender/recipient are stored directly as link fields on the record
// itself (the vault's own Sender/Recipient frontmatter), unlike item
// ownership which only ever exists as a relationships edge.
function renderCorrespondenceFields(record, index, body) {
  // record.summary (rendered above by renderDetail, same as every other
  // table) is a short excerpt for card subtitles — record.body is the
  // letter's complete text, rendered as a page of parchment rather than the
  // site's usual panels, since this is the letter itself, not a UI blurb
  // about it.
  if (hasForeignScript(record.language) && (record.body || record.original)) {
    body.appendChild(foreignLetter(record.body, record.original, record.language));
  } else if (record.body) {
    body.appendChild(letterParchment(record.body));
  }

  const facts = [];
  if (record.correspondenceType) facts.push(["Type", record.correspondenceType]);
  if (hasForeignScript(record.language)) facts.push(["Language", LanguageScripts.languageLabel(record.language)]);
  if (record.dateSent) facts.push(["Sent", record.dateSent]);
  if (record.dateReceived) facts.push(["Received", record.dateReceived]);
  appendFacts(body, facts);

  const senders = entityHrefs(record.sender, index);
  if (senders.length) {
    body.appendChild(sectionHeading("Sender"));
    body.appendChild(linkedTagList(senders));
  }

  const recipients = entityHrefs(record.recipient, index);
  if (recipients.length) {
    body.appendChild(sectionHeading("Recipient"));
    body.appendChild(linkedTagList(recipients));
  }

  const quests = linkNames(record.connectedQuests, index);
  if (quests.length) {
    body.appendChild(sectionHeading("Connected Quests"));
    body.appendChild(tagList(quests));
  }

  const groups = linkNames(record.connectedGroups, index);
  if (groups.length) {
    body.appendChild(sectionHeading("Connected Groups"));
    body.appendChild(tagList(groups));
  }
}

// A Category/Recipe note (see data-schema.json's "recipes" table) is its own
// entity, distinct from the item(s) it produces — checked against a real
// vault note ("Recipe - Ale mug.md"), which has no Item_Crafting fileClass
// involved at all.
function renderRecipeFields(record, index, body) {
  const facts = [];
  if (record.rarity) facts.push(["Rarity", record.rarity]);
  if (record.crafter && record.crafter.length) facts.push(["Crafter", record.crafter.join(", ")]);
  if (record.craftingTier) facts.push(["Tier", record.craftingTier]);
  if (record.craftingTools && record.craftingTools.length) facts.push(["Tools", record.craftingTools.join(", ")]);
  if (record.craftingTime !== undefined) facts.push(["Time", record.craftingTime + " days"]);
  if (record.baseSuccess !== undefined) facts.push(["Base Success", record.baseSuccess + "%"]);
  appendFacts(body, facts);

  body.appendChild(sectionHeading("Ingredients"));
  const ingredients = record.ingredients || [];
  if (ingredients.length === 0) {
    body.appendChild(emptyState("No ingredients recorded yet."));
  } else {
    renderLinkedItemCards(ingredients, index, body, { showRequired: true });
  }

  const output = record.output || [];
  if (output.length) {
    body.appendChild(sectionHeading("Produces"));
    renderLinkedItemCards(output, index, body, { showRequired: false });
  }

  const groups = linkNames(record.connectedGroups, index);
  if (groups.length) {
    body.appendChild(sectionHeading("Connected Groups"));
    body.appendChild(tagList(groups));
  }
}

// Shared by the recipes table's ingredients/output lists: each entry names
// another item plus an optional qty (and, for ingredients, a
// required/optional flag). An ingredient that isn't a published item has
// only a name, and shows as a plain (unlinked) card.
function renderLinkedItemCards(entries, index, body, opts) {
  opts = opts || {};
  const grid = document.createElement("div");
  grid.className = "card-grid";
  entries.forEach(function (entry) {
    const info = index.get(entry.item);
    const card = document.createElement(info ? "a" : "div");
    card.className = "card";
    if (info) card.href = ContentStore.detailHref("items", entry.item);
    const name = info ? info.name : entry.name || "Unknown item";
    const parts = [];
    if (entry.qty) parts.push(entry.qty + "x");
    if (opts.showRequired) parts.push(entry.required ? "Required" : "Optional");
    card.innerHTML = '<p class="card-title">' + escapeHtml(name) + '</p><p class="card-body">' + escapeHtml(parts.join(" ")) + "</p>";
    grid.appendChild(card);
  });
  body.appendChild(grid);
}

// The poster (questPoster) already carries the giver, status, reward and
// location, so the fields below it are just who and what else is involved.
function renderQuestFields(record, index, body) {
  const people = linkNames(record.connectedPeople, index);
  if (people.length) {
    body.appendChild(sectionHeading("Connected People"));
    body.appendChild(tagList(people));
  }

  const groups = linkNames(record.connectedGroups, index);
  if (groups.length) {
    body.appendChild(sectionHeading("Connected Groups"));
    body.appendChild(tagList(groups));
  }
}

// Statuses that mean the person is no longer alive: shown as a muted
// badge, with their portrait and list card faded.
const DECEASED_STATUSES = ["dead", "deceased", "killed", "slain", "departed"];

function isDeceased(status) {
  return DECEASED_STATUSES.indexOf(String(status || "").trim().toLowerCase()) !== -1;
}

function statusBadge(status) {
  const badge = document.createElement("span");
  badge.className = "status-badge" + (isDeceased(status) ? " status-badge--deceased" : "");
  badge.textContent = (isDeceased(status) ? "\u2020 " : "") + status;
  return badge;
}

// Linked notes as clickable tags; any that the site has no page for still
// show, as plain tags, rather than silently vanishing.
function linkedOrPlainTags(ids, index) {
  const wrap = document.createElement("div");
  wrap.className = "tag-list";
  (ids || []).forEach(function (id) {
    const href = ContentStore.getEntityHref(id, index);
    const name = linkedName(id, index);
    if (!href && !name) return;
    const tag = document.createElement(href ? "a" : "span");
    tag.className = "tag";
    if (href) tag.href = href.url;
    tag.textContent = href ? href.label : name;
    wrap.appendChild(tag);
  });
  return wrap;
}

async function renderNpcFields(record, index, body) {
  if (record.status) {
    const row = document.createElement("div");
    row.className = "stat-row";
    row.appendChild(statusBadge(record.status));
    body.appendChild(row);
  }

  if (record.aliases && record.aliases.length) {
    body.appendChild(sectionHeading("Also Known As"));
    body.appendChild(tagList(record.aliases));
  }

  const quests = linkedOrPlainTags(record.connectedQuests, index);
  if (quests.children.length) {
    body.appendChild(sectionHeading("Connected Quests"));
    body.appendChild(quests);
  }

  const groups = linkedOrPlainTags(record.connectedGroups, index);
  if (groups.children.length) {
    body.appendChild(sectionHeading("Connected Groups"));
    body.appendChild(groups);
  }

  await renderNpcWhereabouts(record, index, body);
}

// "Where to find them": the places and groups a person's own relationships
// tie them to — located-in (lives or stays there) and works-at.
const NPC_WHEREABOUTS_TYPES = [
  { type: "located-in", label: "Found at" },
  { type: "works-at", label: "Works at" }
];

function npcWhereabouts(personId, edges, index) {
  return NPC_WHEREABOUTS_TYPES.map(function (kind) {
    const seen = new Set();
    const entries = (edges || [])
      .filter(function (e) { return e.subject === personId && e.type === kind.type; })
      .map(function (e) {
        if (seen.has(e.object)) return null;
        seen.add(e.object);
        return ContentStore.getEntityHref(e.object, index);
      })
      .filter(Boolean)
      .sort(function (a, b) { return a.label.localeCompare(b.label); });
    return { label: kind.label, entries: entries };
  }).filter(function (group) { return group.entries.length; });
}

async function renderNpcWhereabouts(record, index, body) {
  const groups = npcWhereabouts(record.id, await ContentStore.getTable("relationships"), index);
  if (!groups.length) return;
  body.appendChild(sectionHeading("Where to find them"));
  groups.forEach(function (group) {
    const label = document.createElement("p");
    label.className = "item-sources__label";
    label.textContent = group.label;
    body.appendChild(label);
    body.appendChild(linkedTagList(group.entries));
  });
}

function linkedName(id, index) {
  const entry = id && index.get(id);
  return entry ? entry.name : undefined;
}

function linkNames(ids, index) {
  return (ids || []).map(function (id) { return linkedName(id, index); }).filter(Boolean);
}

// Sender/recipient (see renderCorrespondenceFields) point at whichever
// nameable table the letter's writer picked, so ContentStore.getEntityHref
// -- already used for map popups and the relationship graph -- resolves
// each id to its actual page rather than just a display name; an id with
// no matching page (getEntityHref returns undefined) is dropped, same as
// an unresolved linkNames() entry.
function entityHrefs(ids, index) {
  return (ids || []).map(function (id) { return ContentStore.getEntityHref(id, index); }).filter(Boolean);
}

// The vault stores every price as decimal gold: whole number = gp, tenths =
// sp, hundredths = cp (0.15 = 1 sp 5 cp). The site shows the actual coins
// instead, e.g. formatCoins(2.35) === "2 gp 3 sp 5 cp".
function formatCoins(gp) {
  const n = Number(gp);
  if (gp == null || gp === "" || !isFinite(n)) return gp == null ? "" : String(gp);
  let cp = Math.round(Math.abs(n) * 100);
  if (cp === 0) return "0 gp";
  const g = Math.floor(cp / 100);
  const s = Math.floor((cp % 100) / 10);
  const c = cp % 10;
  const parts = [];
  if (g) parts.push(g.toLocaleString("en-US") + " gp");
  if (s) parts.push(s + " sp");
  if (c) parts.push(c + " cp");
  return (n < 0 ? "-" : "") + parts.join(" ");
}

// Rewrites decimal gold amounts in free text ("Cost: 0.15 gp") into coins
// ("Cost: 1 sp 5 cp"). Whole-gold amounts such as "1,500 gp" are left as
// written.
function coinsInText(text) {
  if (!text) return text;
  return String(text).replace(/\b(\d[\d,]*\.\d+)\s?gp\b/g, function (match, amount) {
    return formatCoins(amount.replace(/,/g, ""));
  });
}

function appendFacts(body, facts) {
  if (!facts.length) return;
  const row = document.createElement("div");
  row.className = "stat-row";
  facts.forEach(function (pair) {
    const chip = document.createElement("span");
    chip.className = "stat-chip";
    chip.innerHTML = escapeHtml(pair[0]) + ": <strong>" + escapeHtml(String(pair[1])) + "</strong>";
    row.appendChild(chip);
  });
  body.appendChild(row);
}

function entrySummary(text) {
  const p = document.createElement("p");
  p.className = "entry-summary";
  p.textContent = coinsInText(text);
  return p;
}

// A correspondence record's full letter text (see SCHEMA.md), rendered as a
// page of parchment rather than the plain italic blurb every table's
// .summary gets.
function letterParchment(text) {
  const wrap = document.createElement("div");
  wrap.className = "letter-parchment";
  const p = document.createElement("p");
  p.className = "letter-parchment__text";
  p.textContent = text;
  wrap.appendChild(p);
  return wrap;
}

// A letter written in another language (its note's `Language`, see
// assets/js/languages.js): the parchment shows the original (the note's
// "Content - Original", or the English written out in the script when there
// is none) in that language's font, and a reader whose character knows the
// language can switch to the English (`body`). It starts on the original,
// so nobody glimpses the English while the character's languages load.
function hasForeignScript(language) {
  return typeof LanguageScripts !== "undefined" && !LanguageScripts.isPlain(language);
}

function foreignLetter(text, original, language) {
  const wrap = document.createElement("div");
  wrap.className = "foreign-letter";
  const originalText = LanguageScripts.encode(original || text, language);
  const english = text || original;
  const parchment = letterParchment(english);
  const p = parchment.querySelector(".letter-parchment__text");
  const script = LanguageScripts.ensureFont(language);
  const hand = "'Petit Formal Script', 'IM Fell English', cursive, serif";

  function show(view) {
    const showOriginal = view !== "translation";
    p.textContent = showOriginal ? originalText : english;
    p.classList.toggle("in-script", showOriginal);
    p.style.fontFamily = showOriginal ? LanguageScripts.fontFamily(language, hand) : "";
    p.style.setProperty("--script-scale", showOriginal && script ? script.scale : 1);
    if (showOriginal) p.setAttribute("aria-label", "A letter written in " + LanguageScripts.languageLabel(language));
    else p.removeAttribute("aria-label");
  }
  show("original");
  wrap.appendChild(parchment);

  LanguageScripts.readerLanguages().then(function (known) {
    wrap.insertBefore(LanguageScripts.languageBar(language, known, show), parchment);
  });
  return wrap;
}

// Same visual tag as tagList(), but each entry ({url, label} from
// ContentStore.getEntityHref) links to the referenced entity's page.
function linkedTagList(entries) {
  const wrap = document.createElement("div");
  wrap.className = "tag-list";
  entries.forEach(function (entry) {
    const tag = document.createElement("a");
    tag.className = "tag";
    tag.href = entry.url;
    tag.textContent = entry.label;
    wrap.appendChild(tag);
  });
  return wrap;
}

document.addEventListener("DOMContentLoaded", initWorldPage);
