import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  loadScript("assets/js/spell-glyph.js");
});

const fireball = {
  id: "3-mechanics/cli/spells/fireball-xphb", name: "Fireball", level: 3, school: "Evocation",
  castingTime: "1 Action", range: "150 feet", components: "V, S, M (a ball of bat guano and sulfur)",
  duration: "Instantaneous",
  description: "A bright streak flashes from you to a point you choose within range and then blossoms " +
    "with a low roar into a fiery explosion. Each creature in a 20-foot-radius Sphere centered on that " +
    "point makes a Dexterity saving throw, taking 8d6 Fire damage on a failed save or half as much damage " +
    "on a successful one."
};

describe("spell-glyph.js spellGlyphAttributes", () => {
  it("reads every attribute from the spell's stats and rules text", () => {
    const a = spellGlyphAttributes(fireball);
    expect(a.level).toBe(3);
    expect(a.school).toBe("Evocation");
    expect(a.action).toEqual({ value: "Action" });
    expect(a.range).toEqual({ value: "Feet", count: 150 });
    expect(a.area).toEqual({ value: "Sphere", count: 20 });
    expect(a.components).toEqual({ verbal: true, somatic: true, material: "Material", focus: "None" });
    expect(a.duration).toEqual({ value: "Instantaneous" });
    expect(a.save).toEqual({ value: "Dexterity" });
    expect(a.effect).toEqual({ value: "Aggressive", partial: true });
    expect(a.target).toEqual({ value: "Area" });
  });

  it("handles reactions, ritual casting times, concentration and costly materials", () => {
    const a = spellGlyphAttributes({
      name: "Find Familiar", level: 1, school: "Conjuration", castingTime: "1 hour unless cast as a ritual",
      range: "10 feet", components: "V, S, M (burning incense worth 10+ GP)", duration: "Concentration, up to 10 minutes",
      concentration: true, ritual: true, description: "You gain the service of a familiar."
    });
    expect(a.action).toEqual({ value: "Hours", count: 1 });
    expect(a.components.material).toBe("Expensive Material");
    expect(a.duration).toEqual({ value: "Minutes", count: 10 });
    expect(a.effect.value).toBe("Summoning");
    const ring = spellGlyphRing(a);
    expect(ring.action).toEqual(["#1", "action:Hours", "ritual"]);
    expect(ring.duration).toEqual(["concentration", "#10", "duration:Minutes"]);
    expect(ring.components).toEqual(["verbal", "somatic", "material", "costly"]);
    expect(spellGlyphAttributes({ name: "Shield", level: 1, castingTime: "1 Reaction" }).action.value).toBe("Reaction");
  });

  it("takes whichever of a save or a spell attack the rules text names first", () => {
    const a = spellGlyphAttributes({ name: "Ice Knife", level: 1, description:
      "Make a ranged spell attack. Each creature within 5 feet makes a Dexterity saving throw." });
    expect(a.save.value).toBe("Ranged Attack");
  });
});

describe("spell-glyph.js glyphLevelGeometry", () => {
  const bold = (level) => glyphLevelGeometry(level).filter((el) => el.includes('stroke-width="4.5"'));
  it("writes the level as the structure inside the main circle", () => {
    expect(bold(0)).toHaveLength(0);
    expect(bold(1)).toEqual([expect.stringMatching(/^<circle .*r="115.47"/)]);
    expect(bold(2)).toHaveLength(2);
    for (let level = 3; level <= 9; level++) {
      const polygon = bold(level);
      expect(polygon, "level " + level).toHaveLength(1);
      expect(polygon[0].match(/points="([^"]*)"/)[1].split(" "), "level " + level).toHaveLength(level);
    }
    // From 3rd level: one spoke per side, a leaf on every corner without a seal,
    // and the hub holds the level's star (the hexagram is two triangles).
    for (let level = 3; level <= 9; level++) {
      const parts = glyphLevelGeometry(level);
      expect(parts.filter((el) => el.startsWith("<line")), "level " + level).toHaveLength(level);
      expect(parts.filter((el) => el.includes('class="glyph-fill" stroke-width="2.5" d=')), "level " + level)
        .toHaveLength(level - 3);
    }
    // 12-gon of the ring band + the bold polygon + the hub's star.
    expect(glyphLevelGeometry(4).filter((el) => el.startsWith("<polygon"))).toHaveLength(3);
    expect(glyphLevelGeometry(6).filter((el) => el.startsWith("<polygon"))).toHaveLength(4);
  });

  it("sits the seals on the level figure's lines", () => {
    // Cantrip to 2nd: on the circle through the seals.
    expect(glyphSealCentres(0).school.map(Math.round)).toEqual([300, 185]);
    // 3rd: on the triangle's corners.
    const triangle = glyphRegular(3, 155, 0).map((p) => p.map(Math.round));
    const c3 = glyphSealCentres(3);
    expect([c3.school, c3.effect, c3.save].map((p) => p.map(Math.round))).toEqual(triangle);
    // Higher levels: on the polygon's corners, spaced as evenly as the count allows.
    expect(glyphSealCorners(6)).toEqual({ school: 0, effect: 2, save: 4 });
    expect(glyphSealCorners(7)).toEqual({ school: 0, effect: 2, save: 5 });
    for (let level = 4; level <= 9; level++) {
      Object.values(glyphSealCentres(level)).forEach((p) => {
        const r = Math.hypot(p[0] - 300, p[1] - 300);
        expect(r, "level " + level).toBeLessThanOrEqual(155.001);
        expect(r, "level " + level).toBeGreaterThanOrEqual(155 * Math.cos(Math.PI / level) - 0.001);
      });
    }
  });
});

