import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  loadScript("assets/js/spell-glyph.js");
  loadScript("assets/js/spell-sigil.js");
});

const fireball = {
  id: "3-mechanics/cli/spells/fireball-xphb", name: "Fireball", level: 3, school: "Evocation",
  castingTime: "1 Action", range: "150 feet", components: "V, S, M (a ball of bat guano and sulfur)",
  duration: "Instantaneous",
  description: "Each creature in a 20-foot-radius Sphere centered on that point makes a Dexterity saving throw, " +
    "taking 8d6 Fire damage on a failed save or half as much damage on a successful one."
};

function draw(spell) {
  const host = document.createElement("div");
  host.innerHTML = spellSigilSvg(spell, spell.id || spell.name);
  return host.querySelector("svg.spell-sigil");
}

describe("spell-sigil.js spellSigilSvg", () => {
  it("writes the level, duration, range, area, components, casting time and save", () => {
    const svg = draw(fireball);
    expect(svg.dataset.school).toBe("evocation");
    expect(svg.querySelector("title").textContent).toBe("Fireball spell sigil");
    expect(svg.querySelectorAll(".sigil-node")).toHaveLength(3);
    expect(svg.querySelectorAll(".sigil-band")).toHaveLength(0);
    expect(svg.querySelectorAll(".sigil-chevron")).toHaveLength(4);
    expect(svg.querySelector(".sigil-figure").dataset.area).toBe("Sphere");
    expect(svg.querySelectorAll(".sigil-target")).toHaveLength(0);
    expect(svg.querySelector(".sigil-tether")).toBeNull();
    expect([...svg.querySelectorAll(".sigil-mark")].map((m) => m.dataset.component))
      .toEqual(["verbal", "somatic", "material"]);
    const core = svg.querySelector(".sigil-core");
    expect(core.dataset.action).toBe("Action");
    expect(core.dataset.save).toBe("Dexterity");
    expect(svg.querySelector("desc").textContent).toContain("3 rim nodes (level), 0 bands (duration), 4 chevrons (range)");
  });

  it("draws concentration, longer durations, targets and costly materials", () => {
    const svg = draw({
      id: "x/hold", name: "Hold", level: 2, school: "Enchantment", castingTime: "1 Bonus Action", range: "Touch",
      components: "V, M (a gem worth 50 GP)", duration: "Concentration, up to 1 hour", concentration: true,
      description: "Two creatures you can see make a Wisdom saving throw."
    });
    expect(svg.querySelectorAll(".sigil-band")).toHaveLength(2);
    expect(svg.querySelectorAll(".sigil-chevron")).toHaveLength(1);
    expect(svg.querySelector(".sigil-tether")).not.toBeNull();
    expect([...svg.querySelectorAll(".sigil-target")].map((t) => t.dataset.target)).toEqual(["You can see", "You can see"]);
    expect([...svg.querySelectorAll(".sigil-mark")].map((m) => m.dataset.component)).toEqual(["verbal", "costly material"]);
    expect(svg.querySelector(".sigil-core").dataset.action).toBe("Bonus Action");
  });

  it("draws a cantrip without nodes and the same sigil every time", () => {
    const cantrip = { ...fireball, id: "x/spark", level: 0 };
    expect(draw(cantrip).querySelectorAll(".sigil-node")).toHaveLength(0);
    expect(spellSigilSvg(fireball, fireball.id)).toBe(spellSigilSvg(fireball, fireball.id));
  });

  it("gives each school its own hand", () => {
    const schools = ["Abjuration", "Conjuration", "Divination", "Enchantment", "Evocation", "Illusion", "Necromancy",
      "Transmutation"];
    const rims = schools.map((school) => {
      const svg = draw({ ...fireball, school });
      expect(svg.dataset.school).toBe(school.toLowerCase());
      return svg.querySelector(".sigil-rim").innerHTML;
    });
    expect(new Set(rims).size).toBe(schools.length);
    // Necromancy, Illusion and Evocation are filtered: glow, blur, heat haze.
    expect(draw({ ...fireball, school: "Evocation" }).querySelector("feTurbulence")).not.toBeNull();
    expect(draw({ ...fireball, school: "Illusion" }).querySelector("feGaussianBlur")).not.toBeNull();
    expect(draw({ ...fireball, school: "Necromancy" }).querySelector("filter")).not.toBeNull();
  });

  it("carves Necromancy's rim with the spell's name in runes", () => {
    expect(sigilRunes("Speak with Dead")).toEqual(["sowilo", "pertho", "ehwaz", "ansuz", "kaunan", "sep", "wunjo",
      "isa", "thurisaz", "sep", "dagaz", "ehwaz", "ansuz", "dagaz"]);
    expect(sigilRunes("Ring of Thorns")).toEqual(["raido", "isa", "ingwaz", "sep", "othala", "fehu", "sep", "thurisaz",
      "othala", "raido", "naudiz", "sowilo"]);
    expect(sigilRunes("")).toEqual(["death"]);
    const svg = draw({ ...fireball, school: "Necromancy" });
    expect(svg.querySelector(".sigil-rim").innerHTML).toContain("M-4 10V-10M-4 -3L4 -9M-4 3L4 -3"); // Fehu, for the F of Fireball
    expect(svg.querySelectorAll(".sigil-rim .sigil-node")).toHaveLength(3);
  });

  it("raises the Helm of Awe over Necromancy's sigil, one parameter per arm, nothing outside the circle", () => {
    const svg = draw({ ...fireball, school: "Necromancy", concentration: true, duration: "Concentration, up to 1 minute" });
    const arms = [...svg.querySelectorAll(".sigil-arm")];
    expect(arms.map((a) => a.dataset.param)).toEqual(["casting time", "range", "area", "duration", "components", "save",
      "effect", "target"]);
    const bars = (param) => svg.querySelector(`.sigil-arm[data-param="${param}"]`).querySelectorAll(".sigil-bar").length;
    expect(bars("range")).toBe(4);
    expect(bars("area")).toBe(2);
    expect(bars("duration")).toBe(1);
    expect(svg.querySelector('.sigil-arm[data-param="duration"]').dataset.value).toBe("Concentration, Minutes");
    expect([...svg.querySelectorAll(".sigil-rune")].map((r) => r.dataset.rune)).toEqual(["ansuz", "mannaz", "fehu"]);
    expect(svg.querySelector('.sigil-arm[data-param="save"]').dataset.value).toBe("Dexterity");
    // The shared marks are drawn beneath the Helm as in every school.
    ["sigil-band", "sigil-chevron", "sigil-figure", "sigil-mark", "sigil-core", "sigil-tether"].forEach((name) =>
      expect(svg.querySelector("." + name), name).not.toBeNull());
    // Its level is set into the runic band, which is outermost: no outer band, no scaling.
    expect(svg.querySelector(".sigil-outer")).toBeNull();
    expect(svg.querySelectorAll(".sigil-node")).toHaveLength(3);
    // Nothing runs off the rim: its only round marks are the two-dot word separators.
    [...svg.querySelectorAll(".sigil-rim circle")].forEach((c) => expect(c.getAttribute("r")).toBe("1.8"));
  });

  it("holds every other school inside an outer band", () => {
    ["Abjuration", "Conjuration", "Divination", "Enchantment", "Evocation", "Illusion", "Transmutation"].forEach((school) => {
      const svg = draw({ ...fireball, school });
      expect(svg.querySelector(".sigil-outer"), school).not.toBeNull();
      // Everything else is drawn scaled down within it.
      const scaled = [...svg.querySelectorAll('g[transform*="scale(0.86)"]')];
      [".sigil-rim", ".sigil-node", ".sigil-flourish", ".sigil-core", ".sigil-mark"].forEach((sel) =>
        svg.querySelectorAll(sel).forEach((el) => expect(scaled.some((g) => g.contains(el)), school + sel).toBe(true)));
    });
  });

  it("produces a sigil for every spell in spells.json", () => {
    const spells = JSON.parse(readFileSync("data/spells.json", "utf-8"));
    const ids = new Set();
    spells.forEach((spell) => {
      const markup = spellSigilSvg(spell, spell.id);
      expect(markup, spell.name).not.toMatch(/NaN|undefined/);
      const svg = draw(spell);
      expect(svg.querySelectorAll(".sigil-node"), spell.name).toHaveLength(spell.level);
      const filter = svg.querySelector("filter");
      if (filter) {
        expect(ids.has(filter.id), spell.name).toBe(false);
        ids.add(filter.id);
      }
    });
  });
});
