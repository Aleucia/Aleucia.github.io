/**
 * Aleucia Player Menu
 *
 * Injects the left-edge menu toggle and its slide-out panel on every
 * protected page, once a session exists. Load this after auth.js:
 *   <script src="assets/js/auth.js"></script>
 *   <script src="assets/js/nav-menu.js"></script>
 *
 * Paths below are root-relative on purpose: every page (including
 * character.html) lives at the site root, so the same paths resolve
 * correctly wherever this runs.
 *
 * The site's structure, shared by the slide-out menu (below), home.html's
 * section cards and the section hub pages (world.html with no ?table=, and
 * equipment.html) via renderSiteHub(). Two levels: each top-level section
 * has its own page, and its children are the pages inside it.
 *
 * character.html resolves to this session's own character when ?character=
 * is omitted (see character-page.js), so the My Character links only need
 * ?section= — and the bare character.html is the character's overview.
 */
var SITE_NAV = [
  { key: "home", label: "Home", href: "home.html" },
  {
    key: "character",
    label: "My Character",
    href: "character.html",
    lead: "Your own chronicle within the world of Aleucia.",
    children: [
      { label: "Session Journals", href: "character.html?section=timeline", lead: "The chronicle of your journey through Aleucia." },
      { label: "Quests", href: "character.html?section=quests", lead: "Active threads, completed deeds, and forgotten oaths." },
      { label: "Relationships", href: "character.html?section=relationships", lead: "Those whose fates have crossed and entwined with yours." },
      { label: "Correspondence", href: "character.html?section=correspondence", lead: "Letters, notes, and rumours you've sent, received, or kept." },
      { label: "Inventory", href: "character.html?section=items", lead: "Everything you carry — the gear, treasures, and trinkets you own." },
      { label: "Recipes", href: "character.html?section=recipes", lead: "The crafts and formulae you have learned." },
      { label: "Crafting Planner", href: "character.html?section=crafting", lead: "Choose what to make, and see what you hold and what you still need." },
      { label: "Spells", href: "character.html?section=spellbook", lead: "The arcane formulae you have gathered and mastered." }
    ]
  },
  {
    key: "journals",
    label: "Session Journals",
    href: "journals.html",
    lead: "Every session played across Aleucia, and who was there."
  },
  {
    key: "world",
    label: "The World",
    href: "world.html",
    lead: "Lands, powers, people and the threads that bind them.",
    children: [
      { label: "Locations", href: "world.html?table=locations", lead: "Lands, regions, and points of interest across Aleucia." },
      { label: "Factions", href: "world.html?table=organisations", lead: "The powers that move in shadow and in light." },
      { label: "People", href: "world.html?table=npcs", lead: "Notable figures your party has encountered." },
      { label: "Quests", href: "world.html?table=quests", lead: "Threads, deeds, and rumours across the world." }
    ]
  },
  {
    key: "equipment",
    label: "Equipment",
    href: "equipment.html",
    lead: "Arms, goods and treasures, and the recipes that make them.",
    children: [
      { label: "Items", href: "world.html?table=items", lead: "Artefacts, treasures, and trade goods found across Aleucia." },
      { label: "Recipes", href: "world.html?table=recipes", lead: "Crafting recipes and the recipe books that hold them." }
    ]
  },
  {
    key: "assets",
    label: "Assets",
    href: "assets.html",
    // Reached from the side menu only; no section of its own on Home.
    onHome: false,
    lead: "Maps, letters, quest posters, and other documents gathered across Aleucia."
  }
];

function siteNavSection(key) {
  return SITE_NAV.find(function (section) { return section.key === key; }) || null;
}

function navMenuLink(entry, className) {
  var a = document.createElement("a");
  a.href = entry.href;
  a.className = className;
  a.textContent = entry.label;
  return a;
}

/**
 * A card grid with one card per page in `pages` (a SITE_NAV section's
 * children): the page's name and its one-line description.
 */
function buildSiteCardGrid(pages) {
  var grid = document.createElement("div");
  grid.className = "card-grid";
  (pages || []).forEach(function (page) {
    var card = document.createElement("a");
    card.className = "card";
    card.href = page.href;
    var title = document.createElement("p");
    title.className = "card-title";
    title.textContent = page.label;
    var body = document.createElement("p");
    body.className = "card-body";
    body.textContent = page.lead || "";
    card.appendChild(title);
    card.appendChild(body);
    grid.appendChild(card);
  });
  return grid;
}

