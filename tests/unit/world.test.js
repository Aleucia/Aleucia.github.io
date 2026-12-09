import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadScript } from "../helpers/load-script.js";

beforeEach(() => {
  loadScript("assets/js/content-store.js", { expose: ["ContentStore"] });
  loadScript("assets/js/person-card.js");
  loadScript("assets/js/world.js");
});

describe("world.js escapeHtml", () => {
  it("escapes HTML-significant characters", () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe(
      "&lt;script&gt;alert(\"x\")&lt;/script&gt;"
    );
  });

  it("treats null/undefined as an empty string", () => {
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(undefined)).toBe("");
  });

  it("stringifies non-string values", () => {
    expect(escapeHtml(42)).toBe("42");
  });
});

describe("world.js capitalize", () => {
  it("capitalizes the first letter and turns hyphens into spaces", () => {
    expect(capitalize("horizon-s-landing")).toBe("Horizon s landing");
  });

  it("leaves an already-capitalized single word alone", () => {
    expect(capitalize("region")).toBe("Region");
  });
});

describe("world.js cardSubtitle", () => {
  it("shows a capitalized locationType for locations, falling back to summary", () => {
    expect(cardSubtitle("locations", { locationType: "hub" })).toBe("Hub");
    expect(cardSubtitle("locations", { summary: "A quiet town." })).toBe("A quiet town.");
  });

  it("prefers rarity, then summary, for items", () => {
    expect(cardSubtitle("items", { rarity: "Rare" })).toBe("Rare");
    expect(cardSubtitle("items", { summary: "A neat item." })).toBe("A neat item.");
  });

  it("prefers correspondenceType, then summary, for correspondence", () => {
    expect(cardSubtitle("correspondence", { correspondenceType: "Letter" })).toBe("Letter");
    expect(cardSubtitle("correspondence", { summary: "A hurried note." })).toBe("A hurried note.");
    expect(cardSubtitle("correspondence", {})).toBe("");
  });

  it("shows craftingTier, falling back to rarity, for recipes", () => {
    expect(cardSubtitle("recipes", { craftingTier: "Novice", rarity: "Common" })).toBe("Novice");
    expect(cardSubtitle("recipes", { rarity: "Common" })).toBe("Common");
    expect(cardSubtitle("recipes", {})).toBe("");
  });

  it("shows status for quests, falling back to summary", () => {
    expect(cardSubtitle("quests", { status: "Active" })).toBe("Active");
    expect(cardSubtitle("quests", { summary: "A quest." })).toBe("A quest.");
  });

  it("falls back to summary for every other table", () => {
    expect(cardSubtitle("npcs", { summary: "A person." })).toBe("A person.");
    expect(cardSubtitle("npcs", {})).toBe("");
  });
});

describe("world.js questCard", () => {
  const index = new Map([["n1", { name: "Guildmaster Vell", table: "npcs" }]]);

  it("paints the quest image as the background and shows the giver and status", () => {
    const card = questCard(
      { id: "q1", name: "Lighthouse resupply", image: "assets/quests/lighthouse.webp", questGiver: "n1", status: "Active" },
      index
    );

    expect(card.getAttribute("href")).toBe("world.html?table=quests&id=q1");
    expect(card.querySelector(".card-title").textContent).toBe("Lighthouse resupply");
    const thumb = card.querySelector(".card-thumb");
    expect(thumb.classList.contains("card-thumb--empty")).toBe(false);
    expect(thumb.style.backgroundImage).toContain("data/assets/quests/lighthouse.webp");
    const facts = Array.from(card.querySelectorAll(".card-media-fact")).map((el) => el.textContent);
    expect(facts).toEqual(["Quest Giver: Guildmaster Vell", "Status: Active"]);
  });

  it("falls back to the placeholder background and Unknown giver/status when data is missing", () => {
    const card = questCard({ id: "q2", name: "Lost oath" }, index);

    expect(card.querySelector(".card-thumb").classList.contains("card-thumb--empty")).toBe(true);
    const facts = Array.from(card.querySelectorAll(".card-media-fact")).map((el) => el.textContent);
    expect(facts).toEqual(["Quest Giver: Unknown", "Status: Unknown"]);
  });
});

describe("world.js parseQuestBody", () => {
  const body = "---\nQuest Info\n\nSafe Passage - Escort the caravan east.\nBandits lurk.\n\nDifficulty: Easy (Rank 1)\nReward: 50 gp\n\n- [x] Meet the merchant\n- [ ] Reach Millhaven";

  it("splits prose, Key: Value notes and steps, dropping the heading and a repeated title", () => {
    const parsed = parseQuestBody(body, "Safe Passage");
    expect(parsed.prose).toEqual(["Escort the caravan east. Bandits lurk."]);
    expect(parsed.notes).toEqual([["Difficulty", "Easy (Rank 1)"], ["Reward", "50 gp"]]);
    expect(parsed.steps).toEqual([
      { text: "Meet the merchant", done: true, failed: false },
      { text: "Reach Millhaven", done: false, failed: false }
    ]);
  });

  it("is empty for a missing body", () => {
    expect(parseQuestBody(undefined, "x")).toEqual({ prose: [], notes: [], steps: [], clues: [] });
  });

  it("reads Objectives and Clues subheadings, keeping clue checkboxes apart from objectives", () => {
    const parsed = parseQuestBody(
      "Quest Info\n\nFind the hideout.\n\nObjectives\n- [x] Meet Aldric\n- [ ] Find the hideout\n\nClues\n- [x] Cart tracks lead east\n- [ ] The captain wears a red sash\n- A scout spoke of the Narrows",
      "x"
    );
    expect(parsed.prose).toEqual(["Find the hideout."]);
    expect(parsed.steps).toEqual([
      { text: "Meet Aldric", done: true, failed: false },
      { text: "Find the hideout", done: false, failed: false }
    ]);
    expect(parsed.clues).toEqual([
      { text: "Cart tracks lead east", found: true },
      { text: "The captain wears a red sash", found: false },
      { text: "A scout spoke of the Narrows", found: true }
    ]);
  });
});

describe("world.js failed objectives", () => {
  it("reads \"- [-]\" objectives as failed and keeps \"- [-]\" clues hidden", () => {
    const parsed = parseQuestBody("- [x] Meet Aldric\n- [-] Save the caravan\n- [ ] Reach Millhaven\n\nClues\n- [-] A false lead", "x");
    expect(parsed.steps).toEqual([
      { text: "Meet Aldric", done: true, failed: false },
      { text: "Save the caravan", done: false, failed: true },
      { text: "Reach Millhaven", done: false, failed: false }
    ]);
    expect(parsed.clues).toEqual([{ text: "A false lead", found: false }]);
  });

  it("shows failed objectives crossed out alongside completed ones, in order", () => {
    const poster = questPoster({
      id: "qf", name: "Safe Passage", status: "In Progress",
      body: "- [x] Meet the merchant\n- [-] Protect the cargo\n- [ ] Reach Millhaven"
    }, new Map());
    const items = Array.from(poster.querySelectorAll(".quest-step"));
    expect(items.map((li) => li.className)).toEqual(["quest-step quest-step--done", "quest-step quest-step--failed"]);
    expect(items[1].querySelector(".quest-step__box").textContent).toBe("✗");
    expect(items[1].querySelector(".visually-hidden").textContent).toBe("Failed: ");
    expect(items[1].querySelector(".quest-step__text").textContent).toBe("Protect the cargo");
    expect(poster.querySelector(".quest-poster__steps .quest-poster__label").textContent).toBe("Objectives");
    expect(poster.textContent).not.toContain("Reach Millhaven");
  });
});

