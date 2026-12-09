/**
 * Aleucia Assets — one filterable list of every in-world document the party
 * can look at: maps (data/maps/index.json, written by Obsidian Cast's
 * maps-exporter.ts) and correspondence records (letters, quest posters,
 * notes, rumours — whatever each note's correspondence_type says).
 *
 * Maps link to their own map.html?id=<id> viewer; correspondence links to
 * world.html?table=correspondence&id=<id>.
 *
 * A sidebar narrows the list by asset type ("Map", or the correspondence
 * record's correspondenceType), by the location type of a map's linked
 * location record, and by tags. Location data is joined via
 * locations.mapId, falling back to the location id's basename when mapId
 * isn't populated yet (same convention world.js's renderLocationMap uses).
 *
 * The filters are drawn by filter-list.js. The type filter can be
 * preselected from the URL, e.g. assets.html?type=Map or
 * assets.html?type=Letter&type=Quest%20Poster.
 */

const MAP_ASSET_TYPE = "Map";
const DEFAULT_CORRESPONDENCE_TYPE = "Correspondence";

const ASSET_FACETS = [
  { key: "type", label: "Type", value: function (a) { return a.assetType; } },
  { key: "locationType", label: "Location Type", value: function (a) { return a.locationType; }, format: capitalize },
  { key: "tag", label: "Tags", value: function (a) { return a.tags; } },
];

async function initAssetsList() {
  const [mapIndex, locations, correspondence] = await Promise.all([
    ContentStore.getMapIndex(),
    ContentStore.getTable("locations"),
    ContentStore.getTable("correspondence"),
  ]);
  const body = document.getElementById("pageBody");
  const assets = buildAssets(mapIndex, locations, correspondence);

  if (assets.length === 0) {
    body.appendChild(emptyState("No assets recorded yet. Check back as the chronicle grows."));
    return;
  }

  renderFilterList(body, {
    records: assets,
    facets: ASSET_FACETS,
    placeholder: "Search assets…",
    countLabel: "assets",
    emptyText: "No assets match the selected filters.",
    card: assetCard,
  });
}

function buildAssets(mapIndex, locations, correspondence) {
  const maps = (mapIndex || []).map(function (map) { return mapAsset(map, locations); });
  const letters = (correspondence || []).map(correspondenceAsset);
  return maps.concat(letters).sort(function (a, b) { return a.name.localeCompare(b.name); });
}

function mapAsset(map, locations) {
  const location = (locations || []).find(function (loc) {
    return loc.mapId === map.id || (loc.id || "").split("/").pop() === map.id;
  });
  return {
    id: map.id,
    assetType: MAP_ASSET_TYPE,
    name: capitalize(map.id),
    href: "map.html?id=" + encodeURIComponent(map.id),
    thumb: map.thumbFile || map.imageFile,
    locationType: location ? location.locationType : undefined,
    tags: (location && location.tags) || [],
  };
}

function correspondenceAsset(record) {
  return {
    id: record.id,
    assetType: record.correspondenceType || DEFAULT_CORRESPONDENCE_TYPE,
    name: record.name || "",
    href: ContentStore.detailHref("correspondence", record.id),
    thumb: record.thumbFile || record.image,
    summary: record.summary,
    locationType: undefined,
    // Every correspondence note carries Category/Correspondence (it's how the
    // exporter finds them), so it says nothing the Type filter doesn't.
    tags: (record.tags || []).filter(function (tag) { return tag.indexOf("Category/") !== 0; }),
  };
}

function assetCard(asset) {
  const card = document.createElement("a");
  card.className = "card asset-card";
  card.href = asset.href;
  // Same reasoning as world.js's location cards: maps prefer the compressed
  // thumbFile over the multi-MB full map image, and offscreen images are
  // deferred (this grid can list every asset on the site at once).
  const thumb = asset.thumb
    ? '<img class="asset-thumb" src="' + escapeHtml(encodeURI("data/" + asset.thumb)) + '" alt="" loading="lazy" decoding="async">'
    : '<div class="asset-thumb asset-thumb--empty"></div>';
  card.innerHTML =
    thumb +
    '<div class="asset-card-text">' +
      '<p class="asset-card-type">' + escapeHtml(asset.assetType) + "</p>" +
      '<p class="card-title">' + escapeHtml(asset.name) + "</p>" +
    "</div>";
  return card;
}

document.addEventListener("DOMContentLoaded", initAssetsList);
