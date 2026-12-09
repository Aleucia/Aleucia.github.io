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
  // The distance from a point to a shape's outline.
  const segDist = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  const outlineDist = (p, shape) => shape.circle
    ? Math.abs(Math.hypot(p[0] - shape.circle[0], p[1] - shape.circle[1]) - shape.circle[2])
    : Math.min(...shape.poly.map((a, i) => segDist(p, a, shape.poly[(i + 1) % shape.poly.length])));

  it("keeps the seals where they are at every level", () => {
    for (let level = 0; level <= 9; level++) {
      const host = document.createElement("div");
      host.innerHTML = spellGlyphSvg({ name: "Test", level, school: "Evocation" });
      const seals = [...host.querySelectorAll("circle.glyph-fill")].filter((c) => c.getAttribute("r") === "42")
        .map((c) => [+c.getAttribute("cx"), +c.getAttribute("cy")]);
      expect(seals, "level " + level).toEqual([[300, 184.53], [200, 357.735], [400, 357.735]]);
    }
  });

  it("runs every level's bold lines through all three seals", () => {
    expect(glyphLevelFigure(0).bold).toHaveLength(0);
    for (let level = 1; level <= 9; level++) {
      const bold = glyphLevelFigure(level).bold;
      Object.entries({ school: [300, 184.53], save: [200, 357.735], effect: [400, 357.735] }).forEach(([seal, centre]) => {
        const nearest = Math.min(...bold.map((shape) => outlineDist(centre, shape)));
        expect(nearest, "level " + level + " " + seal).toBeLessThan(42);
      });
    }
  });

  it("keeps every figure inside the main circle", () => {
    for (let level = 0; level <= 9; level++) {
      glyphLevelFigure(level).bold.forEach((shape) => {
        const points = shape.poly || [[shape.circle[0], shape.circle[1]]];
        const reach = shape.circle ? shape.circle[2] : 0;
        points.forEach((p) => expect(Math.hypot(p[0] - 300, p[1] - 300) + reach, "level " + level).toBeLessThanOrEqual(200.01));
      });
    }
  });

  it("gives each level from 3rd a hub with the level's star", () => {
    for (let level = 3; level <= 9; level++) {
      const over = glyphLevelFigure(level).over.join("");
      expect(over, "level " + level).toContain('r="30"');
    }
    // The hexagram is two triangles; 6th level has its three leaves, 9th six.
    expect(glyphStar(6, 2, 24)).toHaveLength(2);
    expect(glyphLevelFigure(6).over.filter((el) => el.includes("glyph-fill") && el.startsWith("<path"))).toHaveLength(3);
    expect(glyphLevelFigure(9).over.filter((el) => el.includes("glyph-fill") && el.startsWith("<path"))).toHaveLength(6);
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
    // The three seals and the hub are filled; level 3 is a bold triangle joining the seals.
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
