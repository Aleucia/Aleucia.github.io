import { beforeEach, describe, expect, it } from "vitest";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  sessionStorage.clear();
  document.body.innerHTML = "";
  loadScript("assets/js/auth.js");
});

describe("nav-menu.js", () => {
  it("renders nothing when there is no active session", () => {
    loadScript("assets/js/nav-menu.js");

    expect(document.querySelector(".nav-menu-toggle")).toBeNull();
    expect(document.querySelector(".nav-menu-panel")).toBeNull();
  });

  it("renders the toggle and panel for the logged-in character", () => {
    login("Ser Gillard");

    loadScript("assets/js/nav-menu.js");

    expect(document.querySelector(".nav-menu-toggle")).not.toBeNull();
    const heading = document.querySelector(".nav-menu-heading");
    expect(heading.textContent).toBe("Ser Gillard");

    const links = Array.from(document.querySelectorAll(".nav-menu-link")).map((a) => a.getAttribute("href"));
    expect(links).toContain("character.html?section=timeline");
    expect(links).toContain("player.html");
  });

  it("opens and closes the panel via the toggle button", () => {
    login("Aerin");
    loadScript("assets/js/nav-menu.js");

    const toggle = document.querySelector(".nav-menu-toggle");
    expect(document.body.classList.contains("nav-menu-open")).toBe(false);

    toggle.dispatchEvent(new window.Event("click", { bubbles: true }));
    expect(document.body.classList.contains("nav-menu-open")).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");

    toggle.dispatchEvent(new window.Event("click", { bubbles: true }));
    expect(document.body.classList.contains("nav-menu-open")).toBe(false);
  });

  it("closes the panel on Escape", () => {
    login("Aerin");
    loadScript("assets/js/nav-menu.js");

    document.querySelector(".nav-menu-toggle").dispatchEvent(new window.Event("click", { bubbles: true }));
    expect(document.body.classList.contains("nav-menu-open")).toBe(true);

    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.body.classList.contains("nav-menu-open")).toBe(false);
  });

  it("lists every top-level section with its pages nested beneath it", () => {
    login("Aerin");
    loadScript("assets/js/nav-menu.js");

    const top = Array.from(document.querySelectorAll(".nav-menu-list > li > .nav-menu-link")).map((a) => a.textContent);
    expect(top).toEqual(["Home", "My Character", "Session Journals", "The World", "Equipment", "Assets"]);

    const subOf = (label) => {
      const li = Array.from(document.querySelectorAll(".nav-menu-list > li"))
        .find((el) => el.querySelector(".nav-menu-link").textContent === label);
      return Array.from(li.querySelectorAll(".nav-menu-link--sub")).map((a) => a.getAttribute("href"));
    };
    expect(subOf("My Character")).toEqual([
      "character.html?section=timeline",
      "character.html?section=quests",
      "character.html?section=relationships",
      "character.html?section=correspondence",
      "character.html?section=items",
      "character.html?section=recipes",
      "character.html?section=spellbook",
    ]);
    expect(subOf("The World")).toEqual([
      "world.html?table=locations",
      "world.html?table=organisations",
      "world.html?table=npcs",
      "world.html?table=quests",
    ]);
    expect(subOf("Equipment")).toEqual(["world.html?table=items", "world.html?table=recipes"]);
    expect(subOf("Assets")).toEqual([]);
  });

  it("renders a hub page's cards and the home page's section panels", () => {
    loadScript("assets/js/nav-menu.js");

    const hub = document.createElement("div");
    renderSiteHub("equipment", hub);
    expect(Array.from(hub.querySelectorAll("a.card")).map((a) => a.getAttribute("href")))
      .toEqual(["world.html?table=items", "world.html?table=recipes"]);

    const home = document.createElement("div");
    renderSiteSections(home);
    expect(Array.from(home.querySelectorAll(".site-section-title")).map((a) => a.textContent))
      .toEqual(["My Character", "Session Journals", "The World", "Equipment", "Assets"]);
  });
});
