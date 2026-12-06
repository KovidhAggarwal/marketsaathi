import { describe, expect, it } from "vitest";
import { PlaybookSchema, type Playbook } from "./schemas";
import {
  PLAYBOOK_LIBRARY,
  collectSearchUrls,
  compareWithOwner,
  guessPriceBand,
  isCurrentPlaybook,
  matchLibrary,
  resolvePlaybook,
  sanitizeLivePlaybook,
  type OwnerSnapshot,
} from "./playbooks";
import { MockProvider } from "./ai/mock";

const food = PLAYBOOK_LIBRARY.find((e) => e.key === "food")!.book;

describe("curated playbook library", () => {
  it("has the four shelves, each with 4 brands", () => {
    expect(PLAYBOOK_LIBRARY.map((e) => e.key).sort()).toEqual(["bakery", "beauty", "fashion", "food"]);
    for (const e of PLAYBOOK_LIBRARY) expect(e.book.brands).toHaveLength(4);
  });

  for (const entry of PLAYBOOK_LIBRARY) {
    describe(entry.label, () => {
      it("matches the playbook schema", () => {
        expect(() => PlaybookSchema.parse(entry.book)).not.toThrow();
        expect(entry.book.patterns.length).toBeGreaterThanOrEqual(3);
      });

      it("shows a documented mistake for most brands (never invented to fill a gap)", () => {
        const withMistake = entry.book.brands.filter((b) => b.turningPoints.some((t) => t.kind === "mistake"));
        expect(withMistake.length).toBeGreaterThanOrEqual(2);
      });

      for (const b of entry.book.brands) {
        it(`${b.name}: every fact points at a real https source, and verified facts have one`, () => {
          expect(b.sources.length).toBeGreaterThan(0);
          const ids = new Set(b.sources.map((s) => s.id));
          for (const s of b.sources) expect(s.url).toMatch(/^https:\/\//);
          for (const f of [...b.stats, ...b.turningPoints]) {
            for (const id of f.sourceIds) expect(ids.has(id), `${b.name}: unknown source ${id}`).toBe(true);
            if (f.status === "verified") expect(f.sourceIds.length, `${b.name}: verified without source`).toBeGreaterThan(0);
          }
        });

        it(`${b.name}: has turning points, 2–3 cheap moves and a don't-copy`, () => {
          expect(b.turningPoints.length).toBeGreaterThanOrEqual(4);
          expect(b.copyThis.length).toBeGreaterThanOrEqual(2);
          expect(b.copyThis.length).toBeLessThanOrEqual(3);
          for (const m of b.copyThis) {
            const amounts = (m.cost.replace(/,/g, "").match(/₹(\d+)/g) ?? []).map((x) => Number(x.slice(1)));
            for (const a of amounts) expect(a, `${b.name}: ${m.title} costs too much`).toBeLessThanOrEqual(5000);
          }
          expect(b.dontCopy.length).toBeGreaterThan(0);
          expect(b.whyItWorked.length).toBeGreaterThan(20);
        });
      }
    });
  }
});

describe("matchLibrary", () => {
  it.each([
    ["Homemade masala", "food"],
    ["Pickles & chutneys", "food"],
    ["handloom sarees", "fashion"],
    ["Kurtis", "fashion"],
    ["homemade cakes", "bakery"],
    ["honey soap", "beauty"],
    ["Skincare", "beauty"],
    ["bakery", "bakery"],
  ])("%s → %s", (text, key) => {
    expect(matchLibrary(text)?.key).toBe(key);
  });

  it("returns null for categories it doesn't cover, and falls through to the next text", () => {
    expect(matchLibrary("electronics repair")).toBeNull();
    expect(matchLibrary("Other", "garam masala")?.key).toBe("food");
  });
});

describe("stored playbooks", () => {
  it("ignores old v1 playbooks and falls back to the curated shelf", () => {
    const v1 = { category: "Spices", brands: [{ name: "MDH", timeline: [] }], patterns: ["x"] };
    expect(isCurrentPlaybook(v1)).toBe(false);
    expect(resolvePlaybook("spices", v1)?.version).toBe(2);
    expect(resolvePlaybook("spices", v1)?.category).toBe(food.category);
  });

  it("prefers a stored v2 playbook", () => {
    const live: Playbook = { ...food, mode: "live", headline: "stored" };
    expect(resolvePlaybook("spices", live)?.headline).toBe("stored");
  });

  it("returns null when nothing matches", () => {
    expect(resolvePlaybook("electronics", null)).toBeNull();
  });
});

describe("sanitizeLivePlaybook", () => {
  const brand = food.brands[0];
  const raw: Playbook = {
    ...food,
    mode: "curated",
    brands: [
      {
        ...brand,
        sources: [
          { id: "s1", title: "Real", url: "https://www.example.com/real/" },
          { id: "s2", title: "Invented", url: "https://made-up.example/fake" },
        ],
        stats: [
          { label: "A", value: "₹1 cr", status: "verified", sourceIds: ["s1"] },
          { label: "B", value: "₹9 cr", status: "verified", sourceIds: ["s2"] },
        ],
        turningPoints: [{ ...brand.turningPoints[0], status: "verified", sourceIds: ["s2", "s9"] }],
      },
    ],
  };

  it("keeps only URLs that came back from search and downgrades unsupported verified facts", () => {
    const out = sanitizeLivePlaybook(raw, ["https://example.com/real"]);
    const b = out.brands[0];
    expect(out.mode).toBe("live");
    expect(b.sources.map((s) => s.id)).toEqual(["s1"]);
    expect(b.stats[0]).toMatchObject({ status: "verified", sourceIds: ["s1"] });
    expect(b.stats[1]).toMatchObject({ status: "unverified", sourceIds: [] });
    expect(b.turningPoints[0]).toMatchObject({ status: "unverified", sourceIds: [] });
    expect(() => PlaybookSchema.parse(out)).not.toThrow();
  });
});

describe("collectSearchUrls", () => {
  it("reads search results and citations, ignoring junk and duplicates", () => {
    const urls = collectSearchUrls([
      { type: "web_search_tool_result", content: [{ url: "https://a.in/x", title: "A" }, { url: "ftp://no" }] },
      { type: "text", text: "hi", citations: [{ url: "https://www.a.in/x/", title: "A again" }, { url: "https://b.in", title: "B" }] },
      { type: "server_tool_use" },
      null,
    ]);
    expect(urls.map((u) => u.url)).toEqual(["https://a.in/x", "https://b.in"]);
  });
});

describe("compareWithOwner", () => {
  const blank: OwnerSnapshot = {
    name: "Simran's Masale",
    positioning: null,
    priceBand: null,
    pricePoint: null,
    channels: [],
    story: null,
    visualStyle: null,
  };

  it("shows all five gaps for a brand-new owner, with a concrete first step each", () => {
    const rows = compareWithOwner(food, blank);
    expect(rows.map((r) => r.key)).toEqual(["positioning", "price", "channels", "story", "visual"]);
    expect(rows.every((r) => !r.ok)).toBe(true);
    for (const r of rows) {
      expect(r.brands).toHaveLength(4);
      expect(r.firstStep.length).toBeGreaterThan(15);
    }
    expect(rows.find((r) => r.key === "visual")?.href).toBe("/brand-kit");
  });

  it("closes gaps the owner has already covered", () => {
    const rows = compareWithOwner(food, {
      ...blank,
      positioning: "Small-batch Punjabi masalas",
      priceBand: "budget",
      channels: ["instagram", "whatsapp", "word_of_mouth", "retail_shelves", "quick_commerce", "tv_print", "marketplaces", "own_stores"],
      story: "My mother's recipes",
      visualStyle: "Saffron + Playfair",
    });
    expect(rows.filter((r) => !r.ok).map((r) => r.key)).toEqual([]);
  });

  it("names the channels most winners use that the owner lacks", () => {
    const row = compareWithOwner(food, { ...blank, channels: ["instagram"] }).find((r) => r.key === "channels")!;
    expect(row.ok).toBe(false);
    expect(row.gap).toMatch(/Other shops' shelves/);
  });
});

describe("guessPriceBand", () => {
  it.each([
    ["₹99–₹250", "budget"],
    ["₹300 - ₹1,200", "mid"],
    ["2000-5000", "premium"],
    ["", null],
  ])("%s → %s", (s, band) => expect(guessPriceBand(s)).toBe(band));
});

describe("MockProvider.playbook", () => {
  it("returns the curated shelf for a matching category and no brands otherwise", async () => {
    const ai = new MockProvider();
    expect((await ai.playbook("achaar")).brands.map((b) => b.name)).toContain("JhaJi Store");
    expect((await ai.playbook("electronics")).brands).toHaveLength(0);
  });
});
