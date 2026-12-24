import { escapeHtml, injectSeoHtml } from "./seo-html.js";

export interface StorySeoData {
  slug: string;
  title: string;
  summary: string;
  imageUrl: string;
  author?: string;
  content?: string;
  categories?: string[];
  publishedAt?: string;
  readTime?: number;
  editorialSections?: {
    heading?: string;
    text: string;
    imageUrl?: string;
    imageAlt?: string;
    imageCaption?: string;
  }[];
  keyFacts?: { label: string; value: string }[];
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

function renderArticleBody(story: StorySeoData): string {
  const author = story.author?.trim() || "SNR Desk";
  const content = story.content ?? "";
  const sections = (story.editorialSections ?? [])
    .map((section) => {
      const imageUrl = safeImageUrl(section.imageUrl);
      const image = imageUrl
        ? `<figure><img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(section.imageAlt || section.heading || story.title)}" loading="lazy" /><figcaption>${escapeHtml(section.imageCaption ?? "")}</figcaption></figure>`
        : "";
      const heading = section.heading ? `<h2>${escapeHtml(section.heading)}</h2>` : "";
      return `<section>${image}${heading}<div class="news-article-body">${section.text}</div></section>`;
    })
    .join("");
  const facts = (story.keyFacts ?? [])
    .map((fact) => `<li><strong>${escapeHtml(fact.label)}:</strong> ${escapeHtml(fact.value)}</li>`)
    .join("");
  const mainImage = safeImageUrl(story.imageUrl);

  return `<main id="main"><article class="news-article-container"><header><nav aria-label="Breadcrumb"><a href="/">Home</a></nav><h1>${escapeHtml(story.title)}</h1><p>${escapeHtml(story.summary)}</p><p><span>${escapeHtml(author)}</span>${story.publishedAt ? ` <time datetime="${escapeHtml(story.publishedAt)}">${escapeHtml(story.publishedAt)}</time>` : ""}${story.readTime ? ` <span>${story.readTime} min read</span>` : ""}</p></header>${mainImage ? `<figure><img src="${escapeHtml(mainImage)}" alt="${escapeHtml(story.title)}" fetchpriority="high" /><figcaption>${escapeHtml(story.title)}</figcaption></figure>` : ""}<div class="news-article-body">${content}</div>${sections}${facts ? `<section><h2>At a glance</h2><ul>${facts}</ul></section>` : ""}</article></main>`;
}

export function injectStorySeoHtml(html: string, story: StorySeoData, siteUrl: string): string {
  const pageUrl = `${siteUrl.replace(/\/+$/, "")}/news/${encodeURIComponent(story.slug)}`;
  const imageUrl = safeImageUrl(story.imageUrl);
  const author = story.author?.trim() || "SNR Desk";
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    mainEntityOfPage: { "@type": "WebPage", "@id": pageUrl },
    headline: story.title,
    description: story.summary,
    image: imageUrl ? [imageUrl] : [],
    ...(story.publishedAt
      ? { datePublished: story.publishedAt, dateModified: story.publishedAt }
      : {}),
    author: { "@type": "Organization", name: author },
    publisher: {
      "@type": "Organization",
      name: "Startup News Room",
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl.replace(/\/+$/, "")}/startup_news_room_logo.jpg`,
      },
    },
    ...(story.categories?.length ? { articleSection: story.categories } : {}),
  };

  return injectSeoHtml(html, {
    title: `${story.title} | Startup News Room`,
    description: story.summary,
    canonicalUrl: pageUrl,
    imageUrl,
    imageAlt: story.title,
    pageType: "article",
    structuredData,
    bodyHtml: renderArticleBody(story),
  });
}
