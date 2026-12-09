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
