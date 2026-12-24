import { afterEach, describe, expect, it, vi } from "vitest";
import { handleCategoryMetaRequest } from "../../api/category-meta";

const indexHtml =
  '<html><head><title>Startup News Room</title><meta name="description" content="Default" /><link rel="canonical" href="https://startupnewsroom.in/" /><meta property="og:url" content="https://startupnewsroom.in/" /></head><body><div id="root"></div></body></html>';

describe("category metadata function", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("server-renders category stories and category SEO metadata", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/index.html")) return new Response(indexHtml);
      if (url.endsWith("/categories")) {
        return new Response(
          JSON.stringify({
            data: [{ slug: "funding", name: "Funding", description: "Rounds and investors." }],
          }),
        );
      }
      return new Response(
        JSON.stringify({
          data: [
            {
              slug: "company-raises-10m",
              title: "Company raises $10M",
              summary: "A funding round closes.",
              imageUrl: "https://images.example.com/story.jpg",
            },
          ],
        }),
      );
    });

    const response = await handleCategoryMetaRequest(
      new Request("https://startupnewsroom.in/api/category-meta?slug=funding"),
    );
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("<title>Funding News | Startup News Room</title>");
    expect(html).toContain('<meta name="description" content="Rounds and investors." />');
    expect(html).toContain(
      '<link rel="canonical" href="https://startupnewsroom.in/category/funding" />',
    );
    expect(html).toContain(
      '<meta property="og:url" content="https://startupnewsroom.in/category/funding" />',
    );
    expect(html).toContain('<div id="root"><main id="main">');
    expect(html).toContain("Company raises $10M");
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).not.toContain('"@type":"NewsArticle"');
  });

  it("returns an actual 404 for an unknown category", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/index.html")) return new Response(indexHtml);
      return new Response(JSON.stringify({ data: [] }));
    });

    const response = await handleCategoryMetaRequest(
      new Request("https://startupnewsroom.in/api/category-meta?slug=not-a-category"),
    );
    const html = await response.text();

    expect(response.status).toBe(404);
    expect(html).toContain("<title>Category not found | Startup News Room</title>");
    expect(html).toContain('name="robots" content="noindex, nofollow"');
  });

  it("reports category API outages as 503 instead of a false successful page", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(indexHtml))
      .mockResolvedValueOnce(new Response("unavailable", { status: 502 }));

    const response = await handleCategoryMetaRequest(
      new Request("https://startupnewsroom.in/api/category-meta?slug=funding"),
    );

    expect(response.status).toBe(503);
  });
});
