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
    expect(links).toContain("character.html");
  });

  it("shows the logged-in character in the topbar unless the page already named someone", () => {
    login("Ser Gillard");
    document.body.innerHTML = '<span id="sessionUser"></span>';
    loadScript("assets/js/nav-menu.js");
    expect(document.getElementById("sessionUser").textContent).toBe("Ser Gillard");

    document.body.innerHTML = '<span id="sessionUser">Someone Else</span>';
    loadScript("assets/js/nav-menu.js");
    expect(document.getElementById("sessionUser").textContent).toBe("Someone Else");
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

    const top = Array.from(document.querySelectorAll(".nav-menu-list > li .nav-menu-link:not(.nav-menu-link--sub)")).map((a) => a.textContent);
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
      "character.html?section=crafting",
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
    expect(Array.from(home.querySelectorAll(".home-section-link")).map((a) => a.textContent))
      .toEqual(["My Character", "Session Journals", "The World", "Equipment"]);
  });

  it("starts every section's pages collapsed away from any section page", () => {
    login("Aerin");
    loadScript("assets/js/nav-menu.js");

    const subs = [...document.querySelectorAll(".nav-menu-sublist")];
    expect(subs.length).toBeGreaterThan(0);
    expect(subs.every((ul) => ul.hidden)).toBe(true);
    const buttons = [...document.querySelectorAll(".nav-menu-expand")];
    expect(buttons.every((b) => b.getAttribute("aria-expanded") === "false")).toBe(true);
  });

  it("opens and closes a section's pages with its chevron", () => {
    login("Aerin");
    loadScript("assets/js/nav-menu.js");

    const button = document.querySelector('.nav-menu-expand[aria-controls="nav-menu-sub-world"]');
    const sub = document.getElementById("nav-menu-sub-world");
    button.dispatchEvent(new window.Event("click", { bubbles: true }));
    expect(sub.hidden).toBe(false);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    button.dispatchEvent(new window.Event("click", { bubbles: true }));
    expect(sub.hidden).toBe(true);
  });
});

describe("nav-menu.js currentSiteNavEntry", () => {
  beforeEach(() => loadScript("assets/js/nav-menu.js"));
  const at = (path, search = "") => currentSiteNavEntry({ pathname: "/" + path, search });

  it("matches a character section page to My Character", () => {
    const entry = at("character.html", "?section=recipes");
    expect(entry.section.key).toBe("character");
    expect(entry.link.label).toBe("Recipes");
  });

  it("prefers the most specific link, ignoring extra parameters", () => {
    expect(at("world.html", "?table=items&id=x").section.key).toBe("equipment");
    expect(at("world.html", "?table=npcs").section.key).toBe("world");
    expect(at("world.html").link.label).toBe("The World");
  });

  it("matches top-level pages and returns null for pages outside the menu", () => {
    expect(at("character.html").section.key).toBe("character");
    expect(at("journals.html").section.key).toBe("journals");
    expect(at("books.html")).toBeNull();
  });
});

describe("nav-menu.js home page sections", () => {
  beforeEach(() => {
    localStorage.clear();
    loadScript("assets/js/nav-menu.js");
  });

  const render = () => {
    const home = document.createElement("div");
    renderSiteSections(home);
    return home;
  };

  it("gives each level 1 section a heading link to its page and a card per level 2 page", () => {
    const home = render();
    const world = home.querySelector("#home-section-world");
    expect(world.querySelector(".home-section-link").getAttribute("href")).toBe("world.html");
    expect([...world.querySelectorAll("a.card")].map((a) => a.getAttribute("href"))).toEqual([
      "world.html?table=locations",
      "world.html?table=organisations",
      "world.html?table=npcs",
      "world.html?table=quests",
    ]);
  });

  it("gives a section with no pages a button to open it", () => {
    const journals = render().querySelector("#home-section-journals");
    expect(journals.querySelector("a.card")).toBeNull();
    expect(journals.querySelector(".player-section-btn").getAttribute("href")).toBe("journals.html");
  });

  it("leaves Assets off the home page but keeps it in the side menu", () => {
    expect(render().querySelector("#home-section-assets")).toBeNull();
    expect(SITE_NAV.some((s) => s.href === "assets.html")).toBe(true);
  });

  it("puts a section's preview before its open button", () => {
    const home = document.createElement("div");
    renderSiteSections(home, {
      journals: (body) => {
        const p = document.createElement("p");
        p.className = "fake-preview";
        body.appendChild(p);
      },
    });
    const body = home.querySelector("#home-section-body-journals");
    expect(body.firstElementChild.querySelector(".fake-preview")).not.toBeNull();
    expect(body.lastElementChild.classList.contains("player-section-btn")).toBe(true);
  });

  it("starts expanded, folds away with the chevron, and remembers it", () => {
    let home = render();
    const toggle = home.querySelector('#home-section-equipment .home-section-toggle');
    const body = home.querySelector("#home-section-body-equipment");
    expect(body.hidden).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");

    toggle.dispatchEvent(new window.Event("click", { bubbles: true }));
    expect(body.hidden).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    home = render();
    expect(home.querySelector("#home-section-body-equipment").hidden).toBe(true);
    expect(home.querySelector("#home-section-body-world").hidden).toBe(false);

    home.querySelector('#home-section-equipment .home-section-toggle')
      .dispatchEvent(new window.Event("click", { bubbles: true }));
    expect(render().querySelector("#home-section-body-equipment").hidden).toBe(false);
  });
});
