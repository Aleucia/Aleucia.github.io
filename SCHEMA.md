# Data Schema

This repo owns the site's data contract: [`data-schema.json`](data-schema.json) declares
every table the site knows how to render, and the [Obsidian Cast](https://github.com/thocking2/Obsidian-cast)
plugin — running against the Aleucia vault — reads it and writes matching files under
[`data/`](data/) on every publish. Layout, styling, and rendering stay entirely in this
repo; the vault only ever supplies data that fits this contract.

This is a fresh design, not a description of what's currently in `assets/js/character-data.js`.
That file is a hand-written prototype from before this contract existed and predates the
plugin integration — it will be migrated to consume `data/*.json` in a later pass, once the
plugin can actually produce it.

## How it fits together

```
Vault (Aleucia)  →  Obsidian Cast plugin  →  data/*.json  →  this site's renderers
                        (reads data-schema.json               (fetch + render,
                         to know what to build)                 own layout/CSS)
```

## Reading `data-schema.json`

- **`conventions.id`** — every entity's id is its vault path run through the same
  `fileToSlug()` the plugin already uses elsewhere, so ids are stable and collision-free
  without a lookup table.
- **`tables.*.kind`**:
  - `entity` — one JSON array of typed records, one per matching vault note (characters,
    npcs, locations, organisations, items, correspondence, recipes, quests, maps).
  - `graph` — edges, not nodes (`relationships`).
  - `static-reference` — vocabulary/config copied wholesale from a vault plugin's own
    config rather than derived per-note (`relationshipTypes`).
  - `dynamic` — the table's shape isn't fixed in advance because the vault author defines
    it themselves (a `.base` file's columns, a Dataview query's headers). One file per
    instance, all of them listed in `manifest.json`.
- **`tables.*.vaultSource.match`** — how the plugin decides which notes belong in this
  table (by `Category/*` tag, mostly).
- **`tables.*.fields[].source`** — the exact frontmatter key or vault construct a field
  comes from. Where a note's real behavior was checked against the vault (e.g. the
  `characters` table, checked against `1-Party/The filthy casuals/Aerin.md`), the mapping
  is exact. Where it's a best-effort guess because no confirmed example exists yet
  (`npcs.occupation`, `npcs.gender`, `npcs.age`), that's called out in the field's
  description.

## Notable design choices

- **A recipe is its own entity, not an item.** Originally documented the other way around
  ("a recipe is just an item record with `crafting` populated via the `Item_Crafting`
  fileClass") — checked against a real vault note and found wrong, and confirmed with the
  DM: `Item_Crafting`/`items.crafting` is a legacy convention no longer used to author
  recipes. `Category/Recipe` is a separate tag from `Category/Item`, and a real recipe
  note (`Recipe - Ale mug.md`) declares its ingredients (`crafting_ingredients`) and
  output (`recipeOutput`, linking to the item it produces) directly. `items` carries no
  crafting-related field at all; `recipes` is where recipe data lives.
- **Item ownership is a relationship, not a field.** A character's inventory isn't a
  list on the character record — it's `owns` edges in the `relationships` table, because
  in the vault it's actually sourced from a Bases backlink query (items in
  `3-Mechanics/Items` that link back to the owner), not a frontmatter list. Modeling it
  as an edge keeps one shape for "who owns what" whether the source was a Bases query or
  a direct frontmatter reference.
- **Correspondence tracks sender/recipient directly, but "possessed" is still a
  relationship.** A `Category/Correspondence` note (checked against
  `3-Mechanics/Items/Correspondence/Petra - message from her mentor.md` and
  `GC_Blood Pirates-threat.md`) already declares who sent it and who it's addressed to
  as its own frontmatter (`Sender`/`Recipient`), so those live as plain link fields on
  the `correspondence` record rather than as edges — a character's "sent" and "received"
  letters are simply every correspondence record whose `sender`/`recipient` array
  contains their id, no join table needed. A letter the character has physically kept
  without being its sender or recipient (found, stolen, intercepted) has no vault field
  for that, so it follows the same convention as item ownership: an `owns` edge in
  `relationships` (`correspondence` was added as a valid `relationships.object` target
  for exactly this). The site unions all three (sent, received, owns) into one "known to
  this character" list per character page.
