import { beforeEach, describe, expect, it } from "vitest";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  document.body.innerHTML = '<div id="pageBody"></div>';
  loadScript("assets/js/character-data.js");
  loadScript("assets/js/character-page.js");
  loadScript("assets/js/journals-page.js");
});

function withTables(tables) {
  globalThis.ContentStore = { getTable: (name) => Promise.resolve(tables[name] || null) };
}

describe("journals-page.js initJournalsPage", () => {
  it("lists every played session, oldest first, with who was present", async () => {
    withTables({
      characters: [{ id: "c1", name: "Aerin" }, { id: "c2", name: "Yat" }],
      sessions: [
        { id: "s2", name: "Session 2", attendees: ["c2"] },
        { id: "s1", name: "Session 1", attendees: ["c1", "c2"] },
        { id: "s3", name: "Session 3", attendees: [] },
        { id: "sx", name: "Session X", status: "Planned", attendees: ["c1"] },
      ],
    });
    await initJournalsPage();
    const headings = [...document.querySelectorAll(".timeline-entry-heading")].map((h) => h.textContent);
    expect(headings).toEqual(["Session 1", "Session 2", "Session 3"]);
    const present = [...document.querySelectorAll(".timeline-entry-attendees")].map((p) => p.textContent);
    expect(present).toEqual(["Present: Aerin, Yat", "Present: Yat"]);
  });

  it("shows an empty state with no sessions", async () => {
    withTables({});
    await initJournalsPage();
    expect(document.querySelector(".empty-state")).not.toBeNull();
  });
});

describe("journals-page.js renderLatestJournals", () => {
  it("shows the latest two played sessions, whoever attended, oldest first", async () => {
    withTables({
      characters: [{ id: "c1", name: "Aerin" }],
      sessions: [
        { id: "s3", name: "Session 3", attendees: [] },
        { id: "s1", name: "Session 1", attendees: ["c1"] },
        { id: "s4", name: "Session 4", status: "Planned" },
        { id: "s2", name: "Session 2", attendees: ["someone-else"] },
      ],
    });
    const box = document.createElement("div");
    await renderLatestJournals(box, 2);
    const headings = [...box.querySelectorAll(".timeline-entry-heading")].map((h) => h.textContent);
    expect(headings).toEqual(["Session 2", "Session 3"]);
  });

  it("shows an empty state with no sessions", async () => {
    withTables({});
    const box = document.createElement("div");
    await renderLatestJournals(box, 2);
    expect(box.querySelector(".empty-state")).not.toBeNull();
  });
});
