import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  localStorage.clear();
  loadScript("assets/js/spell-glyph.js");
  loadScript("assets/js/spell-sigil.js");
  loadScript("assets/js/character-page.js");
});

describe("character-page.js characterSlug", () => {
  it("lowercases and hyphenates a multi-word name", () => {
    expect(characterSlug("Ser Gillard")).toBe("ser-gillard");
  });

  it("leaves an already-lowercase single word alone", () => {
    expect(characterSlug("aerin")).toBe("aerin");
  });
});

describe("character-page.js characterPageHref", () => {
  it("is the bare page for the session's own overview", () => {
    expect(characterPageHref(null)).toBe("character.html");
  });

  it("adds the section and character when given", () => {
    expect(characterPageHref(null, "items")).toBe("character.html?section=items");
    expect(characterPageHref("aerin")).toBe("character.html?character=aerin");
    expect(characterPageHref("aerin", "items")).toBe("character.html?character=aerin&section=items");
  });
});

describe("character-page.js renderSpellbook", () => {
  const spells = [
    { id: "a", name: "Blade Ward", level: 0, school: "Abjuration", castingTime: "1 Action", prepared: true },
    {
      id: "b", name: "Sleep", level: 1, school: "Enchantment", castingTime: "1 Action",
      range: "90 feet", components: "V, S, M", duration: "1 minute", concentration: true,
      description: "Sends creatures to sleep.",
    },
  ];

  it("shows an empty state with no spells", () => {
    const body = document.createElement("div");
    renderSpellbook({ spells: [] }, body);
    expect(body.querySelector(".empty-state")).not.toBeNull();
  });

  it("lists spells as rows under a column header", () => {
    const body = document.createElement("div");
    renderSpellbook({ spells }, body);
    expect([...body.querySelectorAll(".spell-header .spell-cell")].map((h) => h.textContent))
      .toEqual(["Level", "Name", "Casting Time", "Duration", "Range"]);
    expect(body.querySelectorAll(".spell-card")).toHaveLength(2);
    const [ward, sleep] = body.querySelectorAll(".spell-card");
    expect(ward.querySelector(".spell-level").textContent).toBe("Cantrip");
    expect(sleep.querySelector(".spell-level").textContent).toBe("1st");
  });

  it("marks prepared spells and shows stats and rules text when expanded", () => {
    const body = document.createElement("div");
    renderSpellbook({ spells }, body);
    const [ward, sleep] = body.querySelectorAll(".spell-card");
    expect(ward.querySelector(".spell-prepared")).not.toBeNull();
    expect(sleep.querySelector(".spell-prepared")).toBeNull();
    expect(sleep.querySelector(".spell-meta").textContent).toBe("Enchantment · Concentration");
    expect(sleep.querySelector(".spell-row .spell-range").textContent).toBe("90 feet");
    const stats = [...sleep.querySelectorAll(".spell-stats div")].map((d) => d.textContent);
    expect(stats).toContain("ComponentsV, S, M");
    expect(sleep.querySelector(".spell-description").textContent).toBe("Sends creatures to sleep.");
  });

  it("shows the spell's generated writing circle in the expanded view", () => {
    const body = document.createElement("div");
    renderSpellbook({ spells: [{ ...spells[1], id: "3-mechanics/cli/spells/sleep-xphb" }] }, body);
    const img = body.querySelector(".spell-details img.spell-circle");
    expect(img.getAttribute("src")).toBe("assets/spell-circles/sleep-xphb.svg");
    expect(img.alt).toBe("Sleep spell writing circle");
    img.dispatchEvent(new Event("error"));
    expect(body.querySelector(".spell-circle")).toBeNull();
  });

  it("fetches a spell's circle when its card opens, even while the glyph is showing", () => {
    localStorage.setItem("aleucia.spellNotation", "glyph");
    const body = document.createElement("div");
    renderSpellbook({ spells: [{ ...spells[1], id: "3-mechanics/cli/spells/sleep-xphb" }] }, body);
    const card = body.querySelector(".spell-card");
    const img = card.querySelector("img.spell-circle");
    expect(img.loading).toBe("lazy");
    card.open = true;
    card.dispatchEvent(new Event("toggle"));
    expect(img.loading).toBe("eager");
  });

  it("switches every spell between wizard, glyph and sigil notation, wizard by default", () => {
    const body = document.createElement("div");
    renderSpellbook({ spells }, body);
    const list = body.querySelector(".spell-list");
    expect(list.dataset.notation).toBe("wizard");
    expect(body.querySelectorAll(".spell-notation svg.spell-glyph")).toHaveLength(2);
    expect(body.querySelectorAll(".spell-notation svg.spell-sigil")).toHaveLength(2);
    const [wizard, glyph, sigil] = body.querySelectorAll(".notation-toggle button");
    expect(sigil.textContent).toBe("Sigil");
    expect(wizard.getAttribute("aria-pressed")).toBe("true");
    glyph.click();
    expect(list.dataset.notation).toBe("glyph");
    expect(glyph.getAttribute("aria-pressed")).toBe("true");
    expect(wizard.getAttribute("aria-pressed")).toBe("false");

    // The choice is remembered for the next page load.
    const again = document.createElement("div");
    renderSpellbook({ spells }, again);
    expect(again.querySelector(".spell-list").dataset.notation).toBe("glyph");

    sigil.click();
    expect(list.dataset.notation).toBe("sigil");
    expect(glyph.getAttribute("aria-pressed")).toBe("false");
    const third = document.createElement("div");
    renderSpellbook({ spells }, third);
    expect(third.querySelector(".spell-list").dataset.notation).toBe("sigil");
  });

  it("renders ## subheadings in spell descriptions and drops a dangling one", () => {
    const body = document.createElement("div");
    const description = "Intro.\n\n## Combat\n\nAn ally.\n\n## Summary";
    renderSpellbook({ spells: [{ ...spells[1], description }] }, body);
    const desc = body.querySelector(".spell-description");
    expect([...desc.children].map((n) => n.tagName + ":" + n.textContent)).toEqual([
      "P:Intro.", "H4:Combat", "P:An ally."
    ]);
  });

  it("trims the collapsed duration but keeps the full one when expanded", () => {
    const mk = (duration) => {
      const body = document.createElement("div");
      renderSpellbook({ spells: [{ id: "x", name: "X", level: 1, duration }] }, body);
      return body.querySelector(".spell-card");
    };
    expect(mk("Instantaneous").querySelector(".spell-row .spell-duration").textContent).toBe("");
    const conc = mk("Concentration, up to 10 minutes");
    expect(conc.querySelector(".spell-row .spell-duration").textContent).toBe("Up to 10 minutes");
    expect(conc.querySelector(".spell-stats").textContent).toContain("Concentration, up to 10 minutes");
    expect(mk("8 hours").querySelector(".spell-row .spell-duration").textContent).toBe("8 hours");
  });

  it("toggles open from the name bar", () => {
    const body = document.createElement("div");
    renderSpellbook({ spells }, body);
    const card = body.querySelector(".spell-card");
    expect(card.tagName).toBe("DETAILS");
    expect(card.querySelector("summary.spell-row")).not.toBeNull();
  });
});