- **`correspondence.summary` and `correspondence.body` are not the same extraction.**
  `summary` is the shared, whitespace-collapsed excerpt every entity table gets (see
  `extractSummary()`); `body` is specific to this table — the letter's complete text
  from the same Description section, untruncated, with the author's own line breaks
  kept intact (see Obsidian Cast's `body-extractor.ts`). The detail page renders both,
  but not identically: `summary` gets the same plain italic treatment every table's
  excerpt gets (`entrySummary()`), while `body` — the letter itself, not a UI blurb
  about it — renders as a page of parchment (`letterParchment()`, `.letter-parchment`
  in `style.css`, whose `white-space: pre-wrap` keeps the author's line breaks).
- **A recipe book is exported whole.** Every other table links to other records by
  id, but `books` embeds each recipe in full (description, instructions, ingredients
  and outputs by name, sketch). A printed book can't have holes in it, and the
  recipes and ingredient items a book names are often not published on their own.
  The book stays in `items` too, under the same id, so it can still be owned,
  sold and linked like any other item. Its kind is `book` rather than `entity`
  because it isn't classified by tag: it's any published item note whose
  `item_type` includes "Recipe Book".
- **Relationships keep the vault's full vocabulary.** `obsidian-relationships` already
  defines types, inverses, symmetry, and display metadata (color/line style/arrowhead) in
  its own `data.json`. Rather than flattening that into a handful of display buckets
  (family/allies/enemies), the schema copies it wholesale as `relationshipTypes` and keeps
  edges fully typed — the site buckets/groups them for display however it wants, without
  losing information in the data layer.
- **Locations are one table, not several.** Place/Hub/PointOfInterest/Continent/Region/
  Planet/Galaxy are all "a location with a `locationType`," mirroring how the vault's own
  `MapConfig` fileClass already groups those tags together for map-bearing notes.
- **Bases and Dataview stay dynamic.** Both let a vault author define arbitrary columns
  per query/view, so their tables can't have a fixed field list — they're snapshotted as
  generic `{columns, rows}` or `{headers, rows}` data instead, one file per view/query,
  indexed through `manifest.json`.

## Versioning

`data-schema.json`'s `version` field is semver (see `compat.policy` inside the file
itself). `data/manifest.json`'s `schemaVersion` records what a given publish was built
against, so a renderer can detect a stale or incompatible export before it tries to read
data shaped for a different schema version.

## What's still open

- `npcs` has no confirmed real-note example yet (unlike `characters`, which was checked
  against `Aerin.md`) — its field list is a best guess and may need adjusting once the
  plugin is built against real NPC notes. `gender` and `age` (added in schema 1.5.0) are
  shown, alongside `occupation`, on each NPC's card on the People page
  (`world.html?table=npcs`) — see `personCard()` in `assets/js/world.js`.
- Session Journals come from the `sessions` table (added in schema 1.4.0): one record
  per note tagged `#Category/Journal` (the `1-Session Journals/` notes), checked against
  the real session notes. `sessionDate`, `sessionstatus`, `OneLiner` and
  `sessionRoster` map to `date`, `status`, `summary` and `attendees`. `body` is the
  whole write-up, minus the GM-only sections listed in the field's `excludeSections`
  (roster, planning, XP ledger). A session with no `attendees` is party-wide and appears
  in every character's journal. `Planned` sessions and the template's placeholder values
  are hidden. See `buildTimeline()` in `assets/js/character-data.js`. The
  `excludeSections` key needs Obsidian Cast 1.5.0, so `compat.minPluginVersion` is 1.5.0.
  An older plugin would export the whole note, GM sections included.
  Schema 1.13.0 added `xp`: the note's `XP awarded` ledger, which `body` leaves out, as
  `{ columns, rows }` (a field of type `table` reading its `sections`; needs Obsidian Cast
  1.10.0, and an older plugin simply omits it, so `minPluginVersion` stays 1.5.0).
  A timeline entry shows only the session's summary, who was there and the logged-in
  character's XP for it (`sessionXpFor()` in `assets/js/character-data.js`), with a
  "Read the full account" button to `session.html?id=<session id>`, which shows the whole
  `body` and the ledger as a table, the `TOTAL` row set apart and the logged-in
  character's column highlighted (`assets/js/session-page.js`, `xpTable()` in
  `assets/js/character-page.js`).
  Schema 1.14.0 added `gameDate` / `gameDateEnd`, the in-game dates from Fantasy
  Calendar's `fc-date` / `fc-end` keys, kept as the vault writes them (`3433-05-14`),
  since the vault holds no calendar definition to name its months by. The timeline and
  session page show "In game" (a range when the end differs) beside "Played", the
  real-world `date` (see `sessionDates()` in `assets/js/character-data.js`). Reading a
  hyphenated frontmatter key needs Obsidian Cast 1.10.0; an older one omits both.
  Schema 1.15.0 sets `keepStructure` on `sessions.body`, so the write-up keeps its
  `#` heading lines, its bullets' nesting and its soft-wrapped bullets as one line
  (the Session 12 layout: `# Events` over `### scene` headings and nested bullets).
  `session.html` renders them as headings and nested lists (`accountBody()` in
  `assets/js/session-page.js`); a body from an older plugin, with headings
  flattened to plain lines, still shows, as paragraphs.
  The Quest Log is covered by `quests` via `connectedQuests` once that frontmatter field
  is actually populated in the vault.
