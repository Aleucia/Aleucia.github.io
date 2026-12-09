/**
 * Aleucia Character Profiles
 *
 * getCharacterProfile(name) resolves a roster character's profile entirely
 * from the vault-exported data/*.json (see content-store.js, and
 * data-schema.json / SCHEMA.md at the repo root). There is no hand-maintained
 * fallback: the portrait art in data/characters.json's `image` field is the
 * same file a vault author uploads directly to the character's note — not
 * raw source art needing a separate curated crop — so it's used as-is, with
 * a generic placeholder only when a character has no image set at all.
 *
 * If data/characters.json hasn't been exported yet (data/manifest.json's
 * `tables` is still the empty placeholder from before the plugin's first
 * run), every character resolves to "not found" until an export exists.
 */

/**
 * Returns the full profile for the named character, or null if unknown.
 * @param {string} characterName
 * @returns {Promise<object|null>}
 */
async function getCharacterProfile(characterName) {
  const characters = await ContentStore.getTable("characters");
  if (!characters) return null;

  const [npcs, organisations, quests, items, correspondence, relationships, sessions, spells, recipes, books] = await Promise.all([
    ContentStore.getTable("npcs"),
    ContentStore.getTable("organisations"),
    ContentStore.getTable("quests"),
    ContentStore.getTable("items"),
    ContentStore.getTable("correspondence"),
    ContentStore.getTable("relationships"),
    ContentStore.getTable("sessions"),
    ContentStore.getTable("spells"),
    ContentStore.getTable("recipes"),
    ContentStore.getTable("books"),
  ]);

  const record = characters.find(function (c) { return c.name === characterName; });
  if (!record) return null;

  const namesById = buildNameIndex([characters, npcs, organisations]);
  const peopleById = buildPeopleIndex(characters, npcs);

  return {
    id: record.id,
    aliases: record.aliases || [],
    player: record.player,
    race: record.race,
    charClass: record.charClass,
    gender: record.gender,
    age: record.age,
    status: record.status,
    level: record.level,
    hp: record.hp,
    maxHp: record.maxHp,
    ac: record.ac,
    languages: record.languages || [],
    passivePerception: record.passivePerception,
    passiveInsight: record.passiveInsight,
    passiveInvestigation: record.passiveInvestigation,
    proficiencies: record.proficiencies || [],
    image: record.image ? "data/" + record.image : ContentStore.PLACEHOLDER_IMAGE,
    items: extractOwnedItems(record, relationships || [], items || []),
    recipes: extractKnownRecipes(record, relationships || [], recipes || [], books || []),
    correspondence: extractCorrespondence(record, relationships || [], correspondence || []),
    quests: resolveNames(record.connectedQuests, quests || []),
    timeline: buildTimeline(record, sessions || []),
    spells: buildSpellbook(record, spells || []),
    relationships: buildRelationships(record, relationships || [], organisations || [], namesById, peopleById),
  };
}

// A character's spell book: every spell in their knownSpells or
// preparedSpells (both link to the `spells` table), each flagged `prepared`
// when it is also in preparedSpells. A linked record with no level is
// dropped — it isn't a real spell entry (a note the vault author linked by
// mistake). Sorted cantrips first, then by level, then by name.
function buildSpellbook(record, spells) {
  const byId = {};
  spells.forEach(function (spell) { byId[spell.id] = spell; });

  const prepared = record.preparedSpells || [];
  const ids = [];
  (record.knownSpells || []).concat(prepared).forEach(function (id) {
    if (ids.indexOf(id) === -1) ids.push(id);
  });

  return ids
    .map(function (id) { return byId[id]; })
    .filter(function (spell) { return spell && typeof spell.level === "number"; })
    .map(function (spell) {
      return Object.assign({}, spell, { prepared: prepared.indexOf(spell.id) !== -1 });
    })
    .sort(function (a, b) { return a.level - b.level || a.name.localeCompare(b.name); });
}

// Per data-schema.json's characters.relatedVia: item ownership is an "owns"
// edge in the relationships table (subject = this character), not a field
// on the character record or a Bases export.
function extractOwnedItems(record, edges, items) {
  const byId = {};
  items.forEach(function (item) { byId[item.id] = item; });
  return edges
    .filter(function (e) { return e.subject === record.id && e.type === "owns"; })
    .map(function (e) { return byId[e.object]; })
    .filter(Boolean)
    .map(function (item) {
      return {
        id: item.id,
        name: item.name,
        image: item.image,
        thumbFile: item.thumbFile,
        itemType: item.itemType || [],
        itemSubType: item.itemSubType || []
      };
    });
}

