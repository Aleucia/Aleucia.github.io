import { loadScript } from "./helpers/load-script.js";

// Every protected page loads dom-helpers.js before its own scripts (see
// _layouts/page.html), so the page scripts can rely on its helpers.
loadScript("assets/js/dom-helpers.js");
