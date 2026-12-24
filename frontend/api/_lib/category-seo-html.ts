import { escapeHtml, injectSeoHtml } from "./seo-html.js";

export interface CategorySeoData {
  slug: string;
  name: string;
  description?: string;
}

export interface CategoryStorySeoData {
  slug: string;
  title: string;
  summary: string;
  imageUrl?: string;
  publishedAt?: string;
}

function safeImageUrl(value: string | undefined): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

export function injectCategorySeoHtml(
  template: string,
  category: CategorySeoData,
  stories: CategoryStorySeoData[],
  siteUrl: string,
): string {
  const baseUrl = siteUrl.replace(/\/+$/, "");
  const canonicalUrl = `${baseUrl}/category/${encodeURIComponent(category.slug)}`;
  const description =
    category.description?.trim() ||
    `The latest ${category.name} news, analysis, and updates from Startup News Room.`;
  const logoUrl = `${baseUrl}/startup_news_room_logo.jpg`;
  const listItems = stories.map((story, index) => {
    const storyUrl = `${baseUrl}/news/${encodeURIComponent(story.slug)}`;
    const imageUrl = safeImageUrl(story.imageUrl);
    return {
      "@type": "ListItem",
      position: index + 1,
      url: storyUrl,
      name: story.title,
      ...(imageUrl ? { image: imageUrl } : {}),
    };
  });
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": canonicalUrl,
        url: canonicalUrl,
        name: `${category.name} News | Startup News Room`,
        description,
        isPartOf: { "@id": `${baseUrl}/#website` },
        mainEntity: { "@id": `${canonicalUrl}#stories` },
      },
      {
        "@type": "ItemList",
        "@id": `${canonicalUrl}#stories`,
        itemListElement: listItems,
      },
    ],
  };
  const storyCards = stories
    .map((story) => {
      const imageUrl = safeImageUrl(story.imageUrl);
      return `<article>${imageUrl ? `<a href="/news/${encodeURIComponent(story.slug)}"><img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(story.title)}" loading="lazy" /></a>` : ""}<h2><a href="/news/${encodeURIComponent(story.slug)}">${escapeHtml(story.title)}</a></h2><p>${escapeHtml(story.summary)}</p>${story.publishedAt ? `<time datetime="${escapeHtml(story.publishedAt)}">${escapeHtml(story.publishedAt)}</time>` : ""}</article>`;
    })
    .join("");
  const bodyHtml = `<main id="main"><section><p>Category</p><h1>${escapeHtml(category.name)}</h1><p>${escapeHtml(description)}</p></section><section aria-label="${escapeHtml(category.name)} stories">${storyCards || "<p>No stories are available in this category yet.</p>"}</section></main>`;

  return injectSeoHtml(template, {
    title: `${category.name} News | Startup News Room`,
    description,
    canonicalUrl,
    imageUrl: logoUrl,
    imageAlt: "Startup News Room",
    pageType: "website",
    structuredData,
    bodyHtml,
  });
}