describe("world.js sealDesign", () => {
  it("gives the same giver the same seal every time, and different givers different seals", () => {
    const a = sealDesign("Merchant Aldric Thornweave");
    expect(sealDesign("Merchant Aldric Thornweave")).toEqual(a);
    expect(a.initials).toBe("AT");
    expect(a.rim).toContain("MERCHANT ALDRIC THORNWEAVE");
    expect(sealDesign("Keeper Morwen").blob).not.toBe(a.blob);
  });

  it("skips titles when picking initials", () => {
    expect(sealInitials("Magistrate Elara Brighthope")).toBe("EB");
    expect(sealInitials("Ser Gillard")).toBe("G");
    expect(sealInitials("")).toBe("?");
  });
});

describe("world.js linkText", () => {
  it("unwraps wikilinks to their alias or basename", () => {
    expect(linkText("[[2-World/People/Aldric|Aldric T.]]")).toBe("Aldric T.");
    expect(linkText("[[2-World/Places/Millhaven]]")).toBe("Millhaven");
    expect(linkText(["[[A]]", "B"])).toBe("A, B");
    expect(linkText(undefined)).toBe("");
  });
});

describe("world.js questPoster", () => {
  const index = new Map([
    ["n1", { name: "Guildmaster Vell", table: "npcs" }],
    ["l1", { name: "Millhaven", table: "locations" }]
  ]);

  it("shows title, image, reward, contact, location and only the completed steps", () => {
    const poster = questPoster({
      id: "q1",
      name: "Safe Passage",
      image: "assets/quests/q1/art.png",
      status: "In Progress",
      contact: "Merchant Aldric",
      location: "[[Millhaven]]",
      reward: "50 gold pieces",
      body: "- [x] Meet the merchant\n- [ ] Reach Millhaven"
    }, index);

    expect(poster.querySelector(".quest-poster__title").textContent).toBe("Safe Passage");
    expect(poster.querySelector(".quest-poster__image img").getAttribute("src")).toBe("data/assets/quests/q1/art.png");
    expect(poster.querySelector(".quest-poster__reward-value").textContent).toBe("50 gold pieces");
    const details = Array.from(poster.querySelectorAll("dt")).map((dt) => [dt.textContent, dt.nextElementSibling.textContent]);
    expect(details).toContainEqual(["Point of Contact", "Merchant Aldric"]);
    expect(details).toContainEqual(["Location", "Millhaven"]);
    expect(poster.querySelector("dd a").getAttribute("href")).toBe("world.html?table=locations&id=l1");
    const steps = Array.from(poster.querySelectorAll(".quest-step")).map((li) => li.textContent);
    expect(steps).toEqual(["✓Meet the merchant"]);
    expect(poster.querySelector(".quest-poster__steps .quest-poster__label").textContent).toBe("Completed Objectives");
    expect(poster.textContent).not.toContain("Reach Millhaven");
    expect(poster.querySelector(".quest-poster__seal")).toBeNull();
  });

  it("links a resolved quest giver and seals a completed quest with their seal", () => {
    const poster = questPoster({ id: "q2", name: "Lost oath", questGiver: "n1", status: "Complete" }, index);
    const contact = poster.querySelector("dd a");
    expect(contact.textContent).toBe("Guildmaster Vell");
    expect(contact.getAttribute("href")).toBe("world.html?table=npcs&id=n1");
    const seal = poster.querySelector(".quest-poster__seal");
    expect(seal.getAttribute("aria-label")).toBe("Wax seal of Guildmaster Vell");
    expect(seal.querySelector(".quest-seal__mono").textContent).toBe("V");
    expect(poster.querySelector(".quest-poster__image")).toBeNull();
  });

  it("tears a failed or abandoned quest's poster in two, with no seal", () => {
    for (const status of ["Abandoned", "Failed"]) {
      const torn = questPoster({ id: "q7", name: "Lost cause", contact: "Keeper Morwen", status }, index);
      expect(torn.classList.contains("quest-poster-torn")).toBe(true);
      const pieces = torn.querySelectorAll(".quest-tear");
      expect(pieces).toHaveLength(2);
      expect(pieces[1].getAttribute("aria-hidden")).toBe("true");
      expect(pieces[0].querySelector(".quest-poster__title").textContent).toBe("Lost cause");
      expect(torn.querySelector(".quest-poster__seal")).toBeNull();
    }
  });

  it("rips each quest along its own tear, the same every visit", () => {
    expect(tearLine("Lighthouse resupply")).toEqual(tearLine("Lighthouse resupply"));
    expect(tearLine("Lighthouse resupply").edge).not.toEqual(tearLine("Missing courier").edge);
    const torn = questPoster({ id: "q9", name: "Lighthouse resupply", status: "Failed" }, index);
    const clips = Array.from(torn.querySelectorAll(".quest-tear__clip")).map((el) => el.style.clipPath);
    expect(clips[0]).toContain("polygon(");
    expect(clips[0]).not.toEqual(clips[1]);
    expect(torn.querySelectorAll(".quest-tear__fibre")).toHaveLength(2);
  });

  it("slides the bottom half up to just below the title", () => {
    const wrap = document.createElement("div");
    const poster = document.createElement("article");
    const title = document.createElement("h2");
    title.className = "quest-poster__title";
    poster.appendChild(title);
    Object.defineProperty(poster, "offsetHeight", { value: 1000 });
    Object.defineProperty(title, "offsetTop", { value: 100 });
    Object.defineProperty(title, "offsetHeight", { value: 80 });

    fitTornPoster(wrap, poster, -10, 30);

    // tear's highest point is 500 - 10 = 490; title ends at 180; 6px gap.
    expect(wrap.style.getPropertyValue("--tear-lift")).toBe("304px");
    expect(wrap.style.getPropertyValue("--tear-keep")).toBe("538px");
  });

  it("leaves an open quest's poster whole and unsealed", () => {
    const poster = questPoster({ id: "q8", name: "x", contact: "Keeper Morwen", status: "In Progress" }, index);
    expect(poster.classList.contains("quest-poster")).toBe(true);
    expect(poster.querySelector(".quest-poster__seal")).toBeNull();
  });

  it("falls back to a Reward: line in the body", () => {
    const poster = questPoster({ id: "q3", name: "x", body: "Reward: A favour" }, index);
    expect(poster.querySelector(".quest-poster__reward-value").textContent).toBe("A favour");
  });
});

