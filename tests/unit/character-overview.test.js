import { beforeEach, describe, expect, it } from "vitest";
import { loadScript } from "../helpers/load-script.js";

function profileWith(overrides) {
  return Object.assign({
    items: [],
    correspondence: [],
    quests: [],
    timeline: [],
    spells: [],
    relationships: {
      parent: [], partner: [], children: [], sibling: [],
      ally: [], enemy: [], groups: [], memberships: [],
    },
  }, overrides);
}

beforeEach(() => {
  loadScript("assets/js/content-store.js", { expose: ["ContentStore"] });
  loadScript("assets/js/character-page.js", { expose: ["CHARACTER_PAGE_SECTIONS"] });
  loadScript("assets/js/person-card.js");
  loadScript("assets/js/character-overview.js", { expose: ["OVERVIEW_PREVIEW_SIZE", "OVERVIEW_SECTION_PREVIEWS"] });
});

describe("character-overview.js randomSubset", () => {
  it("returns at most `count` distinct elements from the list", () => {
    const list = [1, 2, 3, 4, 5, 6];
    const picked = randomSubset(list, 3);
    expect(picked).toHaveLength(3);
    expect(new Set(picked).size).toBe(3);
    picked.forEach((n) => expect(list).toContain(n));
  });

  it("returns every element when the list is shorter than `count`", () => {
    expect(randomSubset(["a", "b"], 5).sort()).toEqual(["a", "b"]);
  });

  it("does not modify the original list", () => {
    const list = [1, 2, 3, 4];
    randomSubset(list, 2, () => 0.99);
    expect(list).toEqual([1, 2, 3, 4]);
  });

  it("uses the supplied random source", () => {
    expect(randomSubset([1, 2, 3, 4], 2, () => 0.99)).toEqual([4, 1]);
  });

  it("handles an empty or missing list", () => {
    expect(randomSubset([], 3)).toEqual([]);
    expect(randomSubset(undefined, 3)).toEqual([]);
  });
});

describe("character-overview.js overviewHeroFacts", () => {
  it("lists only the facts set on the profile, leaving out combat stats", () => {
    const facts = overviewHeroFacts({ player: "Bex", race: "Elf", level: 4, gender: "", ac: 15, hp: 50, maxHp: 71, passivePerception: 13 });
    expect(facts).toEqual([
      ["Player", "Bex"],
      ["Race", "Elf"],
      ["Level", "4"],
    ]);
  });
});

describe("character-overview.js overviewSectionKeys", () => {
  it("only includes the spell book for spellcasters", () => {
    expect(overviewSectionKeys(false)).not.toContain("spellbook");
    expect(overviewSectionKeys(true)).toContain("spellbook");
  });
});

describe("character-overview.js buildItemCard", () => {
  it("shows a thumbnail with the name, type and sub type", () => {
    const card = buildItemCard({ id: "i1", name: "Ring", image: "assets/ring.png", itemType: ["Equipment"], itemSubType: ["Ring"] });
    expect(card.className).toBe("card card--item");
    expect(card.querySelector(".card-thumb").style.backgroundImage).toContain("data/assets/ring.png");
    expect(card.querySelector(".card-title").textContent).toBe("Ring");
    expect(card.querySelector(".card-media-fact--always").textContent).toBe("Equipment · Ring");
  });

  it("uses an empty thumbnail and omits the type line when unset", () => {
    const card = buildItemCard({ id: "i2", name: "Box" });
    expect(card.querySelector(".card-thumb").className).toContain("card-thumb--empty");
    expect(card.querySelector(".card-media-fact")).toBeNull();
  });
});

describe("character-overview.js buildOverviewSection", () => {
  it("renders a heading, a preview capped at the preview size, and a button to the sub-page", () => {
    const items = [1, 2, 3, 4, 5].map((n) => ({ id: "i" + n, name: "Item " + n }));
    const section = buildOverviewSection("items", profileWith({ items }));

    expect(section.querySelector(".player-section-title").textContent).toBe("Inventory");
    expect(section.querySelectorAll(".card")).toHaveLength(OVERVIEW_PREVIEW_SIZE);
    const button = section.querySelector(".player-section-btn");
    expect(button.getAttribute("href")).toBe("character.html?section=items");
  });

  it("shows an empty state when the section has no content", () => {
    const section = buildOverviewSection("quests", profileWith({}));
    expect(section.querySelector(".empty-state")).not.toBeNull();
    expect(section.querySelector(".player-section-btn").getAttribute("href")).toBe("character.html?section=quests");
  });

  it("keeps another character's ?character= on the button", () => {
    const section = buildOverviewSection("quests", profileWith({}), "ser-gillard");
    expect(section.querySelector(".player-section-btn").getAttribute("href"))
      .toBe("character.html?character=ser-gillard&section=quests");
  });

  it("previews relationships as labelled tags", () => {
    const profile = profileWith({});
    profile.relationships.ally = ["Tom"];
    const section = buildOverviewSection("relationships", profile);
    expect([...section.querySelectorAll(".tag")].map((t) => t.textContent)).toEqual(["Tom · Ally"]);
  });

  it("previews related people as expandable cards with occupation visible", () => {
    const profile = profileWith({});
    profile.relationships.ally = ["Tom"];
    profile.relationships.people = [{
      name: "Tom", href: "world.html?table=npcs&id=tom", image: null,
      species: "Elf", gender: "Male", age: "Adult", occupation: "Smith", label: "Ally",
    }];
    const section = buildOverviewSection("relationships", profile);
    const card = section.querySelector(".card--person-media");
    expect(card.querySelector(".card-title").textContent).toBe("Tom");
    expect(card.querySelector(".card-media-fact--always").textContent).toBe("Smith");
    expect(card.querySelector(".card-media-facts").textContent).toContain("Species: Elf");
    expect(section.querySelector(".tag")).toBeNull();
  });

  it("shows the two most recent journal entries in chronological order", () => {
    const timeline = [0, 1, 2, 3].map((n) => ({ heading: "Session " + n, text: "..." }));
    const section = buildOverviewSection("timeline", profileWith({ timeline }));
    const headings = [...section.querySelectorAll(".timeline-entry-heading")].map((h) => h.textContent);
    expect(headings).toEqual(["Session 2", "Session 3"]);
  });
});

describe("character-overview.js spell book preview", () => {
  it("shows an empty state with no spells", () => {
    const section = buildOverviewSection("spellbook", profileWith({}));
    expect(section.querySelector(".empty-state")).not.toBeNull();
  });

  it("lists every prepared spell, and only those", () => {
    const spells = [1, 2, 3, 4, 5].map((n) => ({ id: "s" + n, name: "Spell " + n, level: 1, prepared: n !== 3 }));
    const section = buildOverviewSection("spellbook", profileWith({ spells }));
    const names = [...section.querySelectorAll(".spell-card .card-title")].map((t) => t.textContent.replace("Prepared", "").trim());
    expect(names).toEqual(["Spell 1", "Spell 2", "Spell 4", "Spell 5"]);
  });

  it("shows an empty state when spells are known but none are prepared", () => {
    const spells = [{ id: "s1", name: "Blade Ward", level: 0, prepared: false }];
    const section = buildOverviewSection("spellbook", profileWith({ spells }));
    expect(section.querySelector(".empty-state")).not.toBeNull();
  });
});