// The recipes a character knows: a recipe owned directly (a loose recipe
// card, via an "owns" edge like items), every recipe in a recipe book the
// character owns (a book shares its id with its items-table record, and the
// books table embeds its recipes — see data-schema.json's "books" table),
// recipes on their knownRecipes list, and every Default recipe one of their
// craftingSkills professions can attempt (its tier or below, or one above).
// Deduplicated by recipe id; each entry lists the owned books it is found in
// and whether it has its own page in the recipes table.
function extractKnownRecipes(record, edges, recipes, books) {
  const recipesById = {};
  recipes.forEach(function (r) { recipesById[r.id] = r; });
  const booksById = {};
  books.forEach(function (b) { booksById[b.id] = b; });

  const known = [];
  const byId = {};
  function add(id, name, tier, book) {
    let entry = byId[id];
    if (!entry) {
      const own = recipesById[id];
      entry = {
        id: id,
        name: own ? own.name : name,
        craftingTier: own ? own.craftingTier : tier,
        hasPage: !!own,
        books: []
      };
      byId[id] = entry;
      known.push(entry);
    }
    if (book && !entry.books.some(function (b) { return b.id === book.id; })) {
      entry.books.push({ id: book.id, name: book.name });
    }
  }

  edges
    .filter(function (e) { return e.subject === record.id && e.type === "owns"; })
    .forEach(function (e) {
      if (recipesById[e.object]) add(e.object);
      const book = booksById[e.object];
      if (book) {
        (book.recipes || []).forEach(function (r) {
          if (r && r.id) add(r.id, r.name, r.craftingTier, book);
        });
      }
    });

  (record.knownRecipes || []).forEach(function (id) {
    if (recipesById[id]) add(id);
  });

  const tiers = ["novice", "competent", "advanced", "master"];
  const reach = {};
  (record.craftingSkills || []).forEach(function (skill) {
    if (!skill || !skill.profession) return;
    const key = String(skill.profession).trim().toLowerCase();
    reach[key] = Math.max(reach[key] === undefined ? -1 : reach[key], Math.max(0, tiers.indexOf(String(skill.tier || "").trim().toLowerCase())));
  });
  recipes.forEach(function (r) {
    if (String(r.recipeSource || "").toLowerCase() !== "default") return;
    const tier = Math.max(0, tiers.indexOf(String(r.craftingTier || "").trim().toLowerCase()));
    const reachable = (r.crafter || []).some(function (c) {
      const own = reach[String(c).trim().toLowerCase()];
      return own !== undefined && tier <= own + 1;
    });
    if (reachable) add(r.id);
  });

  return known.sort(function (a, b) { return (a.name || "").localeCompare(b.name || ""); });
}

// Correspondence "known to" a character, per SCHEMA.md's "Notable design
// choices": unlike items, a letter's sender/recipient are fields on the
// correspondence record itself (the vault's own Sender/Recipient
// frontmatter), so "sent" and "received" are found by scanning those arrays
// for this character's id. A letter kept without being sent or received
// (found, stolen, intercepted) has no such field, so that case still falls
// back to an "owns" edge, exactly like item ownership. The three are unioned
// into one deduplicated list, each entry tagged with which role(s) apply.
function extractCorrespondence(record, edges, correspondence) {
  const byId = {};
  correspondence.forEach(function (letter) { byId[letter.id] = letter; });

  const roleById = {};
  function addRole(id, role) {
    if (!byId[id]) return;
    if (!roleById[id]) roleById[id] = [];
    if (roleById[id].indexOf(role) === -1) roleById[id].push(role);
  }

  correspondence.forEach(function (letter) {
    if ((letter.sender || []).indexOf(record.id) !== -1) addRole(letter.id, "Sent");
    if ((letter.recipient || []).indexOf(record.id) !== -1) addRole(letter.id, "Received");
  });

  edges
    .filter(function (e) { return e.subject === record.id && e.type === "owns"; })
    .forEach(function (e) { addRole(e.object, "Possessed"); });

  return Object.keys(roleById).map(function (id) {
    const letter = byId[id];
    return { id: letter.id, name: letter.name, roles: roleById[id] };
  });
}

