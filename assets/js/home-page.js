/**
 * home-page.js
 *
 * Greets the player by name and fills home.html's section panels, with the
 * latest session journals previewed under Session Journals.
 */
(function () {
  const session = getSession();
  if (session) {
    const name = escapeHtml(session.username);
    document.getElementById("welcomeMsg").innerHTML =
      "Welcome back, <strong>" + name + "</strong>. " +
      "The world of Aleucia awaits — more content will appear here as the vault grows.";
    document.getElementById("pageTitle").innerHTML = "Welcome, " + name;
  }

  // Guarded so a stale cached nav-menu.js can't stop the greeting above.
  if (typeof renderSiteSections === "function") {
    renderSiteSections(document.getElementById("siteSections"), {
      journals: function (body) {
        if (typeof renderLatestJournals === "function") renderLatestJournals(body, 2);
      }
    });
  }
}());
