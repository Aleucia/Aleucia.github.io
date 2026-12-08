/**
 * Aleucia Session page
 *
 * session.html?id=<session id>: the full account of one played session — its
 * heading, summary, who was there, the whole write-up and the XP awarded
 * ledger, with the logged-in character's column highlighted. The Session
 * Journals timeline (journals.html, a character's own journal, the home and
 * My Character previews) shows only each session's summary and links here.
 *
 * Depends on content-store.js, character-data.js (buildSessionJournal's
 * helpers: sessionDates, sessionSummary, isXpTable, sessionXpFor) and character-page.js
 * (xpTable, sessionDatesLine, emptyState, viewerCharacterName, formatXp).
 */
async function initSessionPage() {
  const body = document.getElementById("pageBody");
  const id = new URLSearchParams(window.location.search).get("id");
  const [sessions, characters] = await Promise.all([
    ContentStore.getTable("sessions"),
    ContentStore.getTable("characters"),
  ]);

  const session = (sessions || []).find(function (s) { return s.id === id; });
  if (!session || session.status === "Planned") {
    body.appendChild(emptyState("This session's tale hasn't been written down."));
    return;
  }
  renderSession(session, characters || [], body);
}

function renderSession(session, characters, body) {
  document.title = "Aleucia — " + session.name;
  const title = document.getElementById("sessionTitle");
  if (title) title.textContent = session.name;

  const lead = document.getElementById("sessionLead");
  if (lead) {
    const dates = sessionDates(session);
    lead.textContent = "";
    if (dates.length) lead.appendChild(sessionDatesLine(dates, "session-account-dates"));
    lead.hidden = !dates.length;
  }

  const article = document.createElement("article");
  article.className = "session-account";

  const summary = sessionSummary(session);
  if (summary) {
    const p = document.createElement("p");
    p.className = "session-account-summary";
    p.textContent = summary;
    article.appendChild(p);
  }

  const namesById = {};
  characters.forEach(function (c) { namesById[c.id] = c.name; });
  const present = (session.attendees || []).map(function (id) { return namesById[id]; }).filter(Boolean);
  if (present.length) {
    const p = document.createElement("p");
    p.className = "session-account-attendees";
    p.textContent = "Present: " + present.join(", ");
    article.appendChild(p);
  }

  const viewer = viewerCharacterName();
  const earned = sessionXpFor(session.xp, viewer);
  if (earned !== undefined) {
    const p = document.createElement("p");
    p.className = "session-account-xp";
    p.textContent = viewer + " earned " + formatXp(earned) + " XP this session";
    article.appendChild(p);
  }

  if (session.body) {
    const text = document.createElement("div");
    text.className = "session-account-body";
    text.textContent = session.body;
    article.appendChild(text);
  }

  if (isXpTable(session.xp)) article.appendChild(xpTable(session.xp, viewer));

  body.appendChild(article);
}
