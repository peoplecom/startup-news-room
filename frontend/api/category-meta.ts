import type { IncomingMessage, ServerResponse } from "node:http";
import {
  injectCategorySeoHtml,
  type CategorySeoData,
  type CategoryStorySeoData,
} from "./_lib/category-seo-html.js";
import { fallbackCategories } from "./_lib/categories.js";
import { escapeHtml, injectSeoHtml } from "./_lib/seo-html.js";

const API_URL = "https://startup-news-room-api.onrender.com/api/v1";
const SITE_URL = "https://startupnewsroom.in";

function htmlResponse(
  body: string,
  status = 200,
  cacheControl = "public, s-maxage=60, stale-while-revalidate=300",
): Response {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function categoryNotFoundHtml(template: string, slug: string): string {
  const canonicalUrl = `${SITE_URL}/category/${encodeURIComponent(slug)}`;
  return injectSeoHtml(template, {
    title: "Category not found | Startup News Room",
    description: "The category you requested could not be found.",
    canonicalUrl,
    imageUrl: `${SITE_URL}/startup_news_room_logo.jpg`,
    imageAlt: "Startup News Room",
    pageType: "website",
    robots: "noindex, nofollow",
    structuredData: {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: "Category not found | Startup News Room",
      url: canonicalUrl,
    },
    bodyHtml: `<main id="main"><h1>Category not found</h1><p>The category “${escapeHtml(slug)}” could not be found.</p><a href="/">Back to Startup News Room</a></main>`,
  });
}

export async function handleCategoryMetaRequest(
  request: Pick<Request, "url">,
): Promise<Response> {
  const requestUrl = new URL(request.url || "/", SITE_URL);
  const slug = requestUrl.searchParams.get("slug");
  const containsControlCharacter = slug
    ? [...slug].some((character) => character.charCodeAt(0) <= 0x1f)
    : false;
  if (
    !slug ||
    slug.length > 100 ||
    slug.includes("/") ||
    slug.includes("\\") ||
    containsControlCharacter
  ) {
    return new Response("A valid category slug is required.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  let indexHtml: string | undefined;
  try {
    const indexResponse = await fetch(`${SITE_URL}/index.html`, {
      signal: AbortSignal.timeout(7000),
    });
    if (!indexResponse.ok) {
      throw new Error(`Could not load built app HTML (${indexResponse.status})`);
    }
    indexHtml = await indexResponse.text();

    const categoriesResponse = await fetch(`${API_URL}/categories`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });
    if (!categoriesResponse.ok) {
      console.error("Category metadata request failed", {
        slug,
        status: categoriesResponse.status,
      });
      return htmlResponse(indexHtml, 503, "no-store");
    }

    const categoriesPayload = (await categoriesResponse.json()) as {
      data?: CategorySeoData[];
    };
    const category =
      (Array.isArray(categoriesPayload.data)
        ? categoriesPayload.data.find((item) => item.slug === slug)
        : undefined) ?? fallbackCategories.find((item) => item.slug === slug);
    if (!category || typeof category.name !== "string") {
      return htmlResponse(categoryNotFoundHtml(indexHtml, slug), 404, "no-store");
    }

    let stories: CategoryStorySeoData[] = [];
    try {
      const storiesResponse = await fetch(
        `${API_URL}/stories?category=${encodeURIComponent(slug)}&page=1&limit=9`,
        {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(7000),
        },
      );
      if (storiesResponse.ok) {
        const storiesPayload = (await storiesResponse.json()) as {
          data?: CategoryStorySeoData[];
        };
        stories = Array.isArray(storiesPayload.data) ? storiesPayload.data : [];
      } else {
        console.error("Category story listing request failed", {
          slug,
          status: storiesResponse.status,
        });
        return htmlResponse(indexHtml, 503, "no-store");
      }
    } catch (error) {
      console.error("Category story listing request failed", { slug, error });
      return htmlResponse(indexHtml, 503, "no-store");
    }

    return htmlResponse(injectCategorySeoHtml(indexHtml, category, stories, SITE_URL));
  } catch (error) {
    console.error("Category page rendering failed", { slug, error });
    if (indexHtml) return htmlResponse(indexHtml, 503, "no-store");
    return new Response("Unable to load this category right now.", {
      status: 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
}

export default async function handler(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  try {
    if (request.method !== "GET") {
      response.statusCode = 405;
      response.setHeader("Allow", "GET");
      response.end("Method not allowed");
      return;
    }

    const host = request.headers.host ?? "startupnewsroom.in";
    const requestUrl = new URL(request.url ?? "/", `https://${host}`);
    const result = await handleCategoryMetaRequest({ url: requestUrl.toString() });
    response.statusCode = result.status;
    result.headers.forEach((value, name) => response.setHeader(name, value));
    response.end(await result.text());
  } catch (error) {
    console.error("Category handler failed", { error });
    if (!response.headersSent) {
      response.statusCode = 500;
      response.setHeader("Content-Type", "text/plain; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
    }
    response.end("Unable to load this category right now.");
  }
}
