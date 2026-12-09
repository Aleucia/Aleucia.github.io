import { beforeEach, describe, expect, it } from "vitest";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => loadScript("assets/js/back-link.js"));

describe("back-link.js backLabelFor", () => {
  it("names your own character overview My Character", () => {
    expect(backLabelFor("/character.html")).toBe("My Character");
  });

  it("names another character's overview Character", () => {
    expect(backLabelFor("/character.html?character=aerin")).toBe("Character");
  });

  it("names a character sub-page after its section", () => {
    expect(backLabelFor("/character.html?section=items")).toBe("Inventory");
    expect(backLabelFor("/character.html?character=aerin&section=spellbook")).toBe("Spell Book");
  });

  it("still names world tables after the table", () => {
    expect(backLabelFor("/world.html?table=npcs")).toBe("People");
  });
});
