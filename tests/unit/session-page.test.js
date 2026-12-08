import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  document.body.innerHTML =
    '<h1 id="sessionTitle">Session</h1><p id="sessionLead" hidden></p><div id="pageBody"></div>';
  loadScript("assets/js/character-data.js");
  loadScript("assets/js/character-page.js");
  loadScript("assets/js/session-page.js");
  globalThis.getSession = () => ({ username: "Petra" });
});

afterEach(() => {
  delete globalThis.getSession;
  window.history.replaceState(null, "", "/");
});

function withTables(tables) {
  globalThis.ContentStore = { getTable: (name) => Promise.resolve(tables[name] || null) };
}

const xp = {
  columns: ["Encounter", "encounter xp", "Jeff", "Petra"],
  rows: [
    ["Ruins", "600", "100", "200"],
    ["TOTAL", "", "100", "2079"],
  ],
};

const tables = {
  characters: [{ id: "c1", name: "Jeff" }, { id: "c2", name: "Petra" }],
  sessions: [
    {
      id: "1-session-journals/session-1",
      name: "Session 1 - The forgotten Isles",
      date: "2025-06-22",
      summary: "Shipwrecked.",
      body: "Session intro\nThe storm came with no warning.",
      attendees: ["c1", "c2"],
      xp,
    },
    { id: "sx", name: "Session X", status: "Planned", body: "GM prep" },
  ],
};

describe("session-page.js initSessionPage", () => {
  it("shows the session's full account and its XP ledger", async () => {
    withTables(tables);
    window.history.replaceState(null, "", "/session.html?id=" + encodeURIComponent("1-session-journals/session-1"));
    await initSessionPage();

    expect(document.getElementById("sessionTitle").textContent).toBe("Session 1 - The forgotten Isles");
    expect(document.getElementById("sessionLead").textContent).toBe("2025-06-22");
    expect(document.querySelector(".session-account-summary").textContent).toBe("Shipwrecked.");
    expect(document.querySelector(".session-account-attendees").textContent).toBe("Present: Jeff, Petra");
    expect(document.querySelector(".session-account-xp").textContent).toBe("Petra earned 2,079 XP this session");
    expect(document.querySelector(".session-account-body").textContent).toBe("Session intro\nThe storm came with no warning.");
    const own = [...document.querySelectorAll(".xp-table .xp-table-own")].map((c) => c.textContent);
    expect(own).toEqual(["Petra", "200", "2079"]);
  });

  it("shows an empty state for an unknown or Planned session", async () => {
    withTables(tables);
    window.history.replaceState(null, "", "/session.html?id=sx");
    await initSessionPage();
    expect(document.querySelector(".empty-state")).not.toBeNull();
    expect(document.querySelector(".session-account")).toBeNull();
  });
});
