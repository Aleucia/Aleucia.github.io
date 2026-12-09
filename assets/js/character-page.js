/**
 * Aleucia Character Page Renderer
 *
 * character.html is one generic page for every roster character, mirroring
 * how world.html already handles every other entity table via ?table=&id=
 * instead of a file per record:
 *
 *   character.html                     the character's overview (character-overview.js)
 *   character.html?section=<section>   one sub-page: items, recipes, crafting,
 *                                      correspondence, timeline, quests,
 *                                      relationships or spellbook
 *
 * Either takes ?character=<slug> to show another roster character; without it
 * the page shows the logged-in session's own character.
 * initCharacterPageFromLocation() reads those params and delegates to
 * initCharacterOverview() or initCharacterPage(section) once the character is
 * resolved.
 */

const CHARACTER_PAGE_SECTIONS = {
  items: {
    heading: "Inventory",
    lead: "Everything you carry — the gear, treasures, and trinkets you own.",
    render: renderItems
  },
  recipes: {
    heading: "Recipes",
    lead: "The crafts and formulae you have learned.",
    render: renderRecipes
  },
  // crafting-planner.js; called through a wrapper since that script loads
  // only on character.html.
  crafting: {
    heading: "Crafting Planner",
    lead: "Choose what to make, and see what you hold and what you still need.",
    render: function (profile, body) { return renderCrafting(profile, body); }
  },
  correspondence: {
    heading: "Correspondence",
    lead: "Letters, notes, and rumours you've sent, received, or kept.",
    render: renderCorrespondence
  },
  timeline: {
    heading: "Session Journals",
    lead: "The chronicle of your journey through Aleucia.",
    render: renderTimeline
  },
  quests: {
    heading: "Quest Log",
    lead: "Active threads, completed deeds, and forgotten oaths.",
    render: renderQuests
  },
  relationships: {
    heading: "Relationships",
    lead: "Those whose fates have crossed and entwined with yours.",
    render: renderRelationships
  },
  spellbook: {
    heading: "Spell Book",
    lead: "The arcane formulae you have gathered and mastered.",
    render: renderSpellbook
  }
};

// With no ?character= param, defaults to the logged-in session's own
// character — nav-menu.js's own links omit it for exactly this reason. An
// explicit ?character=<slug> is what lets a relationship graph node link to
// any roster character's page, not just the viewer's own (see
// content-store.js's getEntityHref). With no ?section= param, the page is
// the character's overview.
async function initCharacterPageFromLocation() {
  const params = new URLSearchParams(window.location.search);
  const section = params.get("section");
  const characterParam = params.get("character");
  const session = typeof getSession === "function" ? getSession() : null;
  const slug = characterParam || (session ? characterSlug(session.username) : null);

  if (!slug) {
    document.getElementById("pageTitle").textContent = "Chronicle";
    document.getElementById("pageBody").appendChild(emptyState("No character specified."));
    return;
  }

  const characters = await ContentStore.getTable("characters");
  const record = (characters || []).find(function (c) { return characterSlug(c.name) === slug; });

  if (!record) {
    document.getElementById("pageTitle").textContent = "Chronicle";
    document.getElementById("pageBody").appendChild(emptyState("This character could not be found in the roster."));
    return;
  }

  document.body.dataset.character = record.name;
  if (!section) return initCharacterOverview(characterParam);
  setCharacterBackLinkDefault(characterParam, record.name);
  return initCharacterPage(section);
}

function characterSlug(name) {
  return name.toLowerCase().replace(/\s+/g, "-");
}

/**
 * The character.html URL for `section` (or the overview when `section` is
 * omitted), keeping `characterParam` — the ?character= slug, or null for the
 * session's own character.
 */
function characterPageHref(characterParam, section) {
  const params = [];
  if (characterParam) params.push("character=" + encodeURIComponent(characterParam));
  if (section) params.push("section=" + encodeURIComponent(section));
  return "character.html" + (params.length ? "?" + params.join("&") : "");
}