// A character's session journals: only the sessions that list them as an
// attendee. A session with no attendees recorded appears only in the full
// list (journals.html, see buildSessionJournal).
function buildTimeline(record, sessions) {
  return buildSessionJournal(sessions.filter(function (session) {
    return (session.attendees || []).indexOf(record.id) !== -1;
  }));
}

// Session journals come from the `sessions` table (see data-schema.json). A
// "Planned" session is the GM's prep, not something that happened yet, so it
// never shows. Entries are returned oldest first, in the
// heading/summary/details shape character-page.js's timelineEntry() renders.
// Given namesById (id -> name), each entry also lists who was present.
function buildSessionJournal(sessions, namesById) {
  return sessions
    .filter(function (session) { return session.status !== "Planned"; })
    .map(function (session, i) {
      return { session: session, number: sessionNumber(session), index: i };
    })
    .sort(function (a, b) {
      if (a.number !== b.number) {
        if (a.number === null) return 1;
        if (b.number === null) return -1;
        return a.number - b.number;
      }
      return a.index - b.index;
    })
    .map(function (entry) {
      const session = entry.session;
      const journal = {
        heading: session.name,
        summary: sessionSummary(session),
        href: sessionPageUrl(session.id),
      };
      const dates = sessionDates(session);
      if (dates.length) journal.dates = dates;
      if (isXpTable(session.xp)) journal.xp = session.xp;
      if (namesById) {
        journal.attendees = (session.attendees || [])
          .map(function (id) { return namesById[id]; })
          .filter(Boolean);
      }
      return journal;
    });
}

// The full-account page for one session (session.html, see session-page.js).
function sessionPageUrl(id) {
  return "session.html?id=" + encodeURIComponent(id);
}

// How much XP the character named `name` earned in a session, from its
// ledger's column for them: the TOTAL row's figure as the GM wrote it, or,
// when that cell is blank, the sum of the column's encounter rows. undefined
// when the ledger has no column for them or nothing in it to count.
function sessionXpFor(xp, name) {
  if (!isXpTable(xp) || !name) return undefined;
  const key = String(name).trim().toLowerCase();
  const col = xp.columns.findIndex(function (c) { return String(c).trim().toLowerCase() === key; });
  if (col <= 0) return undefined;
  const toNumber = function (cell) {
    const text = String(cell === undefined || cell === null ? "" : cell).replace(/,/g, "").trim();
    return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : undefined;
  };
  const isTotal = function (row) { return /^\s*total\s*$/i.test(row[0] || ""); };

  const totalRow = xp.rows.find(isTotal);
  const total = totalRow ? toNumber(totalRow[col]) : undefined;
  if (total !== undefined) return total;

  let sum;
  xp.rows.forEach(function (row) {
    if (isTotal(row)) return;
    const value = toNumber(row[col]);
    if (value !== undefined) sum = (sum || 0) + value;
  });
  return sum;
}

// A session's `xp` ledger is { columns: string[], rows: string[][] } (see
// data-schema.json). Anything else (an older export, a hand edit) is ignored
// rather than half-rendered.
function isXpTable(xp) {
  return !!xp && Array.isArray(xp.columns) && xp.columns.length > 0 &&
    Array.isArray(xp.rows) && xp.rows.length > 0 &&
    xp.rows.every(function (row) { return Array.isArray(row); });
}

// The Session Journal template's own defaults, left in notes nobody has
// filled in yet — shown as if unset rather than as real values.
const SESSION_DATE_PLACEHOLDER = "2000-01-01";
const SESSION_SUMMARY_PLACEHOLDER = "1 Line Summary";

// When the session was played, or undefined for the template's placeholder.
function sessionDate(session) {
  return session.date && session.date !== SESSION_DATE_PLACEHOLDER ? session.date : undefined;
}

// When the session's events happen in the campaign calendar (Fantasy
// Calendar's fc-date / fc-end), as a single day or a "start – end" range.
function sessionGameDate(session) {
  const start = typeof session.gameDate === "string" ? session.gameDate.trim() : "";
  const end = typeof session.gameDateEnd === "string" ? session.gameDateEnd.trim() : "";
  if (!start) return end || undefined;
  return end && end !== start ? start + " – " + end : start;
}

