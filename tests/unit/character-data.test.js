import { beforeEach, describe, expect, it } from "vitest";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  loadScript("assets/js/character-data.js");
});

describe("character-data.js extractOwnedItems", () => {
  const record = { id: "c1" };
  const items = [
    { id: "i1", name: "Sword", image: "assets/sword.png", itemType: ["Equipment"], itemSubType: ["Weapon"] },
    { id: "i2", name: "Shield" },
  ];

  it("resolves owns edges for the record into item objects", () => {
    const edges = [
      { subject: "c1", type: "owns", object: "i1" },
      { subject: "c1", type: "owns", object: "i2" },
    ];
    expect(extractOwnedItems(record, edges, items)).toEqual([
      { id: "i1", name: "Sword", image: "assets/sword.png", itemType: ["Equipment"], itemSubType: ["Weapon"] },
      { id: "i2", name: "Shield", image: undefined, itemType: [], itemSubType: [] },
    ]);
  });

  it("drops edges whose object has no matching item", () => {
    const edges = [
      { subject: "c1", type: "owns", object: "i1" },
      { subject: "c1", type: "owns", object: "missing" },
    ];
    expect(extractOwnedItems(record, edges, items)).toEqual([
      { id: "i1", name: "Sword", image: "assets/sword.png", itemType: ["Equipment"], itemSubType: ["Weapon"] },
    ]);
  });

  it("drops edges that aren't an owns edge for this record", () => {
    const edges = [
      { subject: "c1", type: "parent", object: "i1" },
      { subject: "other", type: "owns", object: "i2" },
    ];
    expect(extractOwnedItems(record, edges, items)).toEqual([]);
  });

  it("returns an empty list when there are no edges", () => {
    expect(extractOwnedItems(record, [], items)).toEqual([]);
  });
});

describe("character-data.js extractCorrespondence", () => {
  const record = { id: "c1" };
  const correspondence = [
    { id: "l1", name: "A letter from home", sender: [], recipient: ["c1"] },
    { id: "l2", name: "A ransom note", sender: ["c1"], recipient: [] },
    { id: "l3", name: "An unrelated rumour", sender: [], recipient: [] },
  ];

  it("tags a letter as Received when the character is its recipient", () => {
    expect(extractCorrespondence(record, [], correspondence)).toEqual([
      { id: "l1", name: "A letter from home", roles: ["Received"] },
      { id: "l2", name: "A ransom note", roles: ["Sent"] },
    ]);
  });

  it("tags a letter as Possessed via an owns edge, even without sender/recipient match", () => {
    const edges = [{ subject: "c1", type: "owns", object: "l3" }];
    const result = extractCorrespondence(record, edges, correspondence);
    expect(result.find((r) => r.id === "l3")).toEqual({
      id: "l3",
      name: "An unrelated rumour",
      roles: ["Possessed"],
    });
  });

  it("unions roles for a letter that is both received and possessed", () => {
    const edges = [{ subject: "c1", type: "owns", object: "l1" }];
    const result = extractCorrespondence(record, edges, correspondence);
    expect(result.find((r) => r.id === "l1").roles).toEqual(["Received", "Possessed"]);
  });

  it("drops an owns edge whose object has no matching correspondence record", () => {
    const edges = [{ subject: "c1", type: "owns", object: "missing" }];
    expect(extractCorrespondence(record, edges, correspondence)).toEqual([
      { id: "l1", name: "A letter from home", roles: ["Received"] },
      { id: "l2", name: "A ransom note", roles: ["Sent"] },
    ]);
  });

  it("returns an empty list when the character has no correspondence at all", () => {
    expect(extractCorrespondence({ id: "unknown" }, [], correspondence)).toEqual([]);
  });
});

describe("character-data.js resolveNames", () => {
  const table = [
    { id: "q1", name: "Find the ring" },
    { id: "q2", name: "Slay the dragon" },
  ];

  it("maps ids to names in order, dropping unresolved ids", () => {
    expect(resolveNames(["q2", "missing", "q1"], table)).toEqual(["Slay the dragon", "Find the ring"]);
  });

  it("returns an empty list for a non-array or empty input", () => {
    expect(resolveNames(undefined, table)).toEqual([]);
    expect(resolveNames([], table)).toEqual([]);
  });
});

