/**
 * filter-list.js
 *
 * A searchable, filterable card grid: a sidebar with a search box, a group of
 * tick boxes per facet and a Clear button, beside the cards that match. Used
 * by assets.html and by world.html's list pages (world.html?table=...).
 *
 * A facet is { key, label, value(record, index), format? }. value() pulls a
 * string or string[] off a record; values that resolve to nothing are
 * skipped, and a facet with no values at all isn't shown. key names the URL
 * parameter that can preselect it (e.g. world.html?table=items&rarity=Rare).
 * A record passes when it matches the search text and, for every facet with
 * something ticked, carries at least one of the ticked values.
 */

function facetValues(facet, record, index) {
  const value = facet.value(record, index);
  const values = Array.isArray(value) ? value : [value];
  return values.filter(function (v) { return v !== undefined && v !== null && v !== ""; }).map(String);
}

// Distinct values (with counts against the full, unfiltered list) for one
// facet, sorted alphabetically.
function facetOptions(records, facet, index) {
  const counts = new Map();
  records.forEach(function (record) {
    facetValues(facet, record, index).forEach(function (v) { counts.set(v, (counts.get(v) || 0) + 1); });
  });
  return Array.from(counts.keys())
    .sort(function (a, b) { return a.localeCompare(b); })
    .map(function (value) { return { value: value, count: counts.get(value) }; });
}

// state: { search, facets, selected: { [facet.key]: Set }, index }. Search
// covers the name, the vault's own name for renamed people, and the summary.
function matchesFilters(record, state) {
  if (state.search) {
    const haystack = ((record.name || "") + " " + (record.vaultName || "") + " " + (record.summary || "")).toLowerCase();
    if (haystack.indexOf(state.search) === -1) return false;
  }
  return state.facets.every(function (facet) {
    const selected = state.selected[facet.key];
    if (!selected || selected.size === 0) return true;
    return facetValues(facet, record, state.index).some(function (v) { return selected.has(v); });
  });
}

/**
 * Builds the sidebar and grid into `container` and shows the matching cards.
 *
 * list: {
 *   records, facets, index,   // index is passed on to each facet's value()
 *   placeholder,              // the search box's placeholder text
 *   countLabel,               // "12 of 30 <countLabel>"
 *   emptyText,                // shown when nothing matches
 *   card(record)              // builds one record's card
 * }
 * Returns the list's state, which the sidebar's controls update.
 */
function renderFilterList(container, list) {
  const params = new URLSearchParams(window.location.search);
  const state = { records: list.records, facets: list.facets, index: list.index, search: "", selected: {} };
  state.facets.forEach(function (facet) { state.selected[facet.key] = new Set(params.getAll(facet.key)); });

  const layout = document.createElement("div");
  layout.className = "assets-layout";

  const sidebar = document.createElement("aside");
  sidebar.className = "assets-sidebar";

  const results = document.createElement("div");
  results.className = "assets-results";
  const count = document.createElement("p");
  count.className = "filter-results-count";
  const grid = document.createElement("div");
  grid.className = "card-grid";
  const empty = emptyState(list.emptyText);
  empty.hidden = true;
  results.append(count, grid, empty);

  function render() {
    const shown = state.records.filter(function (record) { return matchesFilters(record, state); });
    count.textContent = shown.length + " of " + state.records.length + " " + list.countLabel;
    grid.replaceChildren.apply(grid, shown.map(list.card));
    grid.hidden = shown.length === 0;
    empty.hidden = shown.length !== 0;
  }

  sidebar.appendChild(buildSearchFilter(list.placeholder, function (text) {
    state.search = text;
    render();
  }));
  state.facets.forEach(function (facet) {
    const options = facetOptions(state.records, facet, state.index);
    if (options.length) sidebar.appendChild(buildCheckboxFilter(facet, options, state.selected[facet.key], render));
  });
  sidebar.appendChild(buildClearButton(function () {
    state.search = "";
    Object.keys(state.selected).forEach(function (key) { state.selected[key].clear(); });
    sidebar.querySelectorAll("input").forEach(function (el) {
      if (el.type === "checkbox") el.checked = false;
      else el.value = "";
    });
    render();
  }));

  layout.append(sidebar, results);
  container.appendChild(layout);
  render();
  return state;
}

function buildSearchFilter(placeholder, onSearch) {
  const wrap = document.createElement("div");
  wrap.className = "filter-group";

  const label = document.createElement("label");
  label.className = "filter-label";
  label.setAttribute("for", "filterSearchInput");
  label.textContent = "Search";

  const input = document.createElement("input");
  input.type = "search";
  input.id = "filterSearchInput";
  input.className = "filter-search-input";
  input.placeholder = placeholder;
  input.addEventListener("input", function () { onSearch(input.value.trim().toLowerCase()); });

  wrap.append(label, input);
  return wrap;
}

function buildCheckboxFilter(facet, options, selectedSet, onChange) {
  const wrap = document.createElement("div");
  wrap.className = "filter-group";

  const list = document.createElement("div");
  list.className = "filter-checkbox-list";
  options.forEach(function (option) {
    const optionLabel = document.createElement("label");
    optionLabel.className = "filter-checkbox";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = option.value;
    input.checked = selectedSet.has(option.value);
    input.addEventListener("change", function () {
      if (input.checked) selectedSet.add(option.value);
      else selectedSet.delete(option.value);
      onChange();
    });

    const text = document.createElement("span");
    text.textContent = facet.format ? facet.format(option.value) : option.value;

    const countTag = document.createElement("span");
    countTag.className = "filter-checkbox-count";
    countTag.textContent = "(" + option.count + ")";

    optionLabel.append(input, text, countTag);
    list.appendChild(optionLabel);
  });

  wrap.append(buildCollapseToggle(facet.label, list), list);
  return wrap;
}

function buildClearButton(onClear) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "filter-clear-btn";
  btn.textContent = "Clear filters";
  btn.addEventListener("click", onClear);
  return btn;
}
