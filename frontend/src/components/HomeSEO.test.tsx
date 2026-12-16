import { renderToString } from "react-dom/server";
import { HelmetProvider } from "react-helmet-async";
import { describe, expect, it } from "vitest";
import { HomeSEO } from "./HomeSEO";

describe("HomeSEO", () => {
  it("sets homepage metadata and lists the 10 latest articles", () => {
    const articles = Array.from({ length: 12 }, (_, index) => ({
      slug: `story-${index + 1}`,
      title: `Story ${index + 1}`,
      publishedAt: new Date(Date.UTC(2026, 10, index + 1)).toISOString(),
    }));
    const html = renderToString(
      <HelmetProvider>
        <HomeSEO latestArticles={articles} />
      </HelmetProvider>,
    );

    expect(html).toContain("<title>Startup News Room | Indian Startup &amp; Tech News</title>");
    expect(html).toContain(
      'name="description" content="Read breaking Indian startup news, venture capital funding deals, founder stories, and tech trends daily on Startup Newsroom."',
    );
    expect(html).toContain('rel="canonical" href="https://startupnewsroom.in/"');
    const jsonLd = html.match(
      /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/,
    )?.[1];
    if (!jsonLd) throw new Error("Homepage JSON-LD script was not rendered");

    const schema = JSON.parse(jsonLd) as {
      "@graph": { "@type": string; itemListElement?: { position: number; url: string }[] }[];
    };
    const itemList = schema["@graph"].find((item) => item["@type"] === "ItemList");

    expect(itemList?.itemListElement).toHaveLength(10);
    expect(itemList?.itemListElement?.[0]).toMatchObject({
      position: 1,
      url: "https://startupnewsroom.in/news/story-12",
    });
    expect(itemList?.itemListElement?.[9]?.position).toBe(10);
  });
});
