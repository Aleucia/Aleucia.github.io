import { beforeEach, describe, expect, it } from "vitest";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  loadScript("assets/js/relationship-graph.js");
});

describe("relationship-graph.js collectEdgesForEntity", () => {
  const relationshipTypes = {
    parent: { inverse: "child" },
    child: { inverse: "parent" },
    ally: { symmetric: true },
    owns: {}, // no inverse, not symmetric
  };

  it("includes every edge where the entity is the subject", () => {
    const edges = [{ subject: "c1", type: "owns", object: "item1" }];
    const relevant = collectEdgesForEntity("c1", edges, relationshipTypes);
    expect(relevant).toHaveLength(1);
    expect(relevant[0]).toMatchObject({ otherId: "item1", outgoing: true });
  });

  it("excludes an edge where the entity is only the object of a type with a registered inverse (already synthesized on the subject side)", () => {
    const edges = [{ subject: "p1", type: "parent", object: "c1" }];
    expect(collectEdgesForEntity("c1", edges, relationshipTypes)).toHaveLength(0);
  });

  it("excludes an edge where the entity is only the object of a symmetric type", () => {
    const edges = [{ subject: "c2", type: "ally", object: "c1" }];
    expect(collectEdgesForEntity("c1", edges, relationshipTypes)).toHaveLength(0);
  });

  it("includes an edge where the entity is the object of a type with neither inverse nor symmetric flag", () => {
    const edges = [{ subject: "npc1", type: "owns", object: "c1" }];
    const relevant = collectEdgesForEntity("c1", edges, relationshipTypes);
    expect(relevant).toHaveLength(1);
    expect(relevant[0]).toMatchObject({ otherId: "npc1", outgoing: false });
  });

  it("excludes edges that don't involve the entity at all", () => {
    const edges = [{ subject: "x", type: "owns", object: "y" }];
    expect(collectEdgesForEntity("c1", edges, relationshipTypes)).toHaveLength(0);
  });
});

describe("relationship-graph.js truncateLabel", () => {
  it("leaves short labels untouched", () => {
    expect(truncateLabel("Aerin")).toBe("Aerin");
  });

  it("truncates labels over 14 characters with an ellipsis", () => {
    expect(truncateLabel("Ser Gillard the Bold")).toBe("Ser Gillard t…");
    expect(truncateLabel("Ser Gillard the Bold").length).toBe(14);
  });

  it("returns an empty string for a falsy label", () => {
    expect(truncateLabel("")).toBe("");
    expect(truncateLabel(undefined)).toBe("");
  });
});

describe("relationship-graph.js renderRelationshipGraph table filter", () => {
  const edges = [
    { subject: "c1", type: "ally", object: "n1" },
    { subject: "c1", type: "member", object: "o1" },
    { subject: "c1", type: "owns", object: "i1" },
    { subject: "c1", type: "owns", object: "letter1" },
  ];
  const typesFile = { relationshipTypes: { ally: { symmetric: true }, member: {}, owns: {} } };
  const index = new Map([
    ["c1", { name: "Aerin", table: "characters", image: "a.png" }],
    ["n1", { name: "Tom", table: "npcs", image: "t.png" }],
    ["o1", { name: "The Guild", table: "organisations", image: "g.png" }],
    ["i1", { name: "Sword", table: "items", image: "s.png" }],
  ]);

  beforeEach(() => {
    globalThis.ContentStore = {
      getTable: (name) => Promise.resolve(name === "relationships" ? edges : typesFile),
      getEntityIndex: () => Promise.resolve(index),
      getEntityHref: (id) => ({ url: "#" + id, label: index.get(id).name }),
      PLACEHOLDER_IMAGE: "placeholder.png",
    };
  });

  const nodeLabels = (container) =>
    [...container.querySelectorAll("text")].map((t) => t.textContent);

  it("keeps only people and groups when limited to those tables", async () => {
    const container = document.createElement("div");
    await renderRelationshipGraph(container, "c1", "Aerin", { tables: ["characters", "npcs", "organisations"] });
    const labels = nodeLabels(container).join(" ");
    expect(labels).toContain("Tom");
    expect(labels).toContain("The Guild");
    expect(labels).not.toContain("Sword");
    expect(labels).not.toContain("Unknown");
  });

  it("shows every edge with no table filter", async () => {
    const container = document.createElement("div");
    await renderRelationshipGraph(container, "c1", "Aerin");
    expect(nodeLabels(container).join(" ")).toContain("Sword");
  });

  it("shows the empty state when only items are related", async () => {
    edges.splice(0, 2);
    const container = document.createElement("div");
    await renderRelationshipGraph(container, "c1", "Aerin", { tables: ["characters", "npcs", "organisations"] });
    expect(container.querySelector(".empty-state")).not.toBeNull();
  });
});
