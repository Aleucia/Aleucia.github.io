import { existsSync, globSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { repoPath } from "../helpers/schema.js";
import { readPage } from "../helpers/front-matter.js";

const HTML_FILES = globSync(repoPath("**/*.html"), { exclude: (p) => p.includes("node_modules") });

// Every href/src in these pages is root-relative (no leading "/"), and every
// nested page under characters/ sets <base href="/"> for exactly that
// reason (see SECURITY.md's "Path note"). So every reference below resolves
// against the repo root, regardless of which file it's found in.
const REF_PATTERN = /\b(?:href|src)=["']([^"']+)["']/g;

// Front matter keys that name a file (see _layouts/page.html).
const FRONT_MATTER_REFS = ["back_href", "scripts", "styles"];

function isCheckable(ref) {
  if (!ref) return false;
  if (ref.includes("{{") || ref.includes("{%")) return false; // filled in by Jekyll; checked via front matter
  if (/^([a-z][a-z0-9+.-]*:)?\/\//i.test(ref)) return false; // absolute URL (http:, //cdn, etc.)
  if (ref.startsWith("mailto:") || ref.startsWith("tel:") || ref.startsWith("#")) return false;
  if (ref.startsWith("/")) return false; // site-root absolute; not a repo-relative file check here
  return true;
}

function stripQueryAndHash(ref) {
  return ref.split("#")[0].split("?")[0];
}

describe("internal links and asset references resolve to real files", () => {
  HTML_FILES.forEach((filePath) => {
    const relative = filePath.slice(repoPath().length + 1);
    const { content, frontMatter } = readPage(filePath);
    const found = Array.from(content.matchAll(REF_PATTERN), (match) => match[1]);
    FRONT_MATTER_REFS.forEach((key) => {
      if (frontMatter && frontMatter[key]) found.push(...[].concat(frontMatter[key]));
    });

    const refs = new Set();
    found.forEach((ref) => {
      const target = stripQueryAndHash(ref);
      if (isCheckable(ref) && target) refs.add(target);
    });

    refs.forEach((ref) => {
      it(`${relative}: '${ref}' exists`, () => {
        expect(existsSync(repoPath(ref)), `${relative} references missing file '${ref}'`).toBe(true);
      });
    });
  });
});