describe("character-data.js buildNameIndex", () => {
  it("merges every table's id -> name pairs into one index", () => {
    const index = buildNameIndex([
      [{ id: "c1", name: "Aerin" }],
      [{ id: "n1", name: "Aerin - Mum" }],
      undefined,
    ]);
    expect(index).toEqual({ c1: "Aerin", n1: "Aerin - Mum" });
  });
});

describe("character-data.js buildRelationships", () => {
  const namesById = { p1: "Aerin - Dad", p2: "Aerin - Mum", org1: "Adventurers' Guild" };
  const organisations = [{ id: "org1", name: "Adventurers' Guild" }];

  it("buckets outgoing edges by relationship type", () => {
    const record = { id: "c1", connectedGroups: [] };
    const edges = [
      { subject: "c1", type: "parent", object: "p1" },
      { subject: "c1", type: "parent", object: "p2" },
      { subject: "c1", type: "ally", object: "p1" },
      { subject: "other", type: "parent", object: "p1" },
    ];

    const rel = buildRelationships(record, edges, organisations, namesById);

    expect(rel.parent).toEqual(["Aerin - Dad", "Aerin - Mum"]);
    expect(rel.ally).toEqual(["Aerin - Dad"]);
    expect(rel.enemy).toEqual([]);
  });

  it("builds membership entries with group/status/rank from member edges", () => {
    const record = { id: "c1", connectedGroups: [] };
    const edges = [{ subject: "c1", type: "member", object: "org1", status: "active", rank: "Squire" }];

    const rel = buildRelationships(record, edges, organisations, namesById);

    expect(rel.memberships).toEqual([{ group: "Adventurers' Guild", status: "active", rank: "Squire" }]);
  });

  it("drops edges pointing at an id absent from namesById", () => {
    const record = { id: "c1", connectedGroups: [] };
    const edges = [{ subject: "c1", type: "ally", object: "unknown" }];
    expect(buildRelationships(record, edges, organisations, namesById).ally).toEqual([]);
  });

  it("resolves the record's own connectedGroups against the organisations table", () => {
    const record = { id: "c1", connectedGroups: ["org1"] };
    const rel = buildRelationships(record, [], organisations, namesById);
    expect(rel.groups).toEqual(["Adventurers' Guild"]);
  });
});

describe("character-data.js buildTimeline", () => {
  const record = { id: "c1" };

  it("includes only the sessions the character attended", () => {
    const sessions = [
      { id: "s1", name: "Session 1 - Party", attendees: [] },
      { id: "s2", name: "Session 2 - Solo", attendees: ["c1"] },
      { id: "s3", name: "Session 3 - Elsewhere", attendees: ["c2"] },
      { id: "s4", name: "Session 4 - No field" },
      { id: "s5", name: "Session 5 - Together", attendees: ["c2", "c1"] },
    ];
    expect(buildTimeline(record, sessions).map((e) => e.heading)).toEqual([
      "Session 2 - Solo",
      "Session 5 - Together",
    ]);
  });

  it("still hides Planned sessions the character is listed for", () => {
    const sessions = [{ id: "sx", name: "Session X", status: "Planned", attendees: ["c1"] }];
    expect(buildTimeline(record, sessions)).toEqual([]);
  });
});