// A sub-page with no trail behind it (opened from a bookmark or a new tab)
// goes back to its own character's overview rather than to Home.
function setCharacterBackLinkDefault(characterParam, name) {
  const link = document.getElementById("backLink");
  if (!link) return;
  link.href = characterPageHref(characterParam);
  link.textContent = "\u2190 Back to " + (characterParam ? name : "My Character");
  if (typeof applyBackLink === "function") applyBackLink();
}

async function initCharacterOverview(characterParam) {
  const name = document.body.dataset.character;
  const profile = await getCharacterProfile(name);

  document.getElementById("sessionUser").textContent = name;
  document.title = "Aleucia \u2014 " + name;
  document.getElementById("pageTitle").textContent = name;
  document.getElementById("pageLead").textContent = characterParam
    ? "Their story within the world of Aleucia"
    : "Your story within the world of Aleucia";

  const body = document.getElementById("pageBody");
  if (!profile) {
    body.appendChild(emptyState("This character could not be found in the roster."));
    return;
  }
  renderCharacterOverview(profile, name, document.getElementById("characterHero"), body, characterParam);
}

async function initCharacterPage(section) {
  const def = CHARACTER_PAGE_SECTIONS[section];
  if (!def) {
    document.getElementById("pageBody").appendChild(emptyState("Unknown section."));
    return;
  }

  const name = document.body.dataset.character;
  const profile = await getCharacterProfile(name);

  document.getElementById("sessionUser").textContent = name;
  document.title = "Aleucia — " + name + " — " + def.heading;
  document.getElementById("pageTitle").textContent = def.heading;
  document.getElementById("pageLead").textContent = def.lead;

  renderCharacterHeader(profile, name);

  const body = document.getElementById("pageBody");
  if (!profile) {
    body.appendChild(emptyState("This character could not be found in the roster."));
    return;
  }
  await def.render(profile, body);
}

function renderCharacterHeader(profile, name) {
  const header = document.getElementById("characterHeader");
  if (!profile) return;

  const img = document.createElement("img");
  img.className = "character-portrait";
  img.src = profile.image;
  img.alt = name;

  const info = document.createElement("div");
  info.className = "character-header-info";

  const title = document.createElement("div");
  title.className = "character-header-name";
  title.textContent = name;
  info.appendChild(title);

  const stats = document.createElement("div");
  stats.className = "stat-row";
  [
    ["Race", profile.race],
    ["Class", profile.charClass],
    ["Level", profile.level],
    ["Status", profile.status],
    ["AC", profile.ac],
    ["HP", profile.hp != null ? profile.hp + " / " + profile.maxHp : profile.maxHp],
    ["Passive Perception", profile.passivePerception],
    ["Passive Insight", profile.passiveInsight],
    ["Passive Investigation", profile.passiveInvestigation],
    ["Languages", (profile.languages || []).join(", ")],
    ["Proficiencies", (profile.proficiencies || []).join(", ")]
  ].forEach(function (pair) {
    if (pair[1] === undefined || pair[1] === null || pair[1] === "") return;
    stats.appendChild(statChip(pair[0], pair[1]));
  });
  info.appendChild(stats);

  header.appendChild(img);
  header.appendChild(info);
}

function statChip(label, value) {
  const chip = document.createElement("span");
  chip.className = "stat-chip";
  chip.innerHTML = label + ": <strong>" + escapeHtml(String(value)) + "</strong>";
  return chip;
}

function emptyState(text) {
  const p = document.createElement("p");
  p.className = "empty-state";
  p.textContent = text;
  return p;
}

function sectionHeading(text) {
  const h = document.createElement("p");
  h.className = "section-heading";
  h.textContent = text;
  return h;
}

function tagList(names) {
  const wrap = document.createElement("div");
  wrap.className = "tag-list";
  names.forEach(function (n) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = n;
    wrap.appendChild(tag);
  });
  return wrap;
}

