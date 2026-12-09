/**
 * dom-helpers.js
 *
 * Small helpers shared by the page scripts: building elements, plain cards
 * and card grids, tag sections, the page heading, empty states, escaping,
 * record pictures and tags, a string hash and print-when-ready.
 * The page layout loads this on every protected page, before any of them.
 */

// A new element with a class, and its text when given.
function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Escapes text for use in HTML, including inside a quoted attribute.
function escapeHtml(str) {
  return (str == null ? "" : String(str))
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// "quest-poster" -> "Quest poster"
function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, " ");
}

function emptyState(text) {
  const p = document.createElement("p");
  p.className = "empty-state";
  p.textContent = text;
  return p;
}

function sectionHeading(text) {
  const h = document.createElement("p");
  h.className = "section-heading";
  h.textContent = text;
  return h;
}

function tagList(names) {
  const wrap = document.createElement("div");
  wrap.className = "tag-list";
  names.forEach(function (name) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = name;
    wrap.appendChild(tag);
  });
  return wrap;
}

// A filter group's label, which folds its list of options away when clicked.
function buildCollapseToggle(label, list) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "filter-label filter-collapse-toggle";
  btn.setAttribute("aria-expanded", "true");
  btn.textContent = label;
  btn.addEventListener("click", function () {
    const collapsed = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    list.hidden = collapsed;
  });
  return btn;
}

// A plain card: a title, an optional line beneath it, and a link when href
// is given.
function simpleCard(title, subtitle, href) {
  const card = document.createElement(href ? "a" : "div");
  card.className = "card";
  if (href) card.href = href;
  card.innerHTML = '<p class="card-title">' + escapeHtml(title) + "</p>" +
    (subtitle == null ? "" : '<p class="card-body">' + escapeHtml(subtitle) + "</p>");
  return card;
}

// A card grid holding one card per entry.
function cardGrid(entries, makeCard) {
  const grid = document.createElement("div");
  grid.className = "card-grid";
  entries.forEach(function (entry) { grid.appendChild(makeCard(entry)); });
  return grid;
}

// A "Browse … →"-style link to another page.
function sectionLink(href, text) {
  const link = document.createElement("a");
  link.className = "section-link";
  link.href = href;
  link.textContent = text;
  return link;
}

// A record's picture (its thumbnail when it has one) under data/, or null.
function recordImage(record) {
  const file = record.thumbFile || record.image;
  return file ? "data/" + file : null;
}

// A small, stable number for a string (32-bit FNV-1a), for picking a look
// that stays the same for the same name on every visit.
function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Opens the print dialog once the fonts and the pictures inside `selector`
// have loaded. A picture that never arrives (offline, a missing file the
// browser keeps retrying) mustn't hold the dialog hostage, so it gives up
// waiting after waitMs. The button is disabled while it waits.
function printWhenReady(selector, waitMs, button) {
  if (button) button.disabled = true;
  const images = Array.prototype.slice.call(document.querySelectorAll(selector + " img"));
  images.forEach(function (img) { img.loading = "eager"; });
  const loaded = images.map(function (img) {
    if (img.complete) return Promise.resolve();
    return new Promise(function (resolve) {
      img.addEventListener("load", resolve, { once: true });
      img.addEventListener("error", resolve, { once: true });
    });
  });
  const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  const giveUp = new Promise(function (resolve) { setTimeout(resolve, waitMs); });
  return Promise.race([Promise.all([fonts].concat(loaded)), giveUp]).then(function () {
    if (button) button.disabled = false;
    window.print();
  });
}

// A section heading with tags beneath it, added to body only when there is
// at least one tag. tags: names (shown as plain tags) or a ready tag list.
function appendTagSection(body, heading, tags) {
  const list = Array.isArray(tags) ? tagList(tags) : tags;
  if (list.children.length) body.append(sectionHeading(heading), list);
}

// The page's tab title ("Aleucia — <title>"), heading and lead line.
function setPageHeading(title, heading, lead) {
  document.title = "Aleucia — " + title;
  document.getElementById("pageTitle").textContent = heading;
  document.getElementById("pageLead").textContent = lead || "";
}

// Every exported note carries a Category/<Table> tag, which is how the
// exporter files it; it means nothing to a reader, so it's never shown.
function visibleTags(tags) {
  return (tags || []).filter(function (tag) { return String(tag).indexOf("Category/") !== 0; });
}