describe("world.js quest printing", () => {
  it("adds write-in space for objectives and clues, hidden from screen readers", () => {
    const poster = questPoster({ id: "q10", name: "x", status: "Not Started" }, new Map());
    const writeIn = poster.querySelector(".quest-poster__writein");
    expect(writeIn.getAttribute("aria-hidden")).toBe("true");
    expect(Array.from(writeIn.querySelectorAll(".quest-poster__label")).map((el) => el.textContent)).toEqual(["Objectives", "Clues"]);
  });

  it("offers a Print this poster button", () => {
    const bar = questPrintBar();
    const button = bar.querySelector("button.quest-print-btn");
    expect(button.textContent).toBe("Print this poster");
    expect(button.type).toBe("button");
  });

  it("opens the print dialog once the poster's fonts and images are in", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const button = document.createElement("button");
    await printQuestPoster(button);
    expect(print).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(false);
    print.mockRestore();
  });
});

describe("world.js renderQuestFields", () => {
  it("lists connected people below the poster", () => {
    const body = document.createElement("div");
    const index = new Map([["n1", { name: "Guildmaster Vell" }]]);

    renderQuestFields({ connectedPeople: ["n1"] }, index, body);

    expect(body.querySelector(".tag").textContent).toBe("Guildmaster Vell");
  });
});

describe("world.js organisationFacts", () => {
  it("shows a capitalized Type fact when organisationType is set", () => {
    expect(organisationFacts({ organisationType: "trade-guild" })).toEqual([["Type", "Trade guild"]]);
  });

  it("is empty when organisationType is unset", () => {
    expect(organisationFacts({})).toEqual([]);
  });
});

describe("world.js organisationCard", () => {
  it("uses the faction symbol as the card background, with name and type", () => {
    const record = {
      id: "2-world/groups/organisations/adventures-guild",
      name: "Adventures Guild",
      image: "assets/organisations/adventures-guild/symbol.png",
      organisationType: "guild"
    };

    const card = organisationCard(record);

    expect(card.className).toBe("card card--faction");
    expect(card.getAttribute("href")).toBe(
      "world.html?table=organisations&id=" + "adventures-guild"
    );
    expect(card.querySelector(".card-thumb").style.backgroundImage).toContain("assets/organisations/adventures-guild/symbol.png");
    expect(card.querySelector(".card-title").textContent).toBe("Adventures Guild");
    expect(card.querySelector(".card-media-fact").innerHTML).toBe("Type: <strong>Guild</strong>");
  });

  it("shows an empty thumbnail and falls back to the summary when there is no symbol or type", () => {
    const record = { id: "x", name: "Nameless Order", summary: "A secretive cabal." };

    const card = organisationCard(record);

    expect(card.querySelector(".card-thumb").classList.contains("card-thumb--empty")).toBe(true);
    expect(card.querySelector(".card-media-fact").textContent).toBe("A secretive cabal.");
  });
});

describe("world.js itemFacts", () => {
  it("includes type and rarity when present", () => {
    expect(itemFacts({ itemType: ["Consumable"], rarity: "Rare" })).toEqual([
      ["Type", "Consumable"],
      ["Rarity", "Rare"]
    ]);
  });

  it("joins multiple types and omits missing facts", () => {
    expect(itemFacts({ itemType: ["Consumable", "Drink"] })).toEqual([["Type", "Consumable, Drink"]]);
    expect(itemFacts({ rarity: "Common" })).toEqual([["Rarity", "Common"]]);
    expect(itemFacts({})).toEqual([]);
  });
});

describe("world.js itemCard", () => {
  it("uses the item's image as the card's background and links to its detail page", () => {
    const record = { id: "3-mechanics/items/ale-mug-", name: "Ale (mug)", image: "assets/items/ale-mug.png" };
    const card = itemCard(record);

    expect(card.className).toBe("card card--item");
    expect(card.getAttribute("href")).toBe("world.html?table=items&id=ale-mug");
    const thumb = card.querySelector(".card-thumb");
    expect(thumb.style.backgroundImage).toContain("data/assets/items/ale-mug.png");
    expect(thumb.className).not.toContain("card-thumb--empty");
  });

  it("shows the name up front and type/rarity as hover facts", () => {
    const record = { id: "i1", name: "Ale (mug)", itemType: ["Consumable"], rarity: "Basic - Limited" };
    const card = itemCard(record);

    expect(card.querySelector(".card-title").textContent).toBe("Ale (mug)");
    const facts = card.querySelectorAll(".card-media-fact");
    expect(facts[0].textContent).toBe("Type: Consumable");
    expect(facts[1].textContent).toBe("Rarity: Basic - Limited");
  });

  it("marks the thumbnail empty and falls back to the summary when there's no image or facts", () => {
    const record = { id: "i2", name: "Mystery Box", summary: "Nobody knows what's inside." };
    const card = itemCard(record);

    expect(card.querySelector(".card-thumb").className).toContain("card-thumb--empty");
    expect(card.querySelector(".card-media-fact").textContent).toBe("Nobody knows what's inside.");
  });
});

describe("world.js personCard", () => {
  it("shows portrait, name and occupation, with species/gender/age revealed on hover", () => {
    const card = personCard({
      id: "n1",
      name: "Algris",
      image: "assets/npcs/algris/portrait.png",
      race: "Dwarf",
      age: "Middle-aged",
      gender: "Male",
      occupation: "Blacksmith",
      summary: "A gruff smith."
    });

    expect(card.getAttribute("href")).toBe("world.html?table=npcs&id=n1");
    expect(card.classList.contains("card--person-media")).toBe(true);
    expect(card.querySelector(".card-title").textContent).toBe("Algris");
    expect(card.querySelector(".card-media-fact--always").textContent).toBe("Blacksmith");

    const thumb = card.querySelector(".card-thumb");
    expect(thumb.classList.contains("card-thumb--empty")).toBe(false);
    expect(thumb.style.backgroundImage).toContain("data/assets/npcs/algris/portrait.png");

    const facts = [...card.querySelectorAll(".card-media-facts .card-media-fact")].map((f) => f.textContent);
    expect(facts).toEqual(["Species: Dwarf", "Gender: Male", "Age: Middle-aged"]);
  });

  it("falls back to the summary when no species/gender/age is set", () => {
    const card = personCard({ id: "n2", name: "Borin", summary: "A quiet smith." });
    expect(card.querySelector(".card-media-facts").textContent).toBe("A quiet smith.");
  });

  it("marks the thumbnail empty and shows only the facts that are set", () => {
    const card = personCard({ id: "n3", name: "Cass", gender: "Female" });
    expect(card.querySelector(".card-thumb").classList.contains("card-thumb--empty")).toBe(true);
    expect(card.querySelector(".card-media-fact--always")).toBeNull();
    expect(card.querySelectorAll(".card-media-facts .card-media-fact").length).toBe(1);
  });
});

