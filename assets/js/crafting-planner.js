/**
 * Aleucia Crafting Planner — character.html?section=crafting
 *
 * Pick something to make and see, for each recipe the character knows that
 * makes it: what each ingredient needs, how many they hold, and what is
 * still missing. A missing ingredient the character can make themselves
 * links straight to its own plan, so they can work back to raw materials;
 * everything else ends up on a "still to find" list.
 *
 *   character.html?section=crafting                 the list of things they can make
 *   character.html?section=crafting&item=<name>     the plan for one of them
 *
 * Everything comes from the exported data (see data-schema.json):
 *   - craftingSkills on the character record ({profession, tier}),
 *   - inventory: "owns" edges in relationships (qty, default 1) to items,
 *   - known recipes: Default recipes their professions reach (the exporter
 *     publishes exactly those), recipes on their knownRecipes list, loose
 *     recipe cards they own, and every recipe in a recipe book they own.
 *
 * Tiers and modifiers follow the vault's Crafting Rules: a crafter can
 * attempt a recipe one tier above their own at -20, and gains +10 per tier
 * they are above it (up to +30). Two or more tiers below can't be attempted.
 */

const CRAFT_TIERS = ["Novice", "Competent", "Advanced", "Master"];
const CRAFT_TIER_MODIFIER = { "-1": -20, "0": 0, "1": 10, "2": 20, "3": 30 };

function craftTierIndex(tier) {
  return CRAFT_TIERS.findIndex(function (t) { return t.toLowerCase() === String(tier || "").trim().toLowerCase(); });
}

function craftKey(name) {
  return String(name || "").trim().toLowerCase();
}

// name (lowercased) -> { name, qty } of everything the character holds.
function buildCraftInventory(record, edges, items) {
  const byId = {};
  items.forEach(function (item) { byId[item.id] = item; });
  const inventory = {};
  edges.forEach(function (e) {
    if (e.subject !== record.id || e.type !== "owns") return;
    const item = byId[e.object];
    if (!item) return;
    const key = craftKey(item.name);
    const qty = typeof e.qty === "number" && e.qty > 0 ? e.qty : 1;
    if (inventory[key]) inventory[key].qty += qty;
    else inventory[key] = { name: item.name, qty: qty };
  });
  return inventory;
}

// The best way this character can attempt a recipe: which profession, at
// what modifier — or { ok: false } if none of their professions reaches it.
function craftAttempt(recipe, skills) {
  const recipeTier = Math.max(0, craftTierIndex(recipe.craftingTier));
  const crafters = (recipe.crafter || []).map(craftKey);
  let best = null;
  (skills || []).forEach(function (s) {
    if (!s || crafters.indexOf(craftKey(s.profession)) === -1) return;
    const diff = Math.min(3, Math.max(0, craftTierIndex(s.tier)) - recipeTier);
    if (diff < -1) return;
    if (!best || diff > best.diff) best = { diff: diff, profession: s.profession };
  });
  if (!best) return { ok: false };
  const modifier = CRAFT_TIER_MODIFIER[String(best.diff)];
  const chance = typeof recipe.baseSuccess === "number" ? Math.max(0, Math.min(100, recipe.baseSuccess + modifier)) : undefined;
  return { ok: true, profession: best.profession, modifier: modifier, chance: chance, stretch: best.diff < 0 };
}

// Every recipe the character knows, each tagged with how they know it.
function collectCraftRecipes(record, edges, recipes, books) {
  const known = [];
  const byId = {};
  const recipesById = {};
  recipes.forEach(function (r) { recipesById[r.id] = r; });
  const booksById = {};
  books.forEach(function (b) { booksById[b.id] = b; });
  const skills = record.craftingSkills || [];

  function add(recipe, via) {
    if (!recipe || !recipe.id) return;
    if (byId[recipe.id]) {
      if (byId[recipe.id].via.indexOf(via) === -1) byId[recipe.id].via.push(via);
      return;
    }
    const entry = Object.assign({}, recipe, { via: [via], attempt: craftAttempt(recipe, skills) });
    byId[recipe.id] = entry;
    known.push(entry);
  }

  (record.knownRecipes || []).forEach(function (id) { add(recipesById[id], "Taught"); });
  edges.forEach(function (e) {
    if (e.subject !== record.id || e.type !== "owns") return;
    if (recipesById[e.object]) add(recipesById[e.object], "Recipe card");
    const book = booksById[e.object];
    if (book) (book.recipes || []).forEach(function (r) { add(r, book.name); });
  });
  recipes.forEach(function (r) {
    if (String(r.recipeSource || "").toLowerCase() !== "default") return;
    const attempt = craftAttempt(r, skills);
    if (attempt.ok) add(r, attempt.profession + " (" + (r.craftingTier || "Novice") + ")");
  });
  return known;
}

