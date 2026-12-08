import { beforeEach, describe, expect, it } from "vitest";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  loadScript("assets/js/crafting-planner.js");
});

const items = [
  { id: "i-iron", name: "Iron" },
  { id: "i-coal", name: "Coal" },
  { id: "i-book", name: "Smithing Primer" },
];

const recipes = [
  {
    id: "r-sword", name: "Recipe - Longsword", recipeSource: "Default", craftingTier: "Novice",
    crafter: ["Blacksmith"], baseSuccess: 75,
    ingredients: [{ name: "Iron", item: "i-iron", qty: 5, required: true }, { name: "Leather Scrap", qty: 1, required: false }],
    output: [{ name: "Longsword", qty: 1 }],
  },
  {
    id: "r-iron", name: "Recipe - Iron", recipeSource: "Default", craftingTier: "Novice",
    crafter: ["Blacksmith", "Miller"], baseSuccess: 85,
    ingredients: [{ name: "Iron Ore", qty: 3, required: true }, { name: "Coal", item: "i-coal", qty: 4, required: true }],
    output: [{ name: "Iron", qty: 1 }],
  },
  {
    id: "r-plate", name: "Recipe - Plate", recipeSource: "Default", craftingTier: "Advanced",
    crafter: ["Blacksmith"], ingredients: [], output: [{ name: "Plate Armor", qty: 1 }],
  },
  {
    id: "r-secret", name: "Recipe - Secret", recipeSource: "Manual", craftingTier: "Novice",
    crafter: ["Blacksmith"], ingredients: [], output: [{ name: "Secret Blade", qty: 1 }],
  },
];

const books = [
  { id: "i-book", name: "Smithing Primer", recipes: [{ id: "r-nails", name: "Recipe - Nails", craftingTier: "Novice", crafter: ["Blacksmith"], ingredients: [{ name: "Iron", qty: 1, required: true }], output: [{ name: "Nails", qty: 20 }] }] },
];

const record = { id: "c1", craftingSkills: [{ profession: "Blacksmith", tier: "Novice" }] };
const edges = [
  { subject: "c1", type: "owns", object: "i-iron", qty: 3 },
  { subject: "c1", type: "owns", object: "i-coal", qty: 8 },
  { subject: "c1", type: "owns", object: "i-book" },
  { subject: "other", type: "owns", object: "i-iron", qty: 50 },
];

describe("crafting-planner.js", () => {
  it("counts held quantities from owns edges, defaulting to 1", () => {
    expect(buildCraftInventory(record, edges, items)).toEqual({
      iron: { name: "Iron", qty: 3 },
      coal: { name: "Coal", qty: 8 },
      "smithing primer": { name: "Smithing Primer", qty: 1 },
    });
  });

  it("follows the tier rules for attempts and modifiers", () => {
    const skills = [{ profession: "Blacksmith", tier: "Competent" }];
    expect(craftAttempt({ crafter: ["Blacksmith"], craftingTier: "Advanced", baseSuccess: 50 }, skills))
      .toEqual({ ok: true, profession: "Blacksmith", modifier: -20, chance: 30, stretch: true });
    expect(craftAttempt({ crafter: ["Blacksmith"], craftingTier: "Novice", baseSuccess: 85 }, skills).chance).toBe(95);
    expect(craftAttempt({ crafter: ["Blacksmith"], craftingTier: "Master" }, skills).ok).toBe(false);
    expect(craftAttempt({ crafter: ["Baker"], craftingTier: "Novice" }, skills).ok).toBe(false);
  });

  it("knows Default recipes its professions reach and recipes in owned books, not unowned Manual ones", () => {
    const known = collectCraftRecipes(record, edges, recipes, books).map((r) => r.id).sort();
    expect(known).toEqual(["r-iron", "r-nails", "r-sword"]);
  });

  it("works out have / need / missing, ignoring optional ingredients for readiness", () => {
    const check = checkCraftRecipe(recipes[0], buildCraftInventory(record, edges, items));
    expect(check.rows).toEqual([
      { name: "Iron", need: 5, have: 3, missing: 2, required: true },
      { name: "Leather Scrap", need: 1, have: 0, missing: 1, required: false },
    ]);
    expect(check.ready).toBe(false);
    expect(check.missingCount).toBe(1);
  });

  it("lists craftable things ready-first and links missing ingredients to their own plans", () => {
    const planner = buildCraftPlanner(record, edges, items, recipes, books);
    expect(planner.targets.map((t) => [t.name, t.ready])).toEqual([
      ["Nails", true],
      ["Iron", false],
      ["Longsword", false],
    ]);
    expect(planner.byName.iron.recipes[0].recipe.id).toBe("r-iron");
  });
});
