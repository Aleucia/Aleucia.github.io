/**
 * Aleucia Content Store
 *
 * Thin fetch + cache layer over data/*.json — the files Obsidian Cast writes
 * per data-schema.json / SCHEMA.md at the repo root. A character page needs
 * several tables at once, so results are cached per page load and shared
 * across every fetch of the same path.
 *
 * Every function resolves to `null` (never rejects) when a table isn't
 * available — the plugin export may not have been run against this repo yet,
 * and that's a normal state, not a bug, for every caller here.
 */

const ContentStore = (function () {
  const cache = new Map();

  // A request that never answers (seen on mobile when paging quickly from
  // one detail page to the next) would otherwise leave the page stuck on
  // its bare title forever, since every render awaits these. Each attempt
  // is cut off after FETCH_TIMEOUT_MS and tried once more before giving up.
  const FETCH_TIMEOUT_MS = 10000;
  const FETCH_ATTEMPTS = 2;

  function fetchOnce(path) {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    let timer = null;
    const timeout = new Promise(function (_, reject) {
      timer = setTimeout(function () {
        if (controller) controller.abort();
        reject(new Error("timed out: " + path));
      }, FETCH_TIMEOUT_MS);
    });
    // "no-cache", not "no-store": the browser still checks with the
    // server every time (so a fresh vault export shows up immediately),
    // but reuses its saved copy when the file hasn't changed instead of
    // downloading every table again on each page navigation.
    const options = { cache: "no-cache" };
    if (controller) options.signal = controller.signal;
    const request = Promise.resolve(fetch(path, options)).then(function (res) {
      return res.ok ? res.json() : null;
    });
    return Promise.race([request, timeout]).finally(function () { clearTimeout(timer); });
  }

  function fetchWithRetry(path, attemptsLeft) {
    return fetchOnce(path).catch(function (err) {
      if (attemptsLeft > 1) return fetchWithRetry(path, attemptsLeft - 1);
      throw err;
    });
  }

  function fetchJson(path) {
    if (!cache.has(path)) {
      cache.set(path, fetchWithRetry(path, FETCH_ATTEMPTS).catch(function () { return null; }));
    }
    return cache.get(path);
  }

  function getManifest() {
    const manifest = fetchJson("data/manifest.json");
    manifest.then(checkSchemaCompatibility);
    return manifest;
  }

  // The plugin and this site evolve independently — data-schema.json's own
  // compat.policy reserves the major version number for breaking changes
  // (a table/field removed, renamed, or retyped), so that's the only part
  // worth comparing here. A minor/patch difference is expected and fine: an
  // older export simply omits a newer optional field, an older site just
  // doesn't render one yet. This warns once per page load (console only —
  // there's no reason to interrupt a player with a DM/developer-facing
  // signal) and never blocks rendering either way.
  let compatibilityChecked = false;
  function checkSchemaCompatibility(manifest) {
    if (compatibilityChecked || !manifest || !manifest.schemaVersion) return;
    compatibilityChecked = true;

    fetchJson("data-schema.json").then(function (schema) {
      if (!schema || !schema.version) return;
      const manifestMajor = String(manifest.schemaVersion).split(".")[0];
      const schemaMajor = String(schema.version).split(".")[0];
      if (manifestMajor !== schemaMajor) {
        console.warn(
          "Obsidian Cast: data/manifest.json was built against schema v" + manifest.schemaVersion +
          ", but this site's data-schema.json is now v" + schema.version + " — a major-version difference " +
          "means tables or fields may have been removed, renamed, or retyped since that export. " +
          "Some pages may render incompletely until the vault is re-exported. See data-schema.json's compat.policy."
        );
      }
    });
  }

  // Looks up an entity table's file by name via the manifest rather than
  // hardcoding paths here, so a table moving in data-schema.json doesn't
  // require a matching change on this side.
  function getTable(name) {
    return getManifest().then(function (manifest) {
      const entry = manifest && manifest.tables && manifest.tables[name];
      if (!entry || !entry.path) return null;
      const path = /\.json$/.test(entry.path) ? entry.path : entry.path + "/index.json";
      return fetchJson(path).then(stripTemplateFiller).then(function (records) {
        return name === "npcs" ? tidyPersonNames(records) : records;
      });
    });
  }

  // The vault's note templates start every note with stand-in text — "This
  // is the persons description.", an alias of "characters other name" —
  // which the export copies through until someone writes the real thing.
  // Shown on the site it reads as real content, so it's dropped here, once,
  // for every page.
  const FILLER_SUMMARY_RE = /^\s*this is the [a-z' ]*description\.?\s*$/i;
  const FILLER_ALIASES = ["characters other name"];

  function isTemplateFiller(text) {
    return typeof text === "string" && FILLER_SUMMARY_RE.test(text);
  }

  // A person noted only by how they relate to someone else is often filed
  // as "Aerin - Mum" or "Petra - Brother". On the site that reads better as
  // "Aerin's mother", so the name is rewritten when the part after the dash
  // is a family word; the vault's own name is kept as vaultName. Any other
  // name ("Ser Gillard", "Corvin - the Elder") is left as it is.
  const FAMILY_WORDS = {
    mum: "mother", mom: "mother", mam: "mother", mother: "mother", ma: "mother",
    dad: "father", father: "father", pa: "father",
    parent: "parent", brother: "brother", sister: "sister", sibling: "sibling",
    son: "son", daughter: "daughter", child: "child",
    wife: "wife", husband: "husband", partner: "partner", spouse: "spouse",
    uncle: "uncle", aunt: "aunt", auntie: "aunt", cousin: "cousin",
    nephew: "nephew", niece: "niece",
    grandma: "grandmother", gran: "grandmother", nan: "grandmother", grandmother: "grandmother",
    grandpa: "grandfather", grandad: "grandfather", granddad: "grandfather", grandfather: "grandfather"
  };
  const FAMILY_NAME_RE = /^(.+?)\s+[-\u2013\u2014]\s+([A-Za-z]+)\s*$/;

  function tidyPersonName(name) {
    const match = FAMILY_NAME_RE.exec(String(name || ""));
    const word = match && FAMILY_WORDS[match[2].toLowerCase()];
    if (!word) return name;
    const owner = match[1].trim();
    return owner + (/s$/i.test(owner) ? "'" : "'s") + " " + word;
  }

  function tidyPersonNames(records) {
    if (!Array.isArray(records)) return records;
    return records.map(function (record) {
      if (!record || typeof record.name !== "string") return record;
      const tidy = tidyPersonName(record.name);
      return tidy === record.name ? record : Object.assign({}, record, { name: tidy, vaultName: record.name });
    });
  }

  function stripTemplateFiller(records) {
    if (!Array.isArray(records)) return records;
    return records.map(function (record) {
      if (!record || typeof record !== "object") return record;
      const fillerSummary = isTemplateFiller(record.summary);
      const aliases = Array.isArray(record.aliases)
        ? record.aliases.filter(function (a) { return FILLER_ALIASES.indexOf(String(a).trim().toLowerCase()) === -1; })
        : record.aliases;
      if (!fillerSummary && aliases === record.aliases) return record;
      if (!fillerSummary && aliases.length === record.aliases.length) return record;
      const clean = Object.assign({}, record);
      if (fillerSummary) delete clean.summary;
      if (Array.isArray(record.aliases)) clean.aliases = aliases;
      return clean;
    });
  }

  // Bases output is one flat file per source note/base file, named by its id
  // with "/" flattened to "-" (see Obsidian Cast's bases-exporter.ts) — not
  // the nested per-view path data-schema.json's table description shows,
  // given how many inline blocks the vault actually has. slug is the owning
  // note's own id (e.g. a character record's `id`).
  function getBasesForSlug(slug) {
    return fetchJson("data/bases/" + slug.replace(/\//g, "-") + ".json");
  }

  const NAMEABLE_TABLES = ["characters", "npcs", "organisations", "locations", "items", "quests"];

  // Used whenever an entity has no `image` set in its exported record (see
  // data-schema.json's "images" convention) — the same generic art
  // character-data.js has long fallen back to for roster characters,
  // reused here for every entity table so any portrait-bearing UI (the
  // relationship graph included) always has something to draw.
  const PLACEHOLDER_IMAGE = "assets/img/characters/placeholder.png";

  // A single id -> {name, table, image} lookup across every table that has a
  // name, for resolving a link field (a relationship's object, a recipe
  // ingredient/output, a location's parentLocation, ...) without every
  // caller re-fetching and re-indexing the same six tables itself.
  let entityIndexPromise = null;
  function getEntityIndex() {
    if (!entityIndexPromise) {
      entityIndexPromise = Promise.all(NAMEABLE_TABLES.map(getTable)).then(function (tables) {
        const index = new Map();
        tables.forEach(function (records, i) {
          (records || []).forEach(function (record) {
            index.set(record.id, {
              name: record.name,
              table: NAMEABLE_TABLES[i],
              image: (record.thumbFile || record.image) ? "data/" + (record.thumbFile || record.image) : PLACEHOLDER_IMAGE,
            });
          });
        });
        return index;
      });
    }
    return entityIndexPromise;
  }

  // Maps write one file per map (not an array like the entity tables) plus
  // data/maps/index.json ({id, imageFile} per map) — see Obsidian Cast's
  // maps-exporter.ts. manifest.tables.maps.path is the "data/maps" directory
  // itself, so these read the fixed filenames within it directly.
  function getMapIndex() {
    return fetchJson("data/maps/index.json");
  }

  function getMap(id) {
    return fetchJson("data/maps/" + id + ".json");
  }

  // Every roster character shares one page, character.html, driven by
  // ?character=<slug>[&section=<section>] (see character-page.js's
  // initCharacterPageFromLocation) rather than a file per character — unlike
  // every other table, which resolves to world.html?table=&id=.
  // A detail page's URL carries a record's short id — the last segment of
  // its vault path, without the stray dashes the exporter's slugging leaves
  // ("3-mechanics/items/drink/ale-mug-" -> "ale-mug") — instead of the whole
  // path. world.js resolves either form, so older full-id links still work.
  function shortId(id) {
    const full = String(id == null ? "" : id);
    return full.split("/").pop().replace(/^-+|-+$/g, "") || full;
  }

  function detailHref(table, id) {
    return "world.html?table=" + encodeURIComponent(table) + "&id=" + encodeURIComponent(shortId(id));
  }

  // The records a detail URL's id names: an exact id match, else every
  // record whose short id it is (normally one; more only if two notes in
  // different folders share a name).
  function findRecords(records, id) {
    const list = records || [];
    const exact = list.filter(function (r) { return r.id === id; });
    if (exact.length) return exact;
    return list.filter(function (r) { return shortId(r.id) === id; });
  }

  function getEntityHref(id, index) {
    const entry = index.get(id);
    if (!entry) return undefined;
    if (entry.table === "characters") {
      const slug = entry.name.toLowerCase().replace(/\s+/g, "-");
      return { url: "character.html?character=" + encodeURIComponent(slug), label: entry.name };
    }
    return { url: detailHref(entry.table, id), label: entry.name };
  }

  return {
    getManifest: getManifest,
    getTable: getTable,
    stripTemplateFiller: stripTemplateFiller,
    tidyPersonName: tidyPersonName,
    getBasesForSlug: getBasesForSlug,
    getEntityIndex: getEntityIndex,
    getMapIndex: getMapIndex,
    getMap: getMap,
    getEntityHref: getEntityHref,
    shortId: shortId,
    detailHref: detailHref,
    findRecords: findRecords,
    PLACEHOLDER_IMAGE: PLACEHOLDER_IMAGE,
  };
})();