describe("world.js renderCorrespondenceFields", () => {
  it("renders the full letter text as parchment, with line breaks preserved, ahead of the facts row", () => {
    const body = document.createElement("div");
    const record = {
      body: "Dear Petra,\nIt has been quite a time.\nAlgris",
      correspondenceType: "Letter"
    };

    renderCorrespondenceFields(record, new Map(), body);

    const parchment = body.querySelector(".letter-parchment");
    expect(parchment).not.toBeNull();
    const text = parchment.querySelector(".letter-parchment__text");
    expect(text.textContent).toBe("Dear Petra,\nIt has been quite a time.\nAlgris");
  });

  it("renders nothing for the letter parchment when record.body is absent", () => {
    const body = document.createElement("div");
    renderCorrespondenceFields({ correspondenceType: "Letter" }, new Map(), body);
    expect(body.querySelector(".letter-parchment")).toBeNull();
  });

  it("links the sender and recipient to their entity pages when they resolve", () => {
    const body = document.createElement("div");
    const index = new Map([
      ["p1", { name: "Algris", table: "npcs" }],
      ["p2", { name: "Petra", table: "characters" }]
    ]);
    const record = { sender: ["p1"], recipient: ["p2"] };

    renderCorrespondenceFields(record, index, body);

    const sender = body.querySelector(".tag-list a.tag");
    expect(sender.textContent).toBe("Algris");
    expect(sender.getAttribute("href")).toBe("world.html?table=npcs&id=p1");

    const tags = body.querySelectorAll(".tag-list a.tag");
    expect(tags[1].textContent).toBe("Petra");
    expect(tags[1].getAttribute("href")).toBe("character.html?character=petra&section=items");
  });

  it("drops a sender/recipient id that has no matching entity page", () => {
    const body = document.createElement("div");
    const record = { sender: ["missing"], recipient: [] };

    renderCorrespondenceFields(record, new Map(), body);

    expect(body.textContent).not.toContain("Sender");
    expect(body.querySelector(".tag-list a.tag")).toBeNull();
  });
});

describe("world.js a letter in another language", () => {
  const record = { body: "Dear Petra,\nCome home.", correspondenceType: "Letter", language: "Elvish" };

  function render(who, languages) {
    localStorage.clear();
    loadScript("assets/js/languages.js", { expose: ["LanguageScripts"] });
    globalThis.getSession = () => ({ username: who });
    globalThis.ContentStore = { getTable: vi.fn().mockResolvedValue([{ name: who, languages }]) };
    const body = document.createElement("div");
    renderCorrespondenceFields(record, new Map(), body);
    return body;
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));

  afterEach(() => {
    delete globalThis.LanguageScripts;
    delete globalThis.getSession;
  });

  it("writes the letter in the language's script, line breaks kept, before anything loads", () => {
    const body = render("Yat", ["Orc"]);
    const text = body.querySelector(".letter-parchment__text");
    expect(text.textContent).toBe(LanguageScripts.encode(record.body, "Elvish"));
    expect(text.textContent).toContain(",\n");
    expect(text.classList.contains("in-script")).toBe(true);
    expect(text.style.fontFamily).toContain("Rellanic");
    expect(body.querySelector(".stat-row").textContent).toContain("Language: Elvish");
  });

  it("leaves a reader who doesn't know the language with the original only", async () => {
    const body = render("Yat", ["Common", "Orc"]);
    await flush();
    expect(body.querySelector(".language-bar__note").textContent).toBe("Written in Elvish. Yat can't read it.");
    expect(body.querySelector(".language-switch")).toBeNull();
    const text = body.querySelector(".letter-parchment__text");
    expect(text.classList.contains("in-script")).toBe(true);
    expect(text.style.fontFamily).toContain("Rellanic");
  });

  it("lets a reader who knows the language switch to English and back", async () => {
    const body = render("Petra", ["Common", "Elvish"]);
    await flush();
    const [elvish, english] = body.querySelectorAll(".language-switch__btn");
    const text = body.querySelector(".letter-parchment__text");
    english.click();
    expect(text.textContent).toBe(record.body);
    expect(text.classList.contains("in-script")).toBe(false);
    expect(text.style.fontFamily).toBe("");
    elvish.click();
    expect(text.textContent).toBe(LanguageScripts.encode(record.body, "Elvish"));
  });

  it("shows the note's own original, and its English as the translation", async () => {
    localStorage.clear();
    loadScript("assets/js/languages.js", { expose: ["LanguageScripts"] });
    globalThis.getSession = () => ({ username: "Petra" });
    globalThis.ContentStore = { getTable: vi.fn().mockResolvedValue([{ name: "Petra", languages: ["Draconic"] }]) };
    const body = document.createElement("div");
    renderCorrespondenceFields({ body: "Dear friend", original: "Thurirl wux", language: "Draconic" }, new Map(), body);
    const text = body.querySelector(".letter-parchment__text");
    expect(text.textContent).toBe("Thurirl wux");
    expect(text.style.fontFamily).toContain("Iokharic");
    await flush();
    body.querySelectorAll(".language-switch__btn")[1].click();
    expect(text.textContent).toBe("Dear friend");
  });

  it("shows a letter that has only its original", () => {
    loadScript("assets/js/languages.js", { expose: ["LanguageScripts"] });
    const body = document.createElement("div");
    renderCorrespondenceFields({ original: "Thurirl wux", language: "Draconic" }, new Map(), body);
    expect(body.querySelector(".letter-parchment__text").textContent).toBe("Thurirl wux");
  });

  it("shows a Common letter as before, with no language bar", () => {
    loadScript("assets/js/languages.js", { expose: ["LanguageScripts"] });
    const body = document.createElement("div");
    renderCorrespondenceFields({ body: "Hello", language: "Common" }, new Map(), body);
    expect(body.querySelector(".letter-parchment__text").textContent).toBe("Hello");
    expect(body.querySelector(".language-bar")).toBeNull();
  });
});

describe("world.js linkedName / linkNames", () => {
  const index = new Map([["a1", { name: "Adventurers' Guild" }]]);

  it("resolves a single linked id through the entity index", () => {
    expect(linkedName("a1", index)).toBe("Adventurers' Guild");
    expect(linkedName("missing", index)).toBeUndefined();
    expect(linkedName(undefined, index)).toBeUndefined();
  });

  it("resolves a list of ids, dropping unresolved entries", () => {
    expect(linkNames(["a1", "missing"], index)).toEqual(["Adventurers' Guild"]);
    expect(linkNames(undefined, index)).toEqual([]);
  });
});

describe("world.js entityHrefs", () => {
  it("resolves a list of ids to their entity pages, dropping unresolved entries", () => {
    const index = new Map([["n1", { name: "Aerin - Mum", table: "npcs" }]]);
    expect(entityHrefs(["n1", "missing"], index)).toEqual([
      { url: "world.html?table=npcs&id=n1", label: "Aerin - Mum" }
    ]);
    expect(entityHrefs(undefined, index)).toEqual([]);
  });
});