describe("character-page.js session journal entries", () => {
  const xp = {
    columns: ["Encounter", "encounter xp", "Jeff", "Petra"],
    rows: [
      ["Ruins", "600", "100", "200"],
      ["Shipwreck", "300", "60", ""],
      ["TOTAL", "", "160", "200"],
    ],
  };
  const entry = { heading: "Session 1", summary: "Short.", href: "session.html?id=s1", xp, attendees: ["Petra"] };

  beforeEach(() => {
    loadScript("assets/js/character-data.js");
  });
  afterEach(() => {
    delete globalThis.getSession;
  });

  function logInAs(name) {
    globalThis.getSession = () => ({ username: name });
  }

  it("shows only the summary and a button to the full account", () => {
    logInAs("Petra");
    const item = timelineEntry(entry, 0);
    expect(item.querySelector(".timeline-entry-summary").textContent).toBe("Short.");
    expect(item.querySelector("button")).toBeNull();
    expect(item.querySelector(".timeline-entry-details")).toBeNull();
    expect(item.querySelector(".xp-table")).toBeNull();
    const link = item.querySelector("a.timeline-entry-link");
    expect(link.getAttribute("href")).toBe("session.html?id=s1");
    expect(link.textContent).toBe("Read the full account");
  });

  it("shows the in-game and real-world dates under the heading", () => {
    const dated = { ...entry, dates: [{ label: "In game", value: "3433-05-14" }, { label: "Played", value: "2025-06-22" }] };
    const parts = [...timelineEntry(dated, 0).querySelectorAll(".timeline-entry-dates .session-date")].map((d) => d.textContent);
    expect(parts).toEqual(["In game 3433-05-14", "Played 2025-06-22"]);
  });

  it("shows the XP the logged-in character earned that session", () => {
    logInAs("Jeff");
    expect(timelineEntry(entry, 0).querySelector(".timeline-entry-xp").textContent).toBe("160 XP earned");
  });

  it("shows no XP line for a character not in the ledger, or with no one logged in", () => {
    logInAs("Aerin");
    expect(timelineEntry(entry, 0).querySelector(".timeline-entry-xp")).toBeNull();
    delete globalThis.getSession;
    expect(timelineEntry(entry, 0).querySelector(".timeline-entry-xp")).toBeNull();
  });
});

describe("character-page.js xpTable", () => {
  const xp = {
    columns: ["Encounter", "encounter xp", "Jeff", "Petra"],
    rows: [
      ["Ruins", "600", "100", "200"],
      ["Shipwreck", "300", "60", ""],
      ["TOTAL", "", "160", "200"],
    ],
  };

  it("renders encounters in the body and the TOTAL row in the footer", () => {
    const table = xpTable(xp).querySelector("table.xp-table");
    expect([...table.querySelectorAll("thead th")].map((th) => th.textContent)).toEqual(xp.columns);
    expect(table.querySelectorAll("tbody tr")).toHaveLength(2);
    expect([...table.querySelectorAll("tfoot tr > *")].map((c) => c.textContent)).toEqual(["TOTAL", "", "160", "200"]);
  });

  it("highlights the given character's column", () => {
    const own = [...xpTable(xp, "Petra").querySelectorAll(".xp-table-own")].map((c) => c.textContent);
    expect(own).toEqual(["Petra", "200", "", "200"]);
  });
});