// Both of a session's dates, in-game first, as { label, value } pairs:
// whichever the note has.
function sessionDates(session) {
  const dates = [];
  const inGame = sessionGameDate(session);
  if (inGame) dates.push({ label: "In game", value: inGame });
  const played = sessionDate(session);
  if (played) dates.push({ label: "Played", value: played });
  return dates;
}

// The note's one-liner, or when it has none, an excerpt of the write-up's
// first bullet/sentence — a timeline entry needs a summary to be collapsible,
// otherwise the whole write-up would sit open on the timeline.
function sessionSummary(session) {
  if (session.summary && session.summary !== SESSION_SUMMARY_PLACEHOLDER) return session.summary;
  const lines = (session.body || "").split("\n")
    .filter(function (line) { return !/^#{1,6}\s/.test(line); })
    .map(function (line) {
      return line.replace(/^\s*(?:[-*]|\d+\.)\s+/, "").trim();
    });
  // The body keeps headings as plain lines, so skip anything shorter than a
  // sentence ("Session Overview", "Events").
  const first = lines.find(function (line) { return line.length >= 40; }) || lines.find(Boolean);
  if (!first) return undefined;
  return first.length > 160 ? first.slice(0, 159).trimEnd() + "…" : first;
}

// Prefers the explicit sessionNumber field, falling back to the leading
// number in a name like "Session 12 - The forgotten Isles".
function sessionNumber(session) {
  if (typeof session.sessionNumber === "number") return session.sessionNumber;
  const match = /^\s*session\s*(\d+)/i.exec(session.name || "");
  return match ? Number(match[1]) : null;
}

function resolveNames(ids, table) {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const byId = {};
  table.forEach(function (record) { byId[record.id] = record; });
  return ids.map(function (id) { return byId[id]; }).filter(Boolean).map(function (record) { return record.name; });
}

function buildNameIndex(tables) {
  const byId = {};
  tables.forEach(function (table) {
    (table || []).forEach(function (record) { byId[record.id] = record.name; });
  });
  return byId;
}

// Person records (player characters and NPCs) by id, with the fields a
// person card shows and the page the card should open.
function buildPeopleIndex(characters, npcs) {
  const byId = {};
  function add(list, href) {
    (list || []).forEach(function (r) {
      byId[r.id] = {
        id: r.id,
        name: r.name,
        image: (r.thumbFile || r.image) ? "data/" + (r.thumbFile || r.image) : null,
        species: r.race || r.species,
        gender: r.gender,
        age: r.age,
        occupation: r.occupation || r.charClass,
        href: href(r)
      };
    });
  }
  add(npcs, function (r) { return ContentStore.detailHref("npcs", r.id); });
  add(characters, function (r) { return "character.html?character=" + encodeURIComponent(r.name.toLowerCase().replace(/\s+/g, "-")); });
  return byId;
}

// relationships.json holds every edge in the vault; a character's own view of
// it is just the edges where they're the subject, bucketed by type to match
// the shape character-page.js already renders.
function buildRelationships(record, edges, organisations, namesById, peopleById) {
  const outgoing = edges.filter(function (e) { return e.subject === record.id; });

  const byType = function (type) {
    return outgoing
      .filter(function (e) { return e.type === type && namesById[e.object]; })
      .map(function (e) { return namesById[e.object]; });
  };

  const memberships = outgoing
    .filter(function (e) { return e.type === "member" && namesById[e.object]; })
    .map(function (e) {
      const membership = { group: namesById[e.object], status: e.status, rank: e.rank };
      return membership;
    });

  // Person-to-person edges, resolved to the full record so the player page
  // can draw the same cards as the People page.
  const personLabels = { parent: "Family", partner: "Family", child: "Family", sibling: "Family", ally: "Ally", enemy: "Enemy" };
  const people = [];
  const seen = {};
  outgoing.forEach(function (e) {
    const person = peopleById && peopleById[e.object];
    if (!person || !personLabels[e.type] || seen[e.object]) return;
    seen[e.object] = true;
    people.push(Object.assign({}, person, { label: personLabels[e.type] }));
  });

  return {
    people: people,
    parent: byType("parent"),
    partner: byType("partner"),
    children: byType("child"),
    sibling: byType("sibling"),
    enemy: byType("enemy"),
    ally: byType("ally"),
    groups: resolveNames(record.connectedGroups, organisations),
    memberships: memberships,
  };
}