describe("world.js list filters", () => {
  const index = new Map([
    ["g1", { name: "Adventurers' Guild" }],
    ["l1", { name: "Lothmyr" }]
  ]);
  const npcs = [
    { id: "n1", name: "Aerin", summary: "A healer.", status: "Dead", connectedGroups: ["g1"], tags: ["Category/People", "Healer"] },
    { id: "n2", name: "Borin", summary: "A smith.", connectedGroups: [], tags: ["Category/People"] },
    { id: "n3", name: "Cass", status: "Alive", connectedGroups: ["g1", "missing"], tags: [] }
  ];

  function stateFor(table, records, selected, search) {
    const facets = tableFacets(table);
    const sel = {};
    facets.forEach((f) => { sel[f.key] = new Set((selected || {})[f.key] || []); });
    return { records, index, facets, selected: sel, search: search || "" };
  }

  it("counts facet values across records, resolving linked names and skipping blanks", () => {
    const [status, groups] = tableFacets("npcs");
    expect(facetOptions(npcs, status, index)).toEqual([
      { value: "Alive", count: 1 },
      { value: "Dead", count: 1 }
    ]);
    expect(facetOptions(npcs, groups, index)).toEqual([{ value: "Adventurers' Guild", count: 2 }]);
  });

  it("leaves Category/ tags out of the Tags facet", () => {
    const tags = tableFacets("npcs").find((f) => f.key === "tag");
    expect(facetOptions(npcs, tags, index)).toEqual([{ value: "Healer", count: 1 }]);
  });

  it("gives tables without their own facets just the Tags facet", () => {
    expect(tableFacets("organisations").map((f) => f.key)).toEqual(["tag"]);
  });

  it("matches everything when nothing is selected", () => {
    const state = stateFor("npcs", npcs);
    expect(npcs.filter((r) => matchesWorldFilters(r, state)).map((r) => r.id)).toEqual(["n1", "n2", "n3"]);
  });

  it("ORs values within a facet and ANDs across facets", () => {
    let state = stateFor("npcs", npcs, { status: ["Dead", "Alive"] });
    expect(npcs.filter((r) => matchesWorldFilters(r, state)).map((r) => r.id)).toEqual(["n1", "n3"]);
    state = stateFor("npcs", npcs, { status: ["Dead", "Alive"], tag: ["Healer"] });
    expect(npcs.filter((r) => matchesWorldFilters(r, state)).map((r) => r.id)).toEqual(["n1"]);
  });

  it("searches name and summary case-insensitively", () => {
    const state = stateFor("npcs", npcs, {}, "smith");
    expect(npcs.filter((r) => matchesWorldFilters(r, state)).map((r) => r.id)).toEqual(["n2"]);
  });

  it("filters locations by capitalized-on-display type and by parent location name", () => {
    const locs = [
      { id: "a", name: "A", locationType: "region", parentLocation: "l1" },
      { id: "b", name: "B", locationType: "hub" }
    ];
    const [type, within] = tableFacets("locations");
    expect(type.format(facetOptions(locs, type, index)[1].value)).toBe("Region");
    expect(facetOptions(locs, within, index)).toEqual([{ value: "Lothmyr", count: 1 }]);
    const state = stateFor("locations", locs, { within: ["Lothmyr"] });
    expect(locs.filter((r) => matchesWorldFilters(r, state)).map((r) => r.id)).toEqual(["a"]);
  });
});

describe("world.js recipe book items", () => {
  it("links a recipe book to its printable copy once books.json has it", async () => {
    const body = document.createElement("div");
    const getTable = vi.spyOn(ContentStore, "getTable").mockResolvedValue([{ id: "items/fire-and-oak" }]);
    await appendBookLink({ id: "items/fire-and-oak" }, body);
    const link = body.querySelector("a.book-read-link");
    expect(link.getAttribute("href")).toBe("books.html?book=items%2Ffire-and-oak");
    expect(getTable).toHaveBeenCalledWith("books");
    getTable.mockRestore();
  });

  it("adds no link when the book wasn't exported", async () => {
    const body = document.createElement("div");
    const getTable = vi.spyOn(ContentStore, "getTable").mockResolvedValue(null);
    await appendBookLink({ id: "items/fire-and-oak" }, body);
    expect(body.querySelector("a")).toBeNull();
    getTable.mockRestore();
  });
});

describe("world.js renderDetail relationship graph", () => {
  it("limits an NPC's relationship graph to people and groups", async () => {
    document.body.innerHTML = '<h1 id="pageTitle"></h1><p id="pageLead"></p><div id="pageBody"></div>';
    loadScript("assets/js/relationship-graph.js", { expose: ["RELATIONSHIP_GRAPH_PEOPLE_TABLES"] });
    const calls = [];
    globalThis.renderRelationshipGraph = (container, id, name, options) => {
      calls.push({ id, name, options });
      return Promise.resolve();
    };
    globalThis.ContentStore = { ...ContentStore,
      getTable: vi.fn().mockResolvedValue([{ id: "n1", name: "Tom" }]),
      getEntityIndex: vi.fn().mockResolvedValue(new Map()),
    };

    await renderDetail("npcs", "n1", { label: "People" });

    expect(calls).toHaveLength(1);
    expect(calls[0].options.tables).toEqual(["characters", "npcs", "organisations"]);
  });
});

describe("world.js formatCoins", () => {
  it("splits decimal gold into gp, sp and cp", () => {
    expect(formatCoins(0.15)).toBe("1 sp 5 cp");
    expect(formatCoins(0.04)).toBe("4 cp");
    expect(formatCoins(0.5)).toBe("5 sp");
    expect(formatCoins(2.3)).toBe("2 gp 3 sp");
    expect(formatCoins(2.35)).toBe("2 gp 3 sp 5 cp");
    expect(formatCoins(1.05)).toBe("1 gp 5 cp");
  });

  it("formats whole gold with thousands separators", () => {
    expect(formatCoins(10)).toBe("10 gp");
    expect(formatCoins(60005)).toBe("60,005 gp");
  });

  it("handles zero, strings and non-numbers", () => {
    expect(formatCoins(0)).toBe("0 gp");
    expect(formatCoins("0.12")).toBe("1 sp 2 cp");
    expect(formatCoins(null)).toBe("");
    expect(formatCoins("priceless")).toBe("priceless");
  });
});

describe("world.js coinsInText", () => {
  it("rewrites decimal gold amounts and leaves whole gold alone", () => {
    expect(coinsInText("- Cost: 0.15 gp\n- Weight: 1 lb.")).toBe("- Cost: 1 sp 5 cp\n- Weight: 1 lb.");
    expect(coinsInText("- Cost: 1,500 gp")).toBe("- Cost: 1,500 gp");
    expect(coinsInText("Costs 2.5 gp or 0.03 gp")).toBe("Costs 2 gp 5 sp or 3 cp");
  });

  it("passes empty values through", () => {
    expect(coinsInText("")).toBe("");
    expect(coinsInText(undefined)).toBe(undefined);
  });
});