describe("character-data.js buildSessionJournal", () => {

  it("orders by sessionNumber, falling back to the number in the name, unnumbered last", () => {
    const sessions = [
      { id: "a", name: "Interlude" },
      { id: "b", name: "Session 10 - Later" },
      { id: "c", name: "Prologue", sessionNumber: 0 },
      { id: "d", name: "Session 2 - Earlier" },
    ];
    expect(buildSessionJournal(sessions).map((e) => e.heading)).toEqual([
      "Prologue",
      "Session 2 - Earlier",
      "Session 10 - Later",
      "Interlude",
    ]);
  });

  it("maps a session into a heading, its summary and a link to its full account", () => {
    const sessions = [
      { id: "s1", name: "Session 1 - The forgotten Isles", date: "2026-09-20", gameDate: "3433-05-14", gameDateEnd: "3433-05-14", summary: "Short.", body: "Long\nwrite-up." },
    ];
    expect(buildSessionJournal(sessions)).toEqual([
      {
        heading: "Session 1 - The forgotten Isles",
        summary: "Short.",
        href: "session.html?id=s1",
        dates: [
          { label: "In game", value: "3433-05-14" },
          { label: "Played", value: "2026-09-20" },
        ],
      },
    ]);
  });

  it("hides Planned sessions, which are the GM's prep", () => {
    const sessions = [
      { id: "s1", name: "Session 1 - Played", status: "Occured" },
      { id: "sx", name: "Session X - The Grand Tournament", status: "Planned" },
    ];
    expect(buildSessionJournal(sessions).map((e) => e.heading)).toEqual(["Session 1 - Played"]);
  });

  it("treats the template's placeholder date and one-liner as unset", () => {
    const sessions = [
      {
        id: "s7",
        name: "Session 7 - Aerins story",
        date: "2000-01-01",
        summary: "1 Line Summary",
        body: "Session Overview\n- The party wakes in the tavern and heads to the adventurers guild.",
      },
    ];
    expect(buildSessionJournal(sessions)).toEqual([
      {
        heading: "Session 7 - Aerins story",
        summary: "The party wakes in the tavern and heads to the adventurers guild.",
        href: "session.html?id=s7",
      },
    ]);
  });

  it("skips heading lines when taking a summary from the write-up", () => {
    const sessions = [{ id: "s1", name: "Session 1", body: "# Recap / session intro: the longest heading of them all\n- The party wakes in the tavern and heads out." }];
    expect(buildSessionJournal(sessions)[0].summary).toBe("The party wakes in the tavern and heads out.");
  });

  it("truncates a summary taken from a long write-up", () => {
    const sessions = [{ id: "s1", name: "Session 1", body: "x".repeat(300) }];
    const summary = buildSessionJournal(sessions)[0].summary;
    expect(summary).toHaveLength(160);
    expect(summary.endsWith("…")).toBe(true);
  });

  it("returns an empty list when there are no sessions", () => {
    expect(buildSessionJournal([])).toEqual([]);
  });

  it("lists who was present when given a name lookup", () => {
    const sessions = [{ id: "s1", name: "Session 1", attendees: ["c1", "c2", "gone"] }];
    expect(buildSessionJournal(sessions, { c1: "Aerin", c2: "Yat" })[0].attendees).toEqual(["Aerin", "Yat"]);
    expect(buildSessionJournal(sessions)[0].attendees).toBeUndefined();
  });
});

describe("character-data.js buildSpellbook", () => {
  const spells = [
    { id: "s2", name: "Sleep", level: 1 },
    { id: "s1", name: "Message", level: 0 },
    { id: "s0", name: "Blade Ward", level: 0 },
    { id: "bad", name: "Shield" },
  ];

  it("merges known and prepared spells, flags prepared, and sorts by level then name", () => {
    const record = { knownSpells: ["s2", "s1", "s0"], preparedSpells: ["s2", "s2"] };
    expect(buildSpellbook(record, spells).map((s) => [s.name, s.prepared])).toEqual([
      ["Blade Ward", false],
      ["Message", false],
      ["Sleep", true],
    ]);
  });

  it("includes prepared spells missing from knownSpells once", () => {
    expect(buildSpellbook({ knownSpells: [], preparedSpells: ["s1"] }, spells)).toHaveLength(1);
  });

  it("drops unknown ids and records with no level", () => {
    expect(buildSpellbook({ knownSpells: ["nope", "bad"] }, spells)).toEqual([]);
  });

  it("handles a record with no spell fields", () => {
    expect(buildSpellbook({}, spells)).toEqual([]);
  });
});