// Splits a spell description into paragraph and "## Subheading" blocks.
// Headings with no body after them (e.g. a dangling "## Summary") are dropped.
function parseSpellDescription(description) {
  const blocks = String(description || "").split(/\n\s*\n/).map(function (chunk) {
    const text = chunk.trim();
    const match = /^#{1,6}\s+(.*)$/.exec(text);
    return match ? { heading: true, text: match[1].trim() } : { heading: false, text: text };
  }).filter(function (block) { return block.text; });
  return blocks.filter(function (block, i) {
    return !(block.heading && (i === blocks.length - 1 || blocks[i + 1].heading));
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ---------------------------------------------------------------------------
// Section renderers
// ---------------------------------------------------------------------------

function renderItems(profile, body) {
  const catalogLink = document.createElement("a");
  catalogLink.className = "section-link";
  catalogLink.href = "world.html?table=items";
  catalogLink.textContent = "Browse the full Item Catalog →";
  body.appendChild(catalogLink);

  if (!profile.items.length) {
    body.appendChild(emptyState("Your inventory is empty — nothing recorded in your possession yet."));
    return;
  }
  const grid = document.createElement("div");
  grid.className = "card-grid";
  profile.items.forEach(function (item) {
    const card = document.createElement("a");
    card.className = "card";
    card.href = ContentStore.detailHref("items", item.id);
    card.innerHTML = '<p class="card-title">' + escapeHtml(item.name) + '</p>';
    grid.appendChild(card);
  });
  body.appendChild(grid);
}

// Known recipes come from owned recipe cards and recipe books (see
// character-data.js's extractKnownRecipes). A recipe with its own page in
// the recipes table links there; one only published inside a book links to
// that book on books.html.
function renderRecipes(profile, body) {
  const catalogLink = document.createElement("a");
  catalogLink.className = "section-link";
  catalogLink.href = "world.html?table=recipes";
  catalogLink.textContent = "Browse all Recipes →";
  body.appendChild(catalogLink);

  const recipes = profile.recipes || [];
  if (!recipes.length) {
    body.appendChild(emptyState("No recipes learned yet — find a recipe book or a master willing to teach."));
    return;
  }
  const grid = document.createElement("div");
  grid.className = "card-grid";
  recipes.forEach(function (recipe) {
    grid.appendChild(recipeCard(recipe));
  });
  body.appendChild(grid);
}

function recipeCard(recipe) {
  const card = document.createElement(recipe.hasPage || recipe.books.length ? "a" : "div");
  card.className = "card";
  if (recipe.hasPage) card.href = ContentStore.detailHref("recipes", recipe.id);
  else if (recipe.books.length) card.href = "books.html?book=" + encodeURIComponent(recipe.books[0].id);

  const subtitle = recipe.books.length
    ? "From " + recipe.books.map(function (b) { return b.name; }).join(", ")
    : recipe.craftingTier || "";
  card.innerHTML =
    '<p class="card-title">' + escapeHtml(recipe.name || recipe.id) + '</p>' +
    (subtitle ? '<p class="card-body">' + escapeHtml(subtitle) + '</p>' : "");
  return card;
}

// Sent/received come from the letter's own Sender/Recipient fields;
// possessed comes from an "owns" edge — see character-data.js's
// extractCorrespondence and SCHEMA.md's "Notable design choices". A letter
// can carry more than one role (e.g. kept after being received), shown as a
// "Sent · Received"-style subtitle on its card.
function renderCorrespondence(profile, body) {
  const catalogLink = document.createElement("a");
  catalogLink.className = "section-link";
  catalogLink.href = "assets.html";
  catalogLink.textContent = "Browse all Assets →";
  body.appendChild(catalogLink);

  if (!profile.correspondence.length) {
    body.appendChild(emptyState("No correspondence recorded yet — no word has reached you."));
    return;
  }
  const grid = document.createElement("div");
  grid.className = "card-grid";
  profile.correspondence.forEach(function (letter) {
    const card = document.createElement("a");
    card.className = "card";
    card.href = ContentStore.detailHref("correspondence", letter.id);
    card.innerHTML =
      '<p class="card-title">' + escapeHtml(letter.name) + '</p>' +
      '<p class="card-body">' + escapeHtml(letter.roles.join(" · ")) + '</p>';
    grid.appendChild(card);
  });
  body.appendChild(grid);
}

// Entries render in the order profile.timeline provides them —
// character-data.js's buildTimeline() already sorts the vault's sessions
// chronologically, the same way a journal is written.
function renderTimeline(profile, body) {
  if (!profile.timeline.length) {
    body.appendChild(emptyState("Your chronicle has yet to be written — the tale continues at the table."));
    return;
  }
  const list = document.createElement("div");
  list.className = "timeline";
  profile.timeline.forEach(function (entry, index) {
    list.appendChild(timelineEntry(entry, index));
  });
  body.appendChild(list);
}

// A session journal entry (one with an `href`, see buildSessionJournal)
// shows only its summary, who was there, and the XP the logged-in character
// earned that session, with a button through to the full account on
// session.html. Any other entry with both a summary and details distinct
// from it renders as a click-to-expand row (summary always visible, details
// revealed on toggle). An older/simpler entry — just a heading + one block of
// text — still renders as a plain, non-interactive block, so hand-curated
// data written before the summary/details split keeps working unchanged.
function timelineEntry(entry, index) {
  const summary = entry.summary;
  const details = entry.details !== undefined ? entry.details : entry.text;
  const expandable = !entry.href && !!summary && !!details && details !== summary;

  const item = document.createElement("div");
  item.className = "timeline-entry";

  const toggle = document.createElement(expandable ? "button" : "div");
  toggle.className = "timeline-entry-toggle";

  const heading = document.createElement("p");
  heading.className = "timeline-entry-heading";
  heading.textContent = entry.heading;
  toggle.appendChild(heading);

  if (entry.dates && entry.dates.length) toggle.appendChild(sessionDatesLine(entry.dates, "timeline-entry-dates"));

  const summaryText = document.createElement("p");
  summaryText.className = "timeline-entry-summary";
  summaryText.textContent = summary || (entry.href ? "" : details) || "";
  if (summaryText.textContent) toggle.appendChild(summaryText);

  if (entry.attendees && entry.attendees.length) {
    const present = document.createElement("p");
    present.className = "timeline-entry-attendees";
    present.textContent = "Present: " + entry.attendees.join(", ");
    toggle.appendChild(present);
  }

  if (entry.href) {
    const earned = sessionXpFor(entry.xp, viewerCharacterName());
    if (earned !== undefined) {
      const xpLine = document.createElement("p");
      xpLine.className = "timeline-entry-xp";
      xpLine.textContent = formatXp(earned) + " XP earned";
      toggle.appendChild(xpLine);
    }

    const link = document.createElement("a");
    link.className = "timeline-entry-link";
    link.href = entry.href;
    link.textContent = "Read the full account";
    toggle.appendChild(link);

    item.appendChild(toggle);
    return item;
  }

  if (expandable) {
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");

    const chevron = document.createElement("span");
    chevron.className = "timeline-entry-chevron";
    chevron.setAttribute("aria-hidden", "true");
    toggle.appendChild(chevron);

    const panelId = "timeline-entry-details-" + index;
    toggle.setAttribute("aria-controls", panelId);

    const panel = document.createElement("div");
    panel.className = "timeline-entry-details";
    panel.id = panelId;
    panel.hidden = true;
    const detailsText = document.createElement("p");
    detailsText.textContent = details;
    panel.appendChild(detailsText);

    toggle.addEventListener("click", function () {
      const isOpen = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!isOpen));
      panel.hidden = isOpen;
      item.classList.toggle("timeline-entry--open", !isOpen);
    });

    item.appendChild(toggle);
    item.appendChild(panel);
  } else {
    item.appendChild(toggle);
  }

  return item;
}

// A session's in-game and real-world dates ({ label, value } pairs, see
// sessionDates() in character-data.js) as one line: "In game 3433-05-14 ·
// Played 2025-06-22".
function sessionDatesLine(dates, className) {
  const line = document.createElement("p");
  line.className = "session-dates " + className;
  dates.forEach(function (date) {
    const part = document.createElement("span");
    part.className = "session-date";
    const label = document.createElement("span");
    label.className = "session-date-label";
    label.textContent = date.label;
    part.appendChild(label);
    part.appendChild(document.createTextNode(" " + date.value));
    line.appendChild(part);
  });
  return line;
}

// The logged-in player's character name (auth.js's session username), or
// undefined on a page without a session.
function viewerCharacterName() {
  const session = typeof getSession === "function" ? getSession() : null;
  return session && session.username ? session.username : undefined;
}

function formatXp(value) {
  return Number(value).toLocaleString("en-US");
}

// A session's "XP awarded" ledger ({ columns, rows }, see data-schema.json)
// as a table: one row per encounter, the TOTAL row set apart at the foot, and
// `highlight` (the viewer's own character on their Session Journals page)
// marking that character's column. Wide ledgers scroll sideways rather than
// squeezing every column.
function xpTable(xp, highlight) {
  const wrap = document.createElement("div");
  wrap.className = "xp-ledger";

  const title = document.createElement("div");
  title.className = "xp-ledger-title";
  title.textContent = "XP awarded";
  wrap.appendChild(title);

  const scroller = document.createElement("div");
  scroller.className = "xp-ledger-scroll";
  const table = document.createElement("table");
  table.className = "xp-table";

  const highlightKey = highlight ? String(highlight).trim().toLowerCase() : "";
  const highlightIndex = highlightKey
    ? xp.columns.findIndex(function (c) { return String(c).trim().toLowerCase() === highlightKey; })
    : -1;
  const markCell = function (cell, i) {
    if (i === 0) cell.className = "xp-table-label";
    if (i === highlightIndex) cell.classList.add("xp-table-own");
  };

  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  xp.columns.forEach(function (column, i) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = column;
    markCell(th, i);
    headRow.appendChild(th);
  });
  head.appendChild(headRow);
  table.appendChild(head);

  const bodyRows = [];
  const totalRows = [];
  xp.rows.forEach(function (row) {
    (/^\s*total\s*$/i.test(row[0] || "") ? totalRows : bodyRows).push(row);
  });
  const section = function (tag, rows) {
    if (!rows.length) return;
    const group = document.createElement(tag);
    rows.forEach(function (row) {
      const tr = document.createElement("tr");
      xp.columns.forEach(function (_column, i) {
        const cell = document.createElement(i === 0 ? "th" : "td");
        if (i === 0) cell.scope = "row";
        cell.textContent = row[i] !== undefined && row[i] !== null ? String(row[i]) : "";
        markCell(cell, i);
        tr.appendChild(cell);
      });
      group.appendChild(tr);
    });
    table.appendChild(group);
  };
  section("tbody", bodyRows);
  section("tfoot", totalRows);

  scroller.appendChild(table);
  wrap.appendChild(scroller);
  return wrap;
}