describe("world.js item detail cleanup", () => {
  it("formats weight in pounds", () => {
    expect(formatWeight(1)).toBe("1 lb");
    expect(formatWeight(2.5)).toBe("2.5 lb");
  });

  it("drops body lines that repeat the cost/weight chips", () => {
    expect(itemBodyText({ body: "- Cost: 4 cp", cost: 0.04 })).toBe("");
    expect(itemBodyText({ body: "- Armor Class: 2\n- Cost: 10 gp\n- Weight: 6.0 lbs.", cost: 10, weight: 6 }))
      .toBe("- Armor Class: 2");
    expect(itemBodyText({ body: "- Cost: 1 gp\n\nA vial.", cost: 1 })).toBe("A vial.");
  });

  it("keeps a body line when its field has no chip", () => {
    expect(itemBodyText({ body: "- Cost: 4 cp" })).toBe("- Cost: 4 cp");
  });

  it("hides Category/ tags", () => {
    expect(visibleTags(["Category/Item", "Tavern"])).toEqual(["Tavern"]);
    expect(visibleTags(undefined)).toEqual([]);
  });

  it("recognises template placeholder images", () => {
    expect(isPlaceholderImage("assets/shared/z_assets/Template_Item_Placeholder.jpg")).toBe(true);
    expect(isPlaceholderImage("assets/items/x/weapon-of-warning.webp")).toBe(false);
  });

  it("builds an item breadcrumb linking to filtered lists", () => {
    const crumbs = detailBreadcrumb("items", { itemType: ["Consumable"], itemSubType: ["Drink"] }, { label: "Items" });
    expect(crumbs.map((c) => c.label)).toEqual(["Items", "Consumable", "Drink"]);
    expect(crumbs[2].href).toBe("world.html?table=items&subtype=Drink");
  });

  it("renders the ale page without placeholder art, duplicate cost, or category tags", async () => {
    document.body.innerHTML = '<h1 id="pageTitle"></h1><p id="pageLead"></p><div id="pageBody"></div>';
    globalThis.ContentStore = { ...ContentStore,
      getTable: vi.fn().mockResolvedValue([{
        id: "ale", name: "Ale (mug)", image: "assets/shared/z_assets/Template_Item_Placeholder.jpg",
        body: "- Cost: 4 cp", itemType: ["Consumable"], itemSubType: ["Drink"], rarity: "Basic - Limited",
        cost: 0.04, weight: 1, tags: ["Category/Item"]
      }]),
      getEntityIndex: vi.fn().mockResolvedValue(new Map()),
    };
    await renderDetail("items", "ale", { label: "Items" });
    const body = document.getElementById("pageBody");
    expect(body.querySelector("img")).toBeNull();
    expect(body.querySelector(".item-description").textContent).toBe("No description yet.");
    expect(body.textContent).not.toContain("Tags");
    expect(body.textContent).toContain("4 cp");
    expect(body.textContent).toContain("1 lb");
    expect(document.getElementById("pageLead").textContent).toBe("Items › Consumable › Drink");
  });
});

describe("world.js item stat card", () => {
  const index = new Map();
  const art = "assets/items/x/ring.webp";

  it("keeps the banner for artifacts and rare-or-better items only", () => {
    expect(itemHasBanner({ itemType: ["Artifact"], rarity: "Common" })).toBe(true);
    expect(itemHasBanner({ rarity: "Rare" })).toBe(true);
    expect(itemHasBanner({ rarity: "Very Rare" })).toBe(true);
    expect(itemHasBanner({ rarity: "Uncommon" })).toBe(false);
    expect(itemHasBanner({ rarity: "Basic - Limited" })).toBe(false);
    expect(itemHasBanner({})).toBe(false);
  });

  it("puts an everyday item's picture beside its stat list", () => {
    const body = document.createElement("div");
    renderItemFields({ name: "Ring", image: art, rarity: "Uncommon", weight: 1, body: "Shiny." }, index, body);
    const card = body.querySelector(".item-card");
    expect(card.classList.contains("item-card--no-image")).toBe(false);
    expect(card.querySelector("img.item-card__image").getAttribute("src")).toBe("data/" + art);
    const rows = [...card.querySelectorAll(".item-stats__row")].map((r) => [r.querySelector("dt").textContent, r.querySelector("dd").textContent]);
    expect(rows).toEqual([["Rarity", "Uncommon"], ["Weight", "1 lb"]]);
    expect(card.querySelector(".item-description--empty")).toBeNull();
    expect(card.querySelector(".item-card__details .item-description").textContent).toBe("Shiny.");
  });

  it("leaves the picture out of the card when it's the banner or a placeholder", () => {
    const rare = document.createElement("div");
    renderItemFields({ name: "Ring", image: art, rarity: "Rare" }, index, rare);
    expect(rare.querySelector(".item-card img")).toBeNull();
    expect(rare.querySelector(".item-card--no-image")).not.toBeNull();

    const placeholder = document.createElement("div");
    renderItemFields({ name: "Ale", image: "assets/shared/z_assets/Template_Item_Placeholder.jpg", cost: 0.04 }, index, placeholder);
    expect(placeholder.querySelector(".item-card img")).toBeNull();
  });

  it("says so when an item has no description yet", () => {
    const body = document.createElement("div");
    renderItemFields({ name: "Blank" }, index, body);
    const desc = body.querySelector(".item-card .item-description");
    expect(desc.classList.contains("item-description--empty")).toBe(true);
    expect(desc.textContent).toBe("No description yet.");
    expect(body.querySelector(".item-card__heading").textContent).toBe("Description");
  });

  it("links type, subtype, rarity and attunement to the filtered items list", () => {
    const body = document.createElement("div");
    renderItemFields({
      name: "Ale", itemType: ["Consumable", "Treasure"], itemSubType: ["Drink"],
      rarity: "Basic - Limited", requiresAttunement: true, cost: 0.04
    }, index, body);
    const hrefs = [...body.querySelectorAll(".item-stats__link")].map((a) => [a.textContent, a.getAttribute("href")]);
    expect(hrefs).toEqual([
      ["Consumable", "world.html?table=items&type=Consumable"],
      ["Treasure", "world.html?table=items&type=Treasure"],
      ["Drink", "world.html?table=items&subtype=Drink"],
      ["Basic - Limited", "world.html?table=items&rarity=Basic%20-%20Limited"],
      ["Required", "world.html?table=items&attunement=Required"]
    ]);
    const typeRow = body.querySelector(".item-stats__row dd");
    expect(typeRow.textContent).toBe("Consumable, Treasure");
  });

  it("shows the banner portrait on the detail page only for banner items", async () => {
    globalThis.ContentStore = { ...ContentStore,
      getTable: vi.fn().mockResolvedValue([
        { id: "a", name: "Ring", image: art, rarity: "Uncommon" },
        { id: "b", name: "Crown", image: art, itemType: ["Artifact"] }
      ]),
      getEntityIndex: vi.fn().mockResolvedValue(new Map()),
    };
    document.body.innerHTML = '<h1 id="pageTitle"></h1><p id="pageLead"></p><div id="pageBody"></div>';
    await renderDetail("items", "a", { label: "Items" });
    expect(document.querySelector(".entry-portrait")).toBeNull();
    expect(document.querySelector(".item-card__image")).not.toBeNull();

    document.body.innerHTML = '<h1 id="pageTitle"></h1><p id="pageLead"></p><div id="pageBody"></div>';
    await renderDetail("items", "b", { label: "Items" });
    expect(document.querySelector(".entry-portrait")).not.toBeNull();
    expect(document.querySelector(".item-card__image")).toBeNull();
  });
});