- Quest cards on the Quest Log (`world.html?table=quests`) use the `quests` table's `image`
  (card background), `questGiver` and `status` fields, added in schema 1.6.0. All three are
  optional; a card missing them shows a placeholder background and "Unknown".
- A quest's detail page (`world.html?table=quests&id=...`) is a quest poster: title, image,
  reward, point of contact, location and the objectives already completed, plus a
  wax seal at the foot of a finished quest, pressed by its giver: wax colour, edge, initials
  and rim text all come from the giver's name, so one giver always has the same seal. A failed or
  abandoned quest gets no seal; its poster is taken down, ripped across and laid flat
  with the top half under the bottom half, so only its title shows. A quest that's
  still open (not started or in progress) has a Print this poster button under it, which
  prints the poster alone, filling one sheet on plain white with no nails, with blank
  Objectives (tick boxes) and Clues lines for the players to fill in at the table (see `questPrintBar()` and the `.quest-printable`
  print styles) (see `questPoster()`,
  `waxSeal()` and `tornPoster()` in `assets/js/quest-poster.js`). Schema 1.11.0
  added `contact`, `location`, `reward` and `body` for it, and gave `status` and
  `questGiver` their real template keys (`questStatus`, `questGiver`; before that, `status`
  was looked up under a `status` key the quest template doesn't have). All of them are
  plain frontmatter or `excludeSections` body fields, so Obsidian Cast 1.5.0+ exports them
  without a plugin change. `body` keeps only the player-facing `# Quest Info` section; the
  steps are its `- [ ]` / `- [x]` / `- [-]` task list (only resolved steps are shown: ticked `- [x]`
  ones as Completed Objectives, and failed `- [-]` ones with a cross, struck through, in note
  order, the heading becoming plain Objectives once any has failed; upcoming `- [ ]` steps would
  be spoilers). A `## Clues` subheading in Quest Info works
  the same way: `- [x]` or plain `- ` clues are found and shown under Clues, `- [ ]` ones stay
  hidden, and `Difficulty:`-style lines become extra
  poster details. `contact` and `location` are the note's own text, because most quest
  notes name the giver and location in plain text rather than as links; the poster links
  them when they name an exported person or location.
- Player spells come from the `spells` table (added in schema 1.7.0). It is not matched by
  tag: a spell note from the vault's ttrpg-cli compendium is exported only when a character
  lists it in `known_spells` or `prepared_spells`, which `characters.knownSpells` and
  `characters.preparedSpells` link back to. Level, school, casting time, range, components,
  duration, description and source are parsed from the note body (the compendium keeps them
  there, not in frontmatter); `name` is the note's first alias. The Spell Book section can
  render from these once it is wired up (it is still an empty state in `character-page.js`).
- Item descriptions: `items.body` (added in schema 1.9.0) is the note's `# Description`
  section as plain text (stat lines for compendium weapons, lore for homebrew), shown on the
  item's page. It stops at the first `---` rule, so Crafting/GM Notes/Connections are never
  included. Markdown links and bold are stripped, which needs a plugin release after 1.7.0; an older
  plugin exports the same text with the raw markup. Optional, like every new field.
- Languages (schema 1.12.0): `correspondence.language` and `books.language` come from the
  note's `Language` list (the correspondence template's `template-languages` field; its
  first entry) or a lowercase `language` key. A letter's `original` is its
  `# Content - Original` section and `body` its `# Content - Translated` (or, for older
  notes, `# Description`), read through the new field-level `sections` key. The site shows
  the original in the language's font and gives characters whose `languages` include it a
  switch to the English (`assets/js/languages.js`, see the README). `sections` and the book
  exporter's `language` need the Obsidian Cast release after 1.9.0. An older plugin leaves
  `original` out, exports a letter with no `# Description` whole as its `body`, and books
  read in English.
- Character stats added in schema 1.8.0: `languages` (`char_language`), `passivePerception`
  (`passPerception`), `passiveInsight` (`passInsight`), `passiveInvestigation`
  (`passInvestigation`) and `proficiencies` (`proficiency`). All optional; the player and
  character pages only show the ones a note actually sets. Player notes no longer carry `hp`
  (only `max_hp`), so `hp` is optional too.
