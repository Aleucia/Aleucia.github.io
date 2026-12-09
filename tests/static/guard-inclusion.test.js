import { existsSync, globSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { repoPath } from "../helpers/schema.js";
import { layoutPath, readPage } from "../helpers/front-matter.js";

// Mirrors the PreToolUse hook in .claude/settings.json and the checklist in
// SECURITY.md: every full HTML page except the public login page must load
// guard.js as its first <script>, with no defer/async, so protected content
// never paints before the session check runs.
//
// Most pages are built by Jekyll from _layouts/page.html, which holds their
// <head>. Such a page passes when its layout does: the layout file itself is
// one of the pages checked below.
const PROTECTED_PAGES = globSync(repoPath("**/*.html"), {
  exclude: (p) => p.endsWith("index.html") || p.includes("/tools/") || p.includes("node_modules"),
});

function expectGuardFirst(content) {
  const scriptMatch = content.match(/<script\b[^>]*>/i);
  expect(scriptMatch, "page has no <script> tag at all").not.toBeNull();

  const tag = scriptMatch[0];
  expect(tag, "first <script> tag must load assets/js/guard.js").toMatch(/src=["']assets\/js\/guard\.js["']/);
  expect(tag).not.toMatch(/\bdefer\b/);
  expect(tag).not.toMatch(/\basync\b/);
}

describe("every protected page includes the auth guard first", () => {
  it("found at least one protected page to check", () => {
    expect(PROTECTED_PAGES.length).toBeGreaterThan(0);
  });

  PROTECTED_PAGES.forEach((filePath) => {
    const relative = filePath.slice(repoPath().length + 1);

    it(`${relative}: guard.js is the first <script>, no defer/async`, () => {
      const { content, frontMatter } = readPage(filePath);

      if (frontMatter && frontMatter.layout) {
        // The page's own markup goes inside <main>, after the guard has run.
        expect(existsSync(layoutPath(frontMatter)), `layout '${frontMatter.layout}' not found`).toBe(true);
        expect(content, "a page built from a layout must not open its own <head>").not.toMatch(/<head[\s>]/i);
        expect(readPage(layoutPath(frontMatter)).content).toMatch(/<script src="assets\/js\/guard\.js"><\/script>/);
        return;
      }

      if (!/<head[\s>]/i.test(content)) return; // not a full page (partial/fragment)
      expectGuardFirst(content);
    });
  });
});
