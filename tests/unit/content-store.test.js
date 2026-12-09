import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadScript } from "../helpers/load-script.js";

function jsonResponse(body) {
  return { ok: true, json: async () => body };
}

beforeEach(() => {
  vi.restoreAllMocks();
  loadScript("assets/js/content-store.js", { expose: ["ContentStore"] });
});

describe("content-store.js getEntityHref", () => {
  it("routes a character to the shared character.html page", () => {
    const index = new Map([["c1", { name: "Aerin", table: "characters" }]]);
    expect(ContentStore.getEntityHref("c1", index)).toEqual({
      url: "character.html?character=aerin",
      label: "Aerin",
    });
  });

  it("lowercases and hyphenates multi-word character names", () => {
    const index = new Map([["c2", { name: "Ser Gillard", table: "characters" }]]);
    expect(ContentStore.getEntityHref("c2", index).url).toBe("character.html?character=ser-gillard");
  });

  it("routes every other table to world.html with table + id params", () => {
    const index = new Map([["n1", { name: "Aerin - Mum", table: "npcs" }]]);
    expect(ContentStore.getEntityHref("n1", index)).toEqual({
      url: "world.html?table=npcs&id=n1",
      label: "Aerin - Mum",
    });
  });

  it("returns undefined for an id missing from the index", () => {
    expect(ContentStore.getEntityHref("missing", new Map())).toBeUndefined();
  });
});

describe("content-store.js fetching", () => {
  it("caches repeated fetches of the same path", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ hello: "world" }));
    globalThis.fetch = fetchMock;

    const first = await ContentStore.getMapIndex();
    const second = await ContentStore.getMapIndex();

    expect(first).toEqual({ hello: "world" });
    expect(second).toEqual({ hello: "world" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("resolves to null (never rejects) when a fetch fails", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("network down");
    });

    await expect(ContentStore.getMap("mournwyn")).resolves.toBeNull();
  });

  it("retries a request that never answers instead of hanging the page", async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn()
        .mockImplementationOnce(() => new Promise(() => {}))
        .mockImplementationOnce(async () => jsonResponse({ ok: 1 }));
      globalThis.fetch = fetchMock;

      const result = ContentStore.getMap("mournwyn");
      await vi.advanceTimersByTimeAsync(10000);
      await expect(result).resolves.toEqual({ ok: 1 });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives up with null once every attempt has timed out", async () => {
    vi.useFakeTimers();
    try {
      globalThis.fetch = vi.fn(() => new Promise(() => {}));
      const result = ContentStore.getMap("mournwyn");
      await vi.advanceTimersByTimeAsync(20000);
      await expect(result).resolves.toBeNull();
      expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("resolves to null when the response is not ok", async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, json: async () => ({}) }));

    await expect(ContentStore.getMap("mournwyn")).resolves.toBeNull();
  });

  it("looks up a table's file through the manifest", async () => {
    const manifest = { schemaVersion: "1.0.0", tables: { characters: { path: "data/characters.json" } } };
    const characters = [{ id: "c1", name: "Aerin" }];

    globalThis.fetch = vi.fn(async (path) => {
      if (path === "data/manifest.json") return jsonResponse(manifest);
      if (path === "data/characters.json") return jsonResponse(characters);
      if (path === "data-schema.json") return jsonResponse({ version: "1.0.0" });
      throw new Error("unexpected fetch: " + path);
    });

    await expect(ContentStore.getTable("characters")).resolves.toEqual(characters);
  });

  it("resolves a directory-style manifest path to its index.json", async () => {
    const manifest = { schemaVersion: "1.0.0", tables: { bases: { path: "data/bases" } } };
    globalThis.fetch = vi.fn(async (path) => {
      if (path === "data/manifest.json") return jsonResponse(manifest);
      if (path === "data/bases/index.json") return jsonResponse([{ id: "b1" }]);
      if (path === "data-schema.json") return jsonResponse({ version: "1.0.0" });
      throw new Error("unexpected fetch: " + path);
    });

    await expect(ContentStore.getTable("bases")).resolves.toEqual([{ id: "b1" }]);
  });

  it("tidies family-style names in the npcs table only", async () => {
    const manifest = {
      schemaVersion: "1.0.0",
      tables: { npcs: { path: "data/npcs.json" }, items: { path: "data/items.json" } },
    };
    globalThis.fetch = vi.fn(async (path) => {
      if (path === "data/manifest.json") return jsonResponse(manifest);
      if (path === "data/npcs.json") return jsonResponse([{ id: "p/mum", name: "Aerin - Mum" }, { id: "p/loric", name: "Loric" }]);
      if (path === "data/items.json") return jsonResponse([{ id: "i/x", name: "Ale - Mum" }]);
      if (path === "data-schema.json") return jsonResponse({ version: "1.0.0" });
      throw new Error("unexpected fetch: " + path);
    });

    await expect(ContentStore.getTable("npcs")).resolves.toEqual([
      { id: "p/mum", name: "Aerin's mother", vaultName: "Aerin - Mum" },
      { id: "p/loric", name: "Loric" },
    ]);
    await expect(ContentStore.getTable("items")).resolves.toEqual([{ id: "i/x", name: "Ale - Mum" }]);
  });

  it("returns null for a table missing from the manifest", async () => {
    globalThis.fetch = vi.fn(async (path) => {
      if (path === "data/manifest.json") return jsonResponse({ schemaVersion: "1.0.0", tables: {} });
      throw new Error("unexpected fetch: " + path);
    });

    await expect(ContentStore.getTable("quests")).resolves.toBeNull();
  });
});
