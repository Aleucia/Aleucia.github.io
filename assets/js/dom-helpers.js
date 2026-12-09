/**
 * dom-helpers.js
 *
 * Small helpers shared by the page scripts (world.js, character-page.js,
 * assets-list.js, the map and spell scripts). The page layout loads this on
 * every protected page, before any of them.
 */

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