describe("character-data.js extractKnownRecipes", () => {
  const record = { id: "c1" };
  const recipes = [
    { id: "r1", name: "Recipe - Ale", craftingTier: "Novice" },
    { id: "r2", name: "Recipe - Bread", craftingTier: "Novice" },
  ];
  const books = [
    { id: "b1", name: "Brewer's Primer", recipes: [{ id: "r1", name: "Ale" }, { id: "r3", name: "Mead" }] },
  ];

  it("collects recipes owned directly and from owned recipe books", () => {
    const edges = [
      { subject: "c1", type: "owns", object: "r2" },
      { subject: "c1", type: "owns", object: "b1" },
    ];
    expect(extractKnownRecipes(record, edges, recipes, books)).toEqual([
      { id: "r3", name: "Mead", craftingTier: undefined, hasPage: false, books: [{ id: "b1", name: "Brewer's Primer" }] },
      { id: "r1", name: "Recipe - Ale", craftingTier: "Novice", hasPage: true, books: [{ id: "b1", name: "Brewer's Primer" }] },
      { id: "r2", name: "Recipe - Bread", craftingTier: "Novice", hasPage: true, books: [] },
    ]);
  });

  it("ignores other characters' edges and non-owns edges", () => {
    const edges = [
      { subject: "c2", type: "owns", object: "r1" },
      { subject: "c1", type: "partner", object: "r2" },
    ];
    expect(extractKnownRecipes(record, edges, recipes, books)).toEqual([]);
  });
});

describe("character-data.js session XP ledgers", () => {
  const xp = {
    columns: ["Encounter", "encounter xp", "Jeff", "Petra"],
    rows: [
      ["Ruins", "600", "100", "200"],
      ["TOTAL", "", "100", "200"],
    ],
  };

  it("passes a session's xp table through to its journal entry", () => {
    const [entry] = buildSessionJournal([{ id: "s1", name: "Session 1", summary: "Short.", xp }]);
    expect(entry.xp).toEqual(xp);
  });

  it("ignores an xp value that isn't a { columns, rows } table", () => {
    const [a, b] = buildSessionJournal([
      { id: "s1", name: "Session 1", xp: "Ruins 600" },
      { id: "s2", name: "Session 2", xp: { columns: ["Encounter"], rows: [] } },
    ]);
    expect(a.xp).toBeUndefined();
    expect(b.xp).toBeUndefined();
  });

  it("encodes the session id in the full-account link", () => {
    const [entry] = buildSessionJournal([{ id: "1-session-journals/session-1-the-forgotten-isles", name: "Session 1" }]);
    expect(entry.href).toBe("session.html?id=1-session-journals%2Fsession-1-the-forgotten-isles");
  });
});

describe("character-data.js sessionXpFor", () => {
  const xp = {
    columns: ["Encounter", "encounter xp", "Jeff", "Petra", "Yat"],
    rows: [
      ["Ruins", "600", "100", "200", "-"],
      ["Shipwreck", "300", "60", "", "1,200"],
      ["TOTAL", "", "2750", "", ""],
    ],
  };

  it("reads the character's figure from the TOTAL row, as the GM wrote it", () => {
    expect(sessionXpFor(xp, "Jeff")).toBe(2750);
    expect(sessionXpFor(xp, "jeff")).toBe(2750);
  });

  it("sums the encounter rows when the TOTAL cell is blank", () => {
    expect(sessionXpFor(xp, "Petra")).toBe(200);
    expect(sessionXpFor(xp, "Yat")).toBe(1200);
  });

  it("gives undefined for a character with no column, or no ledger", () => {
    expect(sessionXpFor(xp, "Aerin")).toBeUndefined();
    expect(sessionXpFor(xp, "Encounter")).toBeUndefined();
    expect(sessionXpFor(undefined, "Jeff")).toBeUndefined();
    expect(sessionXpFor(xp, undefined)).toBeUndefined();
  });
});

describe("character-data.js sessionDates", () => {
  it("shows an in-game range when the session's events span several days", () => {
    expect(sessionDates({ gameDate: "3433-05-15", gameDateEnd: "3433-05-26", date: "2025-10-05" })).toEqual([
      { label: "In game", value: "3433-05-15 – 3433-05-26" },
      { label: "Played", value: "2025-10-05" },
    ]);
  });

  it("leaves out the template's placeholder real-world date", () => {
    expect(sessionDates({ gameDate: "3433-06-01", date: "2000-01-01" })).toEqual([{ label: "In game", value: "3433-06-01" }]);
  });

  it("gives an empty list for a session with neither date", () => {
    expect(sessionDates({})).toEqual([]);
  });
});