// What one attempt at a recipe needs against what the character holds.
function checkCraftRecipe(recipe, inventory) {
  const rows = (recipe.ingredients || []).map(function (ing) {
    const need = typeof ing.qty === "number" && ing.qty > 0 ? ing.qty : 1;
    const held = inventory[craftKey(ing.name)];
    const have = held ? held.qty : 0;
    return { name: ing.name, need: need, have: have, missing: Math.max(0, need - have), required: ing.required !== false };
  });
  const missingRequired = rows.filter(function (r) { return r.required && r.missing > 0; });
  return { rows: rows, ready: missingRequired.length === 0, missingCount: missingRequired.length };
}

// Everything the character can make, grouped by what it produces.
function buildCraftPlanner(record, edges, items, recipes, books) {
  const inventory = buildCraftInventory(record, edges, items);
  const known = collectCraftRecipes(record, edges, recipes, books);
  const targets = {};
  known.forEach(function (recipe) {
    const check = checkCraftRecipe(recipe, inventory);
    (recipe.output || []).forEach(function (out) {
      if (!out || !out.name) return;
      const key = craftKey(out.name);
      const target = targets[key] || (targets[key] = { name: out.name, recipes: [] });
      target.recipes.push({ recipe: recipe, makes: out.qty || 1, check: check });
    });
  });
  const list = Object.keys(targets).map(function (k) {
    const t = targets[k];
    t.ready = t.recipes.some(function (r) { return r.check.ready && r.recipe.attempt.ok; });
    t.fewestMissing = Math.min.apply(null, t.recipes.map(function (r) { return r.check.missingCount; }));
    t.held = inventory[k] ? inventory[k].qty : 0;
    return t;
  }).sort(function (a, b) {
    return (b.ready - a.ready) || (a.fewestMissing - b.fewestMissing) || a.name.localeCompare(b.name);
  });
  return { skills: record.craftingSkills || [], inventory: inventory, targets: list, byName: targets };
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

async function renderCrafting(profile, body) {
  const [characters, items, relationships, recipes, books] = await Promise.all([
    ContentStore.getTable("characters"),
    ContentStore.getTable("items"),
    ContentStore.getTable("relationships"),
    ContentStore.getTable("recipes"),
    ContentStore.getTable("books"),
  ]);
  const record = (characters || []).find(function (c) { return c.id === profile.id; });
  if (!record) { body.appendChild(emptyState("This character could not be found in the roster.")); return; }
  const planner = buildCraftPlanner(record, relationships || [], items || [], recipes || [], books || []);

  body.appendChild(craftSkillsBlock(planner.skills));
  const view = document.createElement("div");
  view.className = "craft-view";
  body.appendChild(view);

  function show(itemName, push) {
    const url = new URL(window.location.href);
    if (itemName) url.searchParams.set("item", itemName); else url.searchParams.delete("item");
    if (push) history.pushState(null, "", url.toString());
    view.textContent = "";
    const target = itemName ? planner.byName[craftKey(itemName)] : null;
    if (target) renderCraftPlan(target, planner, view, show);
    else renderCraftList(planner, view, show);
    if (push) view.scrollIntoView({ block: "start" });
  }
  window.addEventListener("popstate", function () { show(new URLSearchParams(window.location.search).get("item"), false); });
  show(new URLSearchParams(window.location.search).get("item"), false);
}

function craftSkillsBlock(skills) {
  const wrap = document.createElement("div");
  wrap.className = "craft-skills";
  if (!skills.length) {
    wrap.appendChild(emptyState("No crafting professions recorded yet. Ask the DM to add them to your Crafting tab."));
    return wrap;
  }
  skills.forEach(function (s) {
    const chip = document.createElement("span");
    chip.className = "stat-chip";
    chip.innerHTML = escapeHtml(s.profession) + " <strong>" + escapeHtml(s.tier || "Novice") + "</strong>";
    wrap.appendChild(chip);
  });
  return wrap;
}

function renderCraftList(planner, view, show) {
  if (!planner.targets.length) {
    view.appendChild(emptyState("You don't know any recipes yet. Find a recipe book, or a master willing to teach."));
    return;
  }
  const search = document.createElement("input");
  search.type = "search";
  search.className = "craft-search";
  search.placeholder = "What do you want to make?";
  search.setAttribute("aria-label", "Search the things you can make");
  view.appendChild(search);

  const list = document.createElement("ul");
  list.className = "craft-list";
  view.appendChild(list);

  function draw() {
    const q = craftKey(search.value);
    list.textContent = "";
    planner.targets
      .filter(function (t) { return !q || craftKey(t.name).indexOf(q) !== -1; })
      .slice(0, 200)
      .forEach(function (t) {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "craft-list-item";
        const status = t.ready ? "Ready to craft" : "Missing " + t.fewestMissing + " ingredient" + (t.fewestMissing === 1 ? "" : "s");
        btn.innerHTML = '<span class="craft-list-name">' + escapeHtml(t.name) + "</span>" +
          '<span class="craft-badge ' + (t.ready ? "craft-badge--ready" : "craft-badge--missing") + '">' + escapeHtml(status) + "</span>";
        btn.addEventListener("click", function () { show(t.name, true); });
        li.appendChild(btn);
        list.appendChild(li);
      });
    if (!list.children.length) list.appendChild(emptyState("Nothing you know how to make matches that."));
  }
  search.addEventListener("input", draw);
  draw();
}

function renderCraftPlan(target, planner, view, show) {
  const back = document.createElement("button");
  back.type = "button";
  back.className = "craft-back";
  back.textContent = "← Everything you can make";
  back.addEventListener("click", function () { show(null, true); });
  view.appendChild(back);

  const title = document.createElement("h2");
  title.className = "section-heading";
  title.textContent = target.name + (target.held ? " (you hold " + target.held + ")" : "");
  view.appendChild(title);

  const toFind = {};
  target.recipes.forEach(function (entry) {
    view.appendChild(craftRecipeBlock(entry, planner, show, toFind));
  });

  const names = Object.keys(toFind);
  if (names.length) {
    view.appendChild(sectionHeading("Still to find or buy"));
    const ul = document.createElement("ul");
    ul.className = "craft-shopping";
    names.sort().forEach(function (k) {
      const li = document.createElement("li");
      li.textContent = toFind[k].qty + " × " + toFind[k].name;
      ul.appendChild(li);
    });
    view.appendChild(ul);
  }
}

function craftRecipeBlock(entry, planner, show, toFind) {
  const recipe = entry.recipe;
  const block = document.createElement("section");
  block.className = "craft-recipe" + (entry.check.ready ? " craft-recipe--ready" : "");

  const head = document.createElement("div");
  head.className = "craft-recipe-head";
  const facts = [recipe.craftingTier || "Novice"];
  if (recipe.attempt.ok) {
    facts.push(recipe.attempt.profession + (recipe.attempt.stretch ? " (stretch)" : ""));
    if (recipe.attempt.chance !== undefined) facts.push(recipe.attempt.chance + "% to succeed");
  } else {
    facts.push("None of your professions can attempt this yet");
  }
  if (recipe.craftingTime) facts.push(recipe.craftingTime + " day" + (recipe.craftingTime === 1 ? "" : "s"));
  if (recipe.craftingTools && recipe.craftingTools.length) facts.push(recipe.craftingTools.join(", "));
  head.innerHTML = '<p class="card-title">' + escapeHtml(recipe.name) + (entry.makes > 1 ? " — makes " + entry.makes : "") + "</p>" +
    '<p class="craft-recipe-facts">' + escapeHtml(facts.join(" · ")) + "</p>" +
    '<p class="craft-recipe-via">Known from ' + escapeHtml(recipe.via.join(", ")) + "</p>" +
    '<span class="craft-badge ' + (entry.check.ready ? "craft-badge--ready" : "craft-badge--missing") + '">' +
    escapeHtml(entry.check.ready ? "You have everything" : "Missing " + entry.check.missingCount) + "</span>";
  block.appendChild(head);

  const table = document.createElement("table");
  table.className = "craft-table";
  table.innerHTML = "<thead><tr><th>Ingredient</th><th>Need</th><th>Have</th><th>Missing</th></tr></thead>";
  const tbody = document.createElement("tbody");
  entry.check.rows.forEach(function (row) {
    const tr = document.createElement("tr");
    if (!row.required) tr.className = "craft-optional";
    const nameCell = document.createElement("td");
    nameCell.textContent = row.name + (row.required ? "" : " (optional)");
    tr.appendChild(nameCell);
    [row.need, row.have].forEach(function (n) {
      const td = document.createElement("td");
      td.className = "craft-num";
      td.textContent = n;
      tr.appendChild(td);
    });
    const miss = document.createElement("td");
    miss.className = "craft-num";
    if (row.missing === 0) {
      miss.innerHTML = '<span class="craft-ok">✓</span>';
    } else {
      miss.appendChild(document.createTextNode(row.missing + " "));
      const sub = planner.byName[craftKey(row.name)];
      if (sub) {
        const go = document.createElement("button");
        go.type = "button";
        go.className = "craft-target";
        go.textContent = "Craft it →";
        go.addEventListener("click", function () { show(sub.name, true); });
        miss.appendChild(go);
      } else if (row.required) {
        const k = craftKey(row.name);
        toFind[k] = { name: row.name, qty: Math.max(toFind[k] ? toFind[k].qty : 0, row.missing) };
      }
    }
    tr.appendChild(miss);
    tbody.appendChild(tr);
  });
  if (!entry.check.rows.length) {
    const tr = document.createElement("tr");
    tr.innerHTML = '<td colspan="4">Nothing but the tools and the time.</td>';
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  block.appendChild(table);
  return block;
}
