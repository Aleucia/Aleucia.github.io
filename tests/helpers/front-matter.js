import { readFileSync } from "node:fs";
import { repoPath } from "./schema.js";

/**
 * Reads a page's Jekyll front matter: the "---" block at the top of the
 * site's pages (see _layouts/page.html). Handles only the forms the pages
 * use: `key: value`, `key: [ "a", "b" ]` and a `key:` followed by "  - item"
 * lines. Returns null for a file with no front matter.
 */
export function readFrontMatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) return null;

  const data = {};
  let listKey = null;
  match[1].split(/\r?\n/).forEach((line) => {
    const item = line.match(/^\s+-\s+(.+)$/);
    if (item && listKey) {
      data[listKey].push(unquote(item[1]));
      return;
    }
    const pair = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (!pair) return;
    const [, key, value] = pair;
    listKey = null;
    if (value === "") {
      data[key] = [];
      listKey = key;
    } else if (value.startsWith("[")) {
      data[key] = value.replace(/^\[|\]$/g, "").split(",").map((v) => unquote(v.trim())).filter(Boolean);
    } else {
      data[key] = value === "true" ? true : value === "false" ? false : unquote(value);
    }
  });
  return data;
}

function unquote(value) {
  return value.replace(/^["']|["']$/g, "");
}

// The layout file a page's front matter names, or null if it names none.
export function layoutPath(frontMatter) {
  if (!frontMatter || !frontMatter.layout) return null;
  const file = repoPath("_layouts", frontMatter.layout + ".html");
  return file;
}

export function readPage(filePath) {
  const content = readFileSync(filePath, "utf-8");
  return { content, frontMatter: readFrontMatter(content) };
}
