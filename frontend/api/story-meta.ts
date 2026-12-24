import type { IncomingMessage, ServerResponse } from "node:http";
import { escapeHtml, injectSeoHtml } from "./_lib/seo-html.js";
import { injectStorySeoHtml, type StorySeoData } from "./_lib/story-seo-html.js";

const STORY_API_URL = "https://startup-news-room-api.onrender.com/api/v1";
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

function storyNotFoundHtml(template: string, slug: string): string {
  const canonicalUrl = `${SITE_URL}/news/${encodeURIComponent(slug)}`;
  return injectSeoHtml(template, {
    title: "Story not found | Startup News Room",
    description: "The story you requested could not be found.",
    canonicalUrl,
    imageUrl: `${SITE_URL}/startup_news_room_logo.jpg`,
    imageAlt: "Startup News Room",
    pageType: "website",
    robots: "noindex, nofollow",
    structuredData: {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: "Story not found | Startup News Room",
      url: canonicalUrl,
    },
    bodyHtml: `<main id="main"><h1>Story not found</h1><p>The story “${escapeHtml(slug)}” could not be found.</p><a href="/">Back to Startup News Room</a></main>`,
  });
}

export async function handleStoryMetaRequest(request: Pick<Request, "url">): Promise<Response> {
  const requestUrl = new URL(request.url || "/", SITE_URL);
  const slug = requestUrl.searchParams.get("slug");
  const containsControlCharacter = slug
    ? [...slug].some((character) => character.charCodeAt(0) <= 0x1f)
    : false;
  if (
    !slug ||
    slug.length > 200 ||
    slug.includes("/") ||
    slug.includes("\\") ||
    containsControlCharacter
  ) {
    return new Response("A valid story slug is required.", {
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

    const storyResponse = await fetch(`${STORY_API_URL}/stories/${encodeURIComponent(slug)}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(7000),
    });
    if (storyResponse.status === 404) {
      return htmlResponse(storyNotFoundHtml(indexHtml, slug), 404, "no-store");
    }
    if (!storyResponse.ok) {
      console.error("Story metadata request failed", { slug, status: storyResponse.status });
      return htmlResponse(indexHtml, 503, "no-store");
    }

    const payload = (await storyResponse.json()) as { data?: StorySeoData };
    const story = payload.data;
    if (
      !story ||
      typeof story.slug !== "string" ||
      typeof story.title !== "string" ||
      typeof story.summary !== "string" ||
      typeof story.imageUrl !== "string"
    ) {
      throw new Error("Story API returned incomplete metadata");
    }

    return htmlResponse(injectStorySeoHtml(indexHtml, story, SITE_URL));
  } catch (error) {
    console.error("Story page rendering failed", { slug, error });
    if (indexHtml) return htmlResponse(indexHtml, 503, "no-store");
    return new Response("Unable to load this story right now.", {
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
    const result = await handleStoryMetaRequest({ url: requestUrl.toString() });
    response.statusCode = result.status;
    result.headers.forEach((value, name) => response.setHeader(name, value));
    response.end(await result.text());
  } catch (error) {
    console.error("Story handler failed", { error });
    if (!response.headersSent) {
      response.statusCode = 500;
      response.setHeader("Content-Type", "text/plain; charset=utf-8");
      response.setHeader("Cache-Control", "no-store");
    }
    response.end("Unable to load this story right now.");
  }
}