/**
 * Fills `container` with one card per child page of the SITE_NAV section
 * `key` (a hub page: The World, Equipment).
 */
function renderSiteHub(key, container) {
  var section = siteNavSection(key);
  if (!section || !container) return;
  container.appendChild(buildSiteCardGrid(section.children));
}

var HOME_COLLAPSED_KEY = "aleuciaHomeCollapsed";

function readHomeCollapsed() {
  try {
    var keys = JSON.parse(localStorage.getItem(HOME_COLLAPSED_KEY));
    if (Array.isArray(keys)) return keys;
  } catch (e) { /* storage unavailable or corrupt */ }
  return [];
}

function writeHomeCollapsed(keys) {
  try {
    localStorage.setItem(HOME_COLLAPSED_KEY, JSON.stringify(keys));
  } catch (e) { /* storage unavailable */ }
}

/**
 * Fills `container` (home.html) with one section per top-level SITE_NAV
 * entry other than Home, laid out like the player page's sections: a
 * heading that opens the section's own page, its description, then a card
 * for each of its pages (or, for a section with no pages, a button to open
 * it). A chevron beside the heading folds the section away; which sections
 * are folded is remembered in the browser. A section marked onHome: false
 * is left off.
 *
 * `previews` maps a section key to a function(body) that fills that
 * section with a preview of its page instead of cards (the latest session
 * journals); the "Open …" button follows it.
 */
function renderSiteSections(container, previews) {
  if (!container) return;
  var collapsed = readHomeCollapsed();

  SITE_NAV.forEach(function (section) {
    if (section.key === "home" || section.onHome === false) return;

    var el = document.createElement("section");
    el.className = "player-section home-section";
    el.id = "home-section-" + section.key;

    var header = document.createElement("div");
    header.className = "home-section-header";

    var heading = document.createElement("h2");
    heading.className = "player-section-title home-section-title";
    heading.appendChild(navMenuLink(section, "home-section-link"));
    header.appendChild(heading);

    var body = document.createElement("div");
    body.className = "home-section-body";
    body.id = "home-section-body-" + section.key;

    var toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "home-section-toggle";
    toggle.setAttribute("aria-controls", body.id);
    toggle.setAttribute("aria-label", "Show or hide " + section.label);
    header.appendChild(toggle);
    el.appendChild(header);

    if (section.lead) {
      var lead = document.createElement("p");
      lead.className = "player-section-lead";
      lead.textContent = section.lead;
      el.appendChild(lead);
    }

    var preview = previews && previews[section.key];
    if (preview) {
      var previewBox = document.createElement("div");
      previewBox.className = "player-section-preview";
      body.appendChild(previewBox);
      preview(previewBox);
    }

    if (section.children && section.children.length) {
      body.appendChild(buildSiteCardGrid(section.children));
    } else {
      var open = navMenuLink(section, "player-section-btn");
      open.textContent = "Open " + section.label + " \u2192";
      body.appendChild(open);
    }
    el.appendChild(body);

    function setExpanded(expanded) {
      toggle.setAttribute("aria-expanded", String(expanded));
      body.hidden = !expanded;
      el.classList.toggle("home-section--collapsed", !expanded);
    }
    setExpanded(collapsed.indexOf(section.key) === -1);

    toggle.addEventListener("click", function () {
      var expand = toggle.getAttribute("aria-expanded") !== "true";
      setExpanded(expand);
      var keys = readHomeCollapsed().filter(function (k) { return k !== section.key; });
      if (!expand) keys.push(section.key);
      writeHomeCollapsed(keys);
    });

    container.appendChild(el);
  });
}

/**
 * The SITE_NAV link the current page belongs to: same file, and every query
 * parameter the link names has the same value here (extra parameters, such
 * as a detail page's &id=, are ignored). The link naming the most parameters
 * wins, so world.html?table=items&id=x is Equipment > Items, not the bare
 * world.html of The World. Returns {section, link} or null.
 */