function renderQuests(profile, body) {
  if (!profile.quests.length) {
    body.appendChild(emptyState("No quests logged yet — your first thread awaits."));
    return;
  }
  const grid = document.createElement("div");
  grid.className = "card-grid";
  profile.quests.forEach(function (quest) {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = '<p class="card-title">' + escapeHtml(quest) + '</p>';
    grid.appendChild(card);
  });
  body.appendChild(grid);
}

async function renderRelationships(profile, body) {
  if (typeof renderRelationshipGraph === "function") {
    const graphContainer = document.createElement("div");
    body.appendChild(graphContainer);
    await renderRelationshipGraph(graphContainer, profile.id, document.body.dataset.character, {
      tables: RELATIONSHIP_GRAPH_PEOPLE_TABLES
    });
  }

  const rel = profile.relationships;
  const groups = [
    ["Family", rel.parent.concat(rel.partner, rel.children, rel.sibling)],
    ["Allies", rel.ally],
    ["Enemies", rel.enemy]
  ];

  const hasAny = groups.some(function (g) { return g[1].length; }) ||
    rel.memberships.length || rel.groups.length;

  if (!hasAny) return;

  groups.forEach(function (g) {
    if (!g[1].length) return;
    body.appendChild(sectionHeading(g[0]));
    body.appendChild(tagList(g[1]));
  });

  if (rel.memberships.length) {
    body.appendChild(sectionHeading("Guild & Faction Memberships"));
    rel.memberships.forEach(function (m) {
      const card = document.createElement("div");
      card.className = "membership-card";
      const detailParts = [];
      if (m.status) detailParts.push(m.status);
      if (m.rank) detailParts.push("Rank " + m.rank);
      if (m.superior) detailParts.push("Reports to " + m.superior);
      const detail = detailParts.length ? detailParts.join(" · ") : "Member";
      card.innerHTML =
        '<p class="membership-card-group">' + escapeHtml(m.group) + '</p>' +
        '<p class="membership-card-detail">' + escapeHtml(detail) + '</p>';
      body.appendChild(card);
    });
  }

  if (rel.groups.length) {
    body.appendChild(sectionHeading("Connected Groups"));
    body.appendChild(tagList(rel.groups));
  }
}