describe("world.js coins outside item pages", () => {
  it("shows decimal gold as coins in a quest summary subtitle and an entry summary", () => {
    expect(cardSubtitle("organisations", { summary: "Entry is 1.5 gp per team." })).toBe("Entry is 1 gp 5 sp per team.");
    expect(entrySummary("Patch-ups at 0.5 gp a wound.").textContent).toBe("Patch-ups at 5 sp a wound.");
  });
});

describe("world.js item sources (Where to find it)", () => {
  const index = new Map([
    ["p/yat", { name: "Yat", table: "characters" }],
    ["w/inn", { name: "The Gilded Tankard", table: "locations" }],
    ["w/bob", { name: "Bob", table: "npcs" }],
    ["w/aaron", { name: "Aaron", table: "npcs" }],
  ]);
  const edges = [
    { subject: "p/yat", type: "owns", object: "i/ale" },
    { subject: "w/inn", type: "owns", object: "i/ale" },
    { subject: "w/bob", type: "owns", object: "i/ale" },
    { subject: "w/aaron", type: "owns", object: "i/ale" },
    { subject: "w/bob", type: "owns", object: "i/ale" },
    { subject: "w/inn", type: "owns", object: "i/other" },
    { subject: "missing/note", type: "owns", object: "i/ale" },
  ];

  it("groups linking notes by kind, places first, sorted and de-duplicated", () => {
    const groups = itemSources("i/ale", edges, index);
    expect(groups.map((g) => [g.label, g.entries.map((e) => e.label)])).toEqual([
      ["Found at", ["The Gilded Tankard"]],
      ["Held by", ["Aaron", "Bob"]],
      ["Carried by the party", ["Yat"]],
    ]);
    expect(groups[0].entries[0].url).toBe("world.html?table=locations&id=inn");
    expect(groups[2].entries[0].url).toBe("character.html?character=yat&section=items");
  });

  it("returns nothing for an item no note links to", () => {
    expect(itemSources("i/none", edges, index)).toEqual([]);
    expect(itemSources("i/ale", null, index)).toEqual([]);
  });

  it("renders the section only when there is something to list", async () => {
    const getTable = vi.spyOn(ContentStore, "getTable").mockResolvedValue(edges);
    const body = document.createElement("div");
    await renderItemSources({ id: "i/ale" }, index, body);
    expect(body.querySelector(".section-heading").textContent).toBe("Where to find it");
    expect([...body.querySelectorAll("a.tag")].map((a) => a.textContent)).toEqual(["The Gilded Tankard", "Aaron", "Bob", "Yat"]);
    expect(getTable).toHaveBeenCalledWith("relationships");

    const empty = document.createElement("div");
    await renderItemSources({ id: "i/none" }, index, empty);
    expect(empty.children).toHaveLength(0);
    getTable.mockRestore();
  });
});

describe("world.js related items and paging", () => {
  const ale = { id: "ale", name: "Ale (mug)", itemType: ["Consumable"], itemSubType: ["Drink"] };
  const records = [
    ale,
    { id: "wine", name: "Wine", itemType: ["Consumable"], itemSubType: ["Drink"] },
    { id: "mead", name: "Mead", itemType: ["Consumable"], itemSubType: ["Drink"] },
    { id: "bread", name: "Bread", itemType: ["Consumable"], itemSubType: ["Food"] },
    { id: "apple", name: "Apple", itemType: ["Consumable"], itemSubType: ["Food"] },
    { id: "cheese", name: "Cheese", itemType: ["Consumable"], itemSubType: ["Food"] },
    { id: "sword", name: "Sword", itemType: ["Equipment"], itemSubType: ["Weapon"] },
  ];

  it("lists same-subtype items first, then same type, capped at four", () => {
    expect(relatedItems(ale, records).map((r) => r.id)).toEqual(["mead", "wine", "apple", "bread"]);
    expect(relatedItems(records[6], records)).toEqual([]);
  });

  it("finds the neighbours in name order", () => {
    // Ale, Apple, Bread, Cheese, Mead, Sword, Wine
    expect(itemNeighbours(records[3], records)).toEqual({ prev: records[4], next: records[5] });
    const first = itemNeighbours(ale, records);
    expect(first.prev).toBeNull();
    expect(first.next.id).toBe("apple");
    expect(itemNeighbours(records[1], records).next).toBeNull();
  });

  it("renders related cards and previous/next links", () => {
    const body = document.createElement("div");
    renderItemNeighbours(records[3], records, body);
    expect(body.querySelector(".section-heading").textContent).toBe("Related items");
    expect(body.querySelectorAll(".card-grid--related > *")).toHaveLength(4);
    expect(body.querySelector("a[rel=prev]").getAttribute("href")).toBe("world.html?table=items&id=apple");
    expect(body.querySelector("a[rel=next] .item-pager__name").textContent).toBe("Cheese →");
  });

  it("renders nothing for a lone item", () => {
    const body = document.createElement("div");
    renderItemNeighbours(ale, [ale], body);
    expect(body.children).toHaveLength(0);
  });
});

describe("short detail-page ids", () => {
  const records = [
    { id: "3-mechanics/items/drink/ale-mug-", name: "Ale (mug)" },
    { id: "a/ring", name: "Ring" },
    { id: "b/ring", name: "Ring" },
  ];

  it("uses the last path segment without stray dashes", () => {
    expect(ContentStore.shortId("3-mechanics/items/drink/ale-mug-")).toBe("ale-mug");
    expect(ContentStore.shortId("plain")).toBe("plain");
    expect(ContentStore.shortId("x/---")).toBe("x/---");
    expect(ContentStore.detailHref("items", "3-mechanics/items/drink/ale-mug-")).toBe("world.html?table=items&id=ale-mug");
  });

  it("finds a record by its full id or its short id", () => {
    expect(ContentStore.findRecords(records, "3-mechanics/items/drink/ale-mug-")).toEqual([records[0]]);
    expect(ContentStore.findRecords(records, "ale-mug")).toEqual([records[0]]);
    expect(ContentStore.findRecords(records, "ring")).toEqual([records[1], records[2]]);
    expect(ContentStore.findRecords(records, "a/ring")).toEqual([records[1]]);
    expect(ContentStore.findRecords(null, "x")).toEqual([]);
  });

  function stub(list) {
    document.body.innerHTML = '<h1 id="pageTitle"></h1><p id="pageLead"></p><div id="pageBody"></div>';
    globalThis.ContentStore = {
      ...ContentStore,
      getTable: vi.fn().mockResolvedValue(list),
      getEntityIndex: vi.fn().mockResolvedValue(new Map()),
    };
  }

  it("opens an item from its short id and tidies an old full-id URL", async () => {
    stub(records);
    window.history.replaceState(null, "", "/world.html?table=items&id=" + encodeURIComponent(records[0].id));
    await renderDetail("items", records[0].id, { label: "Items" });
    expect(document.getElementById("pageTitle").textContent).toBe("Ale (mug)");
    expect(window.location.search).toBe("?table=items&id=ale-mug");

    stub(records);
    await renderDetail("items", "ale-mug", { label: "Items" });
    expect(document.getElementById("pageTitle").textContent).toBe("Ale (mug)");
  });

  it("asks which one when a short id names two records", async () => {
    stub(records);
    await renderDetail("items", "ring", { label: "Items" });
    const links = [...document.querySelectorAll("#pageBody a.tag")].map((a) => a.getAttribute("href"));
    expect(links).toEqual(["world.html?table=items&id=a%2Fring", "world.html?table=items&id=b%2Fring"]);
  });
});