describe("spell-glyph.js glyphNumeral", () => {
  it("writes counts as Cistercian numerals, one corner per digit", () => {
    // 1: a bar from the staff's top to the right; 10: the same to the left;
    // 100: from its foot to the right; 1000: from its foot to the left.
    expect(glyphNumeral(1).d).toBe("M0 -16L0 16M0 -16L8 -16");
    expect(glyphNumeral(10).d).toBe("M0 -16L0 16M0 -16L-8 -16");
    expect(glyphNumeral(100).d).toBe("M0 -16L0 16M0 16L8 16");
    expect(glyphNumeral(1000).d).toBe("M0 -16L0 16M0 16L-8 16");
    // 6 is the detached upright; 150 is 5 tens and 1 hundred.
    expect(glyphNumeral(6).d).toBe("M0 -16L0 16M8 -16L8 -7");
    expect(glyphNumeral(150).d).toBe("M0 -16L0 16M0 -16L-8 -16M0 -7L-8 -16M0 16L8 16");
  });
});

describe("spell-glyph.js spellGlyphSvg", () => {
  it("draws the level's tiers, the inner sigils and the ring", () => {
    const host = document.createElement("div");
    host.innerHTML = spellGlyphSvg(fireball, fireball.id);
    const svg = host.querySelector("svg.spell-glyph");
    expect(svg.querySelector("title").textContent).toBe("Fireball spell glyph");
    expect(svg.querySelector("desc").textContent).toContain("Save: Dexterity");
    // The three seals and the hub are filled; level 3 is a bold triangle inside the main circle.
    expect([...svg.querySelectorAll("circle.glyph-fill")].filter((c) => !c.closest(".glyph-sigil"))).toHaveLength(3 + 1);
    expect([...svg.querySelectorAll("polygon")].filter((p) => p.getAttribute("stroke-width") === "4.5")
      .map((p) => p.getAttribute("points").split(" ").length)).toEqual([3]);
    expect([...svg.querySelectorAll(".glyph-sigil")].filter((g) => !g.closest(".glyph-ring-slot")).map((g) => g.dataset.sigil))
      .toEqual(["school Evocation", "save Dexterity", "effect Aggressive", "partial"]);
    svg.querySelectorAll(".glyph-sigil path").forEach((path) => expect(path.getAttribute("d")).not.toMatch(/NaN|undefined/));
    const ring = [...svg.querySelectorAll(".glyph-ring-slot")].map((slot) =>
      [...slot.querySelectorAll(".glyph-sigil")].map((g) => g.dataset.sigil));
    expect(ring).toEqual([
      ["verbal", "somatic", "material"], ["#20", "area:Sphere"], ["duration:Instantaneous"],
      ["#150", "range:Feet"], ["target:Area"], ["action:Action"]
    ]);
    expect(svg.querySelector("text")).toBeNull();
  });

  it("produces a glyph for every spell in spells.json", () => {
    const spells = JSON.parse(readFileSync("data/spells.json", "utf-8"));
    spells.forEach((spell) => {
      const host = document.createElement("div");
      host.innerHTML = spellGlyphSvg(spell, spell.id);
      expect(host.querySelectorAll(".glyph-ring-slot"), spell.name).toHaveLength(6);
      host.querySelectorAll("path").forEach((path) => expect(path.getAttribute("d"), spell.name).not.toMatch(/NaN|undefined/));
      expect(host.textContent, spell.name).not.toContain("undefined");
      expect(host.querySelectorAll(".glyph-sigil").length, spell.name).toBeGreaterThanOrEqual(spell.school ? 9 : 8);
    });
  });
});