function spellLevelLabel(level) {
  if (level === 0) return "Cantrip";
  const suffix = level === 1 ? "st" : level === 2 ? "nd" : level === 3 ? "rd" : "th";
  return level + suffix;
}

// The collapsed row has little room, so the duration is trimmed to the part
// that matters: "Instantaneous" is dropped (it's the default) and a leading
// "Concentration, " is dropped (the name bar already flags concentration),
// leaving e.g. "up to 10 minutes", which may wrap. The expanded view always
// shows the full duration.
function collapsedDuration(duration) {
  if (!duration || /^instantaneous$/i.test(duration.trim())) return "";
  const trimmed = duration.replace(/^concentration,?\s*/i, "").trim();
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

// A spell's writing circle is generated at build time by
// scripts/generate-spell-circles.py into assets/spell-circles/<slug>.svg,
// where the slug is the last segment of the spell's id.
function spellCircleUrl(spell) {
  return "assets/spell-circles/" + String(spell.id || "").split("/").pop() + ".svg";
}

function spellCell(className, text) {
  const cell = document.createElement("span");
  cell.className = "spell-cell " + className;
  cell.textContent = text || "";
  return cell;
}

// One row per spell, laid out as a table: the name bar (the <summary>)
// carries level, name, casting time, duration and range, and toggles the
// expanded view — a stat grid plus the rules text — when touched/clicked.
function spellCard(spell) {
  const card = document.createElement("details");
  card.className = "card spell-card";

  const flags = [spell.ritual ? "Ritual" : null, spell.concentration ? "Concentration" : null].filter(Boolean);
  const meta = [spell.school].concat(flags).filter(Boolean).join(" · ");

  const summary = document.createElement("summary");
  summary.className = "spell-row";
  summary.appendChild(spellCell("spell-level", spellLevelLabel(spell.level)));

  const name = document.createElement("span");
  name.className = "spell-cell spell-name";
  name.innerHTML =
    '<span class="card-title">' + escapeHtml(spell.name) +
    (spell.prepared ? ' <span class="spell-prepared">Prepared</span>' : "") + "</span>" +
    (meta ? '<span class="spell-meta">' + escapeHtml(meta) + "</span>" : "");
  summary.appendChild(name);

  summary.appendChild(spellCell("spell-casting", spell.castingTime));
  summary.appendChild(spellCell("spell-duration", collapsedDuration(spell.duration)));
  summary.appendChild(spellCell("spell-range", spell.range));

  const toggle = document.createElement("span");
  toggle.className = "spell-toggle";
  toggle.setAttribute("aria-hidden", "true");
  summary.appendChild(toggle);
  card.appendChild(summary);

  const details = document.createElement("div");
  details.className = "spell-details";

  const notation = document.createElement("div");
  notation.className = "spell-notation";
  if (spell.id) {
    const circle = document.createElement("img");
    circle.className = "spell-circle";
    circle.loading = "lazy";
    circle.alt = spell.name + " spell writing circle";
    circle.src = spellCircleUrl(spell);
    // No circle generated for this spell yet: show nothing, not a broken image.
    circle.addEventListener("error", function () { circle.remove(); });
    notation.appendChild(circle);
    // A lazy image that is hidden (the Glyph notation is showing) is never
    // fetched, so switching to Wizard would show an empty box until the
    // download finished. Fetch it as soon as the card opens instead.
    card.addEventListener("toggle", function () {
      if (card.open) circle.loading = "eager";
    });
  }
  // The glyph notation (assets/js/spell-glyph.js), drawn from the spell's
  // own stats; shown instead of the circle when the reader picks "Glyph".
  if (typeof spellGlyphSvg === "function") {
    notation.insertAdjacentHTML("beforeend", spellGlyphSvg(spell, spell.id || spell.name));
  }
  if (notation.children.length) details.appendChild(notation);

  const stats = [
    ["Level", spellLevelLabel(spell.level)],
    ["Casting Time", spell.castingTime],
    ["Range", spell.range],
    ["Components", spell.components],
    ["Duration", spell.duration],
    ["School", spell.school]
  ].filter(function (pair) { return pair[1]; });
  const list = document.createElement("dl");
  list.className = "spell-stats";
  stats.forEach(function (pair) {
    const item = document.createElement("div");
    const term = document.createElement("dt");
    term.textContent = pair[0];
    const def = document.createElement("dd");
    def.textContent = pair[1];
    item.appendChild(term);
    item.appendChild(def);
    list.appendChild(item);
  });
  details.appendChild(list);

  if (spell.description) {
    const text = document.createElement("div");
    text.className = "card-body spell-description";
    parseSpellDescription(spell.description).forEach(function (block) {
      const node = document.createElement(block.heading ? "h4" : "p");
      node.textContent = block.text;
      text.appendChild(node);
    });
    details.appendChild(text);
  }
  card.appendChild(details);
  return card;
}

// Spells can be shown in either notation: the wizard's spell writing circle
// (the default) or the spell glyph. The reader's choice is remembered in
// this browser only, and applies to every spell on the page at once.
const SPELL_NOTATIONS = [["wizard", "Wizard"], ["glyph", "Glyph"]];
const SPELL_NOTATION_KEY = "aleucia.spellNotation";

function savedSpellNotation() {
  try {
    const saved = localStorage.getItem(SPELL_NOTATION_KEY);
    if (SPELL_NOTATIONS.some(function (n) { return n[0] === saved; })) return saved;
  } catch (e) { /* storage blocked: use the default */ }
  return "wizard";
}

function notationToggle(list) {
  const group = document.createElement("div");
  group.className = "notation-toggle";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Spell notation");
  const label = document.createElement("span");
  label.className = "notation-toggle-label";
  label.textContent = "Notation";
  group.appendChild(label);
  SPELL_NOTATIONS.forEach(function (n) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.notation = n[0];
    btn.textContent = n[1];
    btn.setAttribute("aria-pressed", String(list.dataset.notation === n[0]));
    btn.addEventListener("click", function () {
      list.dataset.notation = n[0];
      group.querySelectorAll("button").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b === btn));
      });
      try { localStorage.setItem(SPELL_NOTATION_KEY, n[0]); } catch (e) { /* not remembered */ }
    });
    group.appendChild(btn);
  });
  return group;
}

