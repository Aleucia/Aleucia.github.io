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

  if (session.body) article.appendChild(accountBody(session.body));

  if (isXpTable(session.xp)) article.appendChild(xpTable(session.xp, viewer));

  body.appendChild(article);
}

// The write-up (data-schema.json's sessions.body, exported with
// keepStructure): "# Heading" lines become headings, "- " items become
// bulleted lists nested two spaces per level, and other lines become
// paragraphs, a run of them broken by blank lines. A body from an older
// export has no "#" markers; its headings simply read as short paragraphs.
// Everything is set as text, never as HTML.
function accountBody(text) {
  const root = document.createElement("div");
  root.className = "session-account-body";

  const lines = text.split("\n");
  const levels = lines
    .map(function (line) { const m = /^(#{1,6})\s+\S/.exec(line); return m ? m[1].length : 0; })
    .filter(Boolean);
  const topLevel = levels.length ? Math.min.apply(null, levels) : 1;

  let paragraph = null;
  let lists = []; // open <ul>s, outermost first

  const closeParagraph = function () { paragraph = null; };
  const closeLists = function () { lists = []; };

  lines.forEach(function (line) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const item = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line);

    if (heading) {
      closeParagraph();
      closeLists();
      const level = Math.min(2 + heading[1].length - topLevel, 4);
      const h = document.createElement("h" + level);
      h.className = "session-account-heading";
      h.textContent = heading[2].trim();
      root.appendChild(h);
    } else if (item) {
      closeParagraph();
      const depth = Math.min(Math.floor(item[1].length / 2), lists.length);
      lists = lists.slice(0, depth + 1);
      if (!lists[depth]) {
        const ul = document.createElement("ul");
        ul.className = "session-account-list";
        if (depth === 0) root.appendChild(ul);
        else {
          const parent = lists[depth - 1].lastElementChild || lists[depth - 1].appendChild(document.createElement("li"));
          parent.appendChild(ul);
        }
        lists[depth] = ul;
      }
      const li = document.createElement("li");
      li.textContent = item[2].trim();
      lists[depth].appendChild(li);
    } else if (!line.trim()) {
      closeParagraph();
      closeLists();
    } else {
      closeLists();
      if (paragraph) {
        paragraph.appendChild(document.createElement("br"));
        paragraph.appendChild(document.createTextNode(line.trim()));
      } else {
        paragraph = document.createElement("p");
        paragraph.textContent = line.trim();
        root.appendChild(paragraph);
      }
    }
  });
  return root;
}
