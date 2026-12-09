import { describe, expect, it } from "vitest";

// dom-helpers.js is loaded for every test file by tests/setup.js.

describe("dom-helpers.js escapeHtml", () => {
  it("escapes HTML-significant characters, quotes included", () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
    );
    expect(escapeHtml("Tom's & Jerry's")).toBe("Tom&#39;s &amp; Jerry&#39;s");
  });

  it("treats null/undefined as an empty string", () => {
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(undefined)).toBe("");
  });

  it("stringifies non-string values", () => {
    expect(escapeHtml(42)).toBe("42");
  });
});

describe("dom-helpers.js capitalize", () => {
  it("capitalizes the first letter and turns hyphens into spaces", () => {
    expect(capitalize("horizon-s-landing")).toBe("Horizon s landing");
  });

  it("leaves an already-capitalized single word alone", () => {
    expect(capitalize("region")).toBe("Region");
  });
});

describe("dom-helpers.js element builders", () => {
  it("builds an empty-state note, a section heading and a tag list", () => {
    expect(emptyState("Nothing here.").outerHTML).toBe('<p class="empty-state">Nothing here.</p>');
    expect(sectionHeading("Allies").outerHTML).toBe('<p class="section-heading">Allies</p>');
    const tags = tagList(["Brave", "Loyal"]);
    expect(tags.className).toBe("tag-list");
    expect(Array.from(tags.children).map((t) => t.textContent)).toEqual(["Brave", "Loyal"]);
  });

  it("folds a filter list away and back with its label", () => {
    const list = document.createElement("ul");
    const btn = buildCollapseToggle("Region", list);
    btn.click();
    expect(list.hidden).toBe(true);
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    btn.click();
    expect(list.hidden).toBe(false);
  });
});

describe("dom-helpers.js cards and links", () => {
  it("builds a plain card, linked when given an href, with an optional subtitle", () => {
    expect(simpleCard("Rope").outerHTML).toBe('<div class="card"><p class="card-title">Rope</p></div>');
    expect(simpleCard("<Map>", "", "map.html").outerHTML).toBe(
      '<a class="card" href="map.html"><p class="card-title">&lt;Map&gt;</p><p class="card-body"></p></a>'
    );
  });

  it("puts one card per entry in a grid", () => {
    const grid = cardGrid(["A", "B"], (name) => simpleCard(name));
    expect(grid.className).toBe("card-grid");
    expect([...grid.children].map((c) => c.textContent)).toEqual(["A", "B"]);
  });

  it("builds a section link", () => {
    expect(sectionLink("assets.html", "Browse all Assets →").outerHTML).toBe(
      '<a class="section-link" href="assets.html">Browse all Assets →</a>'
    );
  });

  it("finds a record's picture, preferring its thumbnail", () => {
    expect(recordImage({ image: "a/full.png", thumbFile: "a/thumb.jpg" })).toBe("data/a/thumb.jpg");
    expect(recordImage({ image: "a/full.png" })).toBe("data/a/full.png");
    expect(recordImage({})).toBeNull();
  });

  it("hashes a string to the same 32-bit number every time", () => {
    expect(hashString("Vell")).toBe(hashString("Vell"));
    expect(hashString("Vell")).not.toBe(hashString("Vela"));
    expect(hashString("")).toBe(2166136261);
  });
});

describe("dom-helpers.js page building", () => {
  it("makes an element with a class and optional text", () => {
    expect(el("p", "lead", "Hello").outerHTML).toBe('<p class="lead">Hello</p>');
    expect(el("div", "box").outerHTML).toBe('<div class="box"></div>');
  });

  it("adds a heading and tags only when there are tags", () => {
    const body = document.createElement("div");
    appendTagSection(body, "Allies", []);
    appendTagSection(body, "Links", document.createElement("div"));
    expect(body.children).toHaveLength(0);
    appendTagSection(body, "Allies", ["Vell"]);
    expect([...body.children].map((c) => c.className)).toEqual(["section-heading", "tag-list"]);
    expect(body.textContent).toBe("AlliesVell");
  });

  it("sets the tab title, heading and lead", () => {
    document.body.innerHTML = '<h1 id="pageTitle"></h1><p id="pageLead">old</p>';
    setPageHeading("Rope", "Rope");
    expect(document.title).toBe("Aleucia — Rope");
    expect(document.getElementById("pageTitle").textContent).toBe("Rope");
    expect(document.getElementById("pageLead").textContent).toBe("");
  });

  it("hides the exporter's Category/ tags", () => {
    expect(visibleTags(["Category/People", "Healer"])).toEqual(["Healer"]);
    expect(visibleTags(undefined)).toEqual([]);
  });
});