function renderSpellbook(profile, body) {
  if (!profile.spells.length) {
    body.appendChild(emptyState("No spells recorded yet — your grimoire awaits its first page."));
    return;
  }

  const exportBtn = document.createElement("button");
  exportBtn.type = "button";
  exportBtn.className = "section-link export-pdf-btn";
  exportBtn.textContent = "Export as PDF";
  exportBtn.addEventListener("click", function () {
    exportSpellbookPdf(profile.spells, document.body.dataset.character);
  });
  body.appendChild(exportBtn);

  const list = document.createElement("div");
  list.className = "spell-list";
  list.dataset.notation = savedSpellNotation();
  body.appendChild(notationToggle(list));

  const header = document.createElement("div");
  header.className = "spell-header";
  [["spell-level", "Level"], ["spell-name", "Name"], ["spell-casting", "Casting Time"],
   ["spell-duration", "Duration"], ["spell-range", "Range"]].forEach(function (col) {
    const cell = document.createElement("span");
    cell.className = "spell-cell " + col[0];
    cell.textContent = col[1];
    header.appendChild(cell);
  });
  header.appendChild(Object.assign(document.createElement("span"), { className: "spell-toggle" }));

  list.appendChild(header);
  profile.spells.forEach(function (spell) {
    list.appendChild(spellCard(spell));
  });
  body.appendChild(list);
}