describe("NPC pages", () => {
  const index = new Map([
    ["q/escort", { name: "Safe Passage", table: "quests" }],
    ["g/guild", { name: "Adventurers' Guild", table: "organisations" }],
    ["w/inn", { name: "The Gilded Tankard", table: "locations" }],
    ["w/forge", { name: "Iron Forge", table: "locations" }],
  ]);

  it("drops template filler summaries and aliases", () => {
    const [a, b, c] = ContentStore.stripTemplateFiller([
      { id: "1", summary: "This is the persons description.", aliases: ["characters other name", "Red"] },
      { id: "2", summary: "A grumpy smith.", aliases: [] },
      { id: "3", summary: "This is the item description." },
    ]);
    expect(a).toEqual({ id: "1", aliases: ["Red"] });
    expect(b.summary).toBe("A grumpy smith.");
    expect(c.summary).toBeUndefined();
    expect(ContentStore.stripTemplateFiller(null)).toBeNull();
  });

  it("recognises deceased statuses", () => {
    expect(isDeceased("Dead")).toBe(true);
    expect(isDeceased(" deceased ")).toBe(true);
    expect(isDeceased("Alive")).toBe(false);
    expect(isDeceased(undefined)).toBe(false);
  });

  it("shows a muted badge for the dead and links quests and groups", async () => {
    const getTable = vi.spyOn(ContentStore, "getTable").mockResolvedValue([]);
    const body = document.createElement("div");
    await renderNpcFields({
      id: "p/bob", status: "Dead",
      connectedQuests: ["q/escort"], connectedGroups: ["g/guild", "g/unknown"],
    }, index, body);
    const badge = body.querySelector(".status-badge");
    expect(badge.classList.contains("status-badge--deceased")).toBe(true);
    expect(badge.textContent).toBe("† Dead");
    const links = [...body.querySelectorAll("a.tag")].map((a) => [a.textContent, a.getAttribute("href")]);
    expect(links).toEqual([
      ["Safe Passage", "world.html?table=quests&id=escort"],
      ["Adventurers' Guild", "world.html?table=organisations&id=guild"],
    ]);
    getTable.mockRestore();
  });

  it("marks a dead person's list card", () => {
    const card = personCard({ id: "p/bob", name: "Bob", status: "Dead" });
    expect(card.classList.contains("card--deceased")).toBe(true);
    expect(card.querySelector(".card-status--deceased").textContent).toBe("† Dead");
    expect(personCard({ id: "p/al", name: "Al", status: "Alive" }).classList.contains("card--deceased")).toBe(false);
  });

  it("lists where to find a person from located-in and works-at edges", async () => {
    const edges = [
      { subject: "p/bob", type: "works-at", object: "w/forge" },
      { subject: "p/bob", type: "located-in", object: "w/inn" },
      { subject: "p/bob", type: "located-in", object: "w/inn" },
      { subject: "p/bob", type: "friend", object: "w/inn" },
      { subject: "p/al", type: "located-in", object: "w/forge" },
    ];
    expect(npcWhereabouts("p/bob", edges, index).map((g) => [g.label, g.entries.map((e) => e.label)])).toEqual([
      ["Found at", ["The Gilded Tankard"]],
      ["Works at", ["Iron Forge"]],
    ]);

    const getTable = vi.spyOn(ContentStore, "getTable").mockResolvedValue(edges);
    const body = document.createElement("div");
    await renderNpcWhereabouts({ id: "p/bob" }, index, body);
    expect(body.querySelector(".section-heading").textContent).toBe("Where to find them");
    const empty = document.createElement("div");
    await renderNpcWhereabouts({ id: "p/nobody" }, index, empty);
    expect(empty.children).toHaveLength(0);
    getTable.mockRestore();
  });
});

describe("Appears in (session mentions)", () => {
  const sessions = [
    { id: "s/12", name: "Session 12 - The tourney concluded", mentions: ["p/loric", "p/petra"] },
    { id: "s/2", name: "Session 2 - The blood pirates", mentions: ["p/loric"] },
    { id: "s/x", name: "Session X - The Grand Tournament", status: "Planned", mentions: ["p/loric"] },
    { id: "s/old", name: "Session 3 - Horizon's landing" },
  ];

  it("lists played sessions that link to the note, oldest first", () => {
    expect(sessionsMentioning("p/loric", sessions).map((s) => s.id)).toEqual(["s/2", "s/12"]);
    expect(sessionsMentioning("p/nobody", sessions)).toEqual([]);
    expect(sessionsMentioning("p/loric", null)).toEqual([]);
  });

  it("renders links to each session's page, or nothing", async () => {
    const getTable = vi.spyOn(ContentStore, "getTable").mockResolvedValue(sessions);
    const body = document.createElement("div");
    await renderAppearances({ id: "p/loric" }, body);
    expect(body.querySelector(".section-heading").textContent).toBe("Appears in");
    expect([...body.querySelectorAll("a.tag")].map((a) => a.getAttribute("href"))).toEqual([
      "session.html?id=s%2F2",
      "session.html?id=s%2F12",
    ]);
    const empty = document.createElement("div");
    await renderAppearances({ id: "p/nobody" }, empty);
    expect(empty.children).toHaveLength(0);
    getTable.mockRestore();
  });
});

describe("family-style NPC names", () => {
  it("rewrites 'Name - family word' as a possessive", () => {
    expect(ContentStore.tidyPersonName("Aerin - Mum")).toBe("Aerin's mother");
    expect(ContentStore.tidyPersonName("Aerin - Dad")).toBe("Aerin's father");
    expect(ContentStore.tidyPersonName("Petra – brother")).toBe("Petra's brother");
    expect(ContentStore.tidyPersonName("Jess - Gran")).toBe("Jess' grandmother");
  });

  it("leaves other names alone", () => {
    expect(ContentStore.tidyPersonName("Ser Gillard")).toBe("Ser Gillard");
    expect(ContentStore.tidyPersonName("Corvin - the Elder")).toBe("Corvin - the Elder");
    expect(ContentStore.tidyPersonName("Horizon - Captain")).toBe("Horizon - Captain");
    expect(ContentStore.tidyPersonName(undefined)).toBe(undefined);
  });

  it("finds a renamed person by their vault name in list search", () => {
    const state = { search: "aerin - mum", facets: [], selected: {}, index: new Map() };
    expect(matchesWorldFilters({ name: "Aerin's mother", vaultName: "Aerin - Mum" }, state)).toBe(true);
  });
});
