import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  document.body.innerHTML =
    `<h1 id="sessionTitle">Session</h1><div id="sessionLead" hidden></div><div id="pageBody"></div>`;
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
      gameDate: "3433-05-14",
      gameDateEnd: "3433-05-15",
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
    const dates = [...document.querySelectorAll("#sessionLead .session-date")].map((d) => d.textContent);
    expect(dates).toEqual(["In game 3433-05-14 – 3433-05-15", "Played 2025-06-22"]);
    expect(document.getElementById("sessionLead").hidden).toBe(false);
    expect(document.querySelector(".session-account-summary").textContent).toBe("Shipwrecked.");
    expect(document.querySelector(".session-account-attendees").textContent).toBe("Present: Jeff, Petra");
    expect(document.querySelector(".session-account-xp").textContent).toBe("Petra earned 2,079 XP this session");
    expect(document.querySelector(".session-account-body p").innerHTML).toBe("Session intro<br>The storm came with no warning.");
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

describe("session-page.js accountBody", () => {
  it("renders Session 12's headings and nested bullets", () => {
    const body = accountBody(
      [
        "# Session Overview",
        "",
        "The tournament closes.",
        "",
        "# Events",
        "",
        "### Back to the bar",
        "- The party head to the bar together.",
        "- The party split up.",
        "  - Thieves: a pouch has gone missing.",
        "  - Guards: preparing for an event.",
        "- Back together.",
        "",
        "### The vault",
        "- They find <b>Petra's</b> body.",
      ].join("\n")
    );
    expect([...body.querySelectorAll("h2, h3, h4")].map((h) => h.tagName + " " + h.textContent)).toEqual([
      "H2 Session Overview",
      "H2 Events",
      "H4 Back to the bar",
      "H4 The vault",
    ]);
    expect(body.querySelector("p").textContent).toBe("The tournament closes.");
    const lists = body.querySelectorAll(":scope > ul");
    expect(lists).toHaveLength(2);
    const top = [...lists[0].children].map((li) => li.firstChild.textContent);
    expect(top).toEqual(["The party head to the bar together.", "The party split up.", "Back together."]);
    const nested = [...lists[0].children[1].querySelectorAll("ul li")].map((li) => li.textContent);
    expect(nested).toEqual(["Thieves: a pouch has gone missing.", "Guards: preparing for an event."]);
    // Text, never markup.
    expect(lists[1].querySelector("b")).toBeNull();
    expect(lists[1].textContent).toBe("They find <b>Petra's</b> body.");
  });

  it("shows an older, flattened body as paragraphs and bullets", () => {
    const body = accountBody("Session Overview\nThis is what happened!\nEvents\n- Yat kicks a pirate.");
    expect(body.querySelectorAll("h2, h3, h4")).toHaveLength(0);
    expect(body.querySelector("p").innerHTML).toBe("Session Overview<br>This is what happened!<br>Events");
    expect(body.querySelector("li").textContent).toBe("Yat kicks a pirate.");
  });
});
