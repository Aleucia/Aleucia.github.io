/**
 * Aleucia Session Journals
 *
 * journals.html: every session that has been played (Planned sessions are
 * the GM's prep and stay hidden), oldest first, each listing the characters
 * who were present, the logged-in character's XP for it, and a button to the
 * session's full account (session.html, see session-page.js). A character's own Session Journals page
 * (character.html?section=timeline) shows only the sessions they attended.
 *
 * Depends on content-store.js, character-data.js (buildSessionJournal) and
 * character-page.js (timelineEntry, emptyState).
 */
/**
 * Home page preview of the Session Journals section: the latest `count`
 * played sessions across the whole party (not just the viewer's), oldest of
 * them first, the same way the My Character page previews a character's own.
 */
async function renderLatestJournals(container, count) {
  const [sessions, characters] = await Promise.all([
    ContentStore.getTable("sessions"),
    ContentStore.getTable("characters"),
  ]);
  const namesById = {};
  (characters || []).forEach(function (c) { namesById[c.id] = c.name; });

  const entries = buildSessionJournal(sessions || [], namesById);
  if (!entries.length) {
    container.appendChild(emptyState("No sessions recorded yet — the tale continues at the table."));
    return;
  }
  const list = document.createElement("div");
  list.className = "timeline";
  entries.slice(-(count || 2)).forEach(function (entry, i) {
    list.appendChild(timelineEntry(entry, "home-" + i));
  });
  container.appendChild(list);
}

async function initJournalsPage() {
  const [sessions, characters] = await Promise.all([
    ContentStore.getTable("sessions"),
    ContentStore.getTable("characters"),
  ]);
  const body = document.getElementById("pageBody");

  const namesById = {};
  (characters || []).forEach(function (c) { namesById[c.id] = c.name; });

  const entries = buildSessionJournal(sessions || [], namesById);
  if (!entries.length) {
    body.appendChild(emptyState("No sessions recorded yet — the tale continues at the table."));
    return;
  }

  const list = document.createElement("div");
  list.className = "timeline";
  entries.forEach(function (entry, i) {
    list.appendChild(timelineEntry(entry, i));
  });
  body.appendChild(list);
}
