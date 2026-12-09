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
 * character-page.js (timelineEntry).
 */

async function initJournalsPage() {
  await renderJournals(document.getElementById("pageBody"), 0, "");
}

/**
 * Home page preview of the Session Journals section: the latest `count`
 * played sessions across the whole party (not just the viewer's), oldest of
 * them first, the same way the My Character page previews a character's own.
 */
async function renderLatestJournals(container, count) {
  await renderJournals(container, count || 2, "home-");
}

// Every played session (or only the latest `latest` of them), oldest first.
// idPrefix keeps entry ids unique when the list shares a page with others.
async function renderJournals(container, latest, idPrefix) {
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
  (latest ? entries.slice(-latest) : entries).forEach(function (entry, i) {
    list.appendChild(timelineEntry(entry, idPrefix + i));
  });
  container.appendChild(list);
}