function currentSiteNavEntry(location) {
  var loc = location || window.location;
  var file = loc.pathname.split("/").pop() || "index.html";
  var params = new URLSearchParams(loc.search);
  var best = null;
  var bestScore = -1;

  function consider(section, link) {
    var url = new URL(link.href, "https://example.invalid/");
    if (url.pathname.split("/").pop() !== file) return;
    var score = 0;
    var matches = true;
    url.searchParams.forEach(function (value, key) {
      if (params.get(key) === value) score++;
      else matches = false;
    });
    if (matches && score > bestScore) {
      best = { section: section, link: link };
      bestScore = score;
    }
  }

  SITE_NAV.forEach(function (section) {
    consider(section, section);
    (section.children || []).forEach(function (child) { consider(section, child); });
  });
  return best;
}

(function () {
  function init() {
    var session = typeof getSession === "function" ? getSession() : null;
    if (!session) return;

    // Every page's topbar shows who is logged in. character-page.js may
    // already have put the viewed character's name there, so keep that.
    var sessionUser = document.getElementById("sessionUser");
    if (sessionUser && !sessionUser.textContent) sessionUser.textContent = session.username;

    var toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "nav-menu-toggle";
    toggle.setAttribute("aria-label", "Open menu");
    toggle.setAttribute("aria-expanded", "false");
    toggle.innerHTML = "<span></span><span></span><span></span>";

    var overlay = document.createElement("div");
    overlay.className = "nav-menu-overlay";

    var panel = document.createElement("nav");
    panel.className = "nav-menu-panel";
    panel.setAttribute("aria-label", "Player menu");

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "nav-menu-close";
    closeBtn.setAttribute("aria-label", "Close menu");
    closeBtn.innerHTML = "&times;";
    panel.appendChild(closeBtn);

    var heading = document.createElement("p");
    heading.className = "nav-menu-heading";
    heading.textContent = session.username;
    panel.appendChild(heading);

    // Each section's pages fold away under it. Only the section holding the
    // current page starts open; the chevron beside a section opens or
    // closes its pages without leaving the page.
    var current = currentSiteNavEntry();
    var list = document.createElement("ul");
    list.className = "nav-menu-list";
    SITE_NAV.forEach(function (section) {
      var li = document.createElement("li");
      var link = navMenuLink(section, "nav-menu-link");
      if (current && current.link === section) link.setAttribute("aria-current", "page");

      if (!(section.children && section.children.length)) {
        li.appendChild(link);
        list.appendChild(li);
        return;
      }

      var row = document.createElement("div");
      row.className = "nav-menu-row";
      row.appendChild(link);

      var sub = document.createElement("ul");
      sub.className = "nav-menu-sublist";
      sub.id = "nav-menu-sub-" + section.key;
      section.children.forEach(function (child) {
        var subLi = document.createElement("li");
        var subLink = navMenuLink(child, "nav-menu-link nav-menu-link--sub");
        if (current && current.link === child) subLink.setAttribute("aria-current", "page");
        subLi.appendChild(subLink);
        sub.appendChild(subLi);
      });

      var expanded = !!current && current.section === section;
      sub.hidden = !expanded;

      var expand = document.createElement("button");
      expand.type = "button";
      expand.className = "nav-menu-expand";
      expand.setAttribute("aria-expanded", String(expanded));
      expand.setAttribute("aria-controls", sub.id);
      expand.setAttribute("aria-label", "Show " + section.label + " pages");
      expand.addEventListener("click", function () {
        var isOpen = expand.getAttribute("aria-expanded") === "true";
        expand.setAttribute("aria-expanded", String(!isOpen));
        sub.hidden = isOpen;
      });
      row.appendChild(expand);

      li.appendChild(row);
      li.appendChild(sub);
      list.appendChild(li);
    });
    panel.appendChild(list);

    function open() {
      document.body.classList.add("nav-menu-open");
      toggle.setAttribute("aria-expanded", "true");
    }
    function close() {
      document.body.classList.remove("nav-menu-open");
      toggle.setAttribute("aria-expanded", "false");
    }

    toggle.addEventListener("click", function () {
      if (document.body.classList.contains("nav-menu-open")) close();
      else open();
    });
    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", close);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
    });

    var brand = document.querySelector(".topbar-brand");
    if (brand && brand.parentNode) {
      var topbarLeft = document.createElement("div");
      topbarLeft.className = "topbar-left";
      brand.parentNode.insertBefore(topbarLeft, brand);
      topbarLeft.appendChild(toggle);
      topbarLeft.appendChild(brand);
    } else {
      document.body.appendChild(toggle);
    }

    document.body.appendChild(overlay);
    document.body.appendChild(panel);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
}());
