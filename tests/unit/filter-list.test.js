import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  document.body.innerHTML = '<div id="list"></div>';
  loadScript("assets/js/filter-list.js");
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

const records = [
  { id: "a", name: "Amber Ring", summary: "A ring.", kind: "Ring", tags: ["Gold"] },
  { id: "b", name: "Bone Flute", summary: "A flute.", kind: "Instrument", tags: [] },
  { id: "c", name: "Copper Ring", summary: "Another ring.", kind: "Ring", tags: ["Copper"] },
];
const facets = [
  { key: "kind", label: "Kind", value: (r) => r.kind },
  { key: "tag", label: "Tags", value: (r) => r.tags },
];

function render() {
  return renderFilterList(document.getElementById("list"), {
    records,
    facets,
    placeholder: "Search things…",
    countLabel: "things",
    emptyText: "Nothing here.",
    card: (r) => simpleCard(r.name),
  });
}

const shown = () => [...document.querySelectorAll(".card-grid .card-title")].map((el) => el.textContent);
const count = () => document.querySelector(".filter-results-count").textContent;

describe("filter-list.js renderFilterList", () => {
  it("shows every record, with a tick box group per facet", () => {
    render();
    expect(shown()).toEqual(["Amber Ring", "Bone Flute", "Copper Ring"]);
    expect(count()).toBe("3 of 3 things");
    expect([...document.querySelectorAll(".filter-collapse-toggle")].map((el) => el.textContent)).toEqual(["Kind", "Tags"]);
    expect(document.getElementById("filterSearchInput").placeholder).toBe("Search things…");
  });

  it("narrows the cards as boxes are ticked and text is typed, and clears both", () => {
    render();
    const ring = document.querySelector('input[type="checkbox"][value="Ring"]');
    ring.checked = true;
    ring.dispatchEvent(new Event("change"));
    expect(shown()).toEqual(["Amber Ring", "Copper Ring"]);

    const search = document.getElementById("filterSearchInput");
    search.value = "  COPPER ";
    search.dispatchEvent(new Event("input"));
    expect(shown()).toEqual(["Copper Ring"]);
    expect(count()).toBe("1 of 3 things");

    search.value = "zzz";
    search.dispatchEvent(new Event("input"));
    expect(shown()).toEqual([]);
    expect(document.querySelector(".empty-state").hidden).toBe(false);

    document.querySelector(".filter-clear-btn").click();
    expect(shown()).toEqual(["Amber Ring", "Bone Flute", "Copper Ring"]);
    expect(ring.checked).toBe(false);
    expect(search.value).toBe("");
    expect(document.querySelector(".empty-state").hidden).toBe(true);
  });

  it("preselects facet values named in the URL", () => {
    window.history.replaceState(null, "", "/?kind=Instrument");
    const state = render();
    expect(shown()).toEqual(["Bone Flute"]);
    expect(document.querySelector('input[value="Instrument"]').checked).toBe(true);
    expect([...state.selected.kind]).toEqual(["Instrument"]);
  });
});