// Builds a self-contained, print-styled document of the full spell list (every
// spell fully expanded, grouped by level) and opens the browser's print dialog
// from a hidden iframe — choosing "Save as PDF" there produces the PDF, with no
// PDF library or popup window needed.
function buildSpellbookPrintHtml(spells, name) {
  const sorted = spells.slice().sort(function (a, b) {
    return (a.level - b.level) || a.name.localeCompare(b.name);
  });
  let html = "";
  let currentLevel = null;
  sorted.forEach(function (spell) {
    if (spell.level !== currentLevel) {
      currentLevel = spell.level;
      html += "<h2>" + (spell.level === 0 ? "Cantrips" : escapeHtml(spellLevelLabel(spell.level)) + " Level") + "</h2>";
    }
    const flags = [spell.ritual ? "Ritual" : null, spell.concentration ? "Concentration" : null].filter(Boolean);
    const meta = [spell.school].concat(flags).filter(Boolean).join(" · ");
    const stats = [
      ["Casting Time", spell.castingTime], ["Range", spell.range],
      ["Components", spell.components], ["Duration", spell.duration]
    ].filter(function (pair) { return pair[1]; }).map(function (pair) {
      return "<b>" + pair[0] + ":</b> " + escapeHtml(pair[1]);
    }).join(" &nbsp;|&nbsp; ");
    html += '<section><h3>' + escapeHtml(spell.name) +
      (spell.prepared ? ' <small>(Prepared)</small>' : "") + "</h3>" +
      (meta ? '<p class="meta">' + escapeHtml(meta) + "</p>" : "") +
      (stats ? "<p>" + stats + "</p>" : "") +
      parseSpellDescription(spell.description || "").map(function (block) {
        return block.heading ? "<h4>" + escapeHtml(block.text) + "</h4>" : "<p>" + escapeHtml(block.text) + "</p>";
      }).join("") + "</section>";
  });
  const title = (name ? escapeHtml(name) + " — " : "") + "Spell Book";
  return '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>' + title + "</title><style>" +
    "body{font-family:Georgia,serif;color:#111;margin:0;font-size:11pt}" +
    "h1{font-size:20pt;margin:0 0 8pt}h2{font-size:14pt;border-bottom:1px solid #444;margin:16pt 0 6pt}" +
    "h3{font-size:12pt;margin:0 0 2pt}small{font-weight:normal;font-size:9pt}" +
    "section{break-inside:avoid;margin-bottom:10pt}p{margin:2pt 0}.meta{font-style:italic;color:#444}" +
    "</style></head><body><h1>" + title + "</h1>" + html + "</body></html>";
}

function exportSpellbookPdf(spells, name) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.srcdoc = buildSpellbookPrintHtml(spells, name);
  frame.onload = function () {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(function () { frame.remove(); }, 60000);
  };
  document.body.appendChild(frame);
}
