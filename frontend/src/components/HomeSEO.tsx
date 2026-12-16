import { Helmet } from "react-helmet-async";
import type { Story } from "@/types/story";
import { SITE_URL } from "@/lib/site";

const pageTitle = "Startup News Room | Indian Startup & Tech News";
const pageDescription =
  "Read breaking Indian startup news, venture capital funding deals, founder stories, and tech trends daily on Startup Newsroom.";
const logoUrl = `${SITE_URL}/startup_news_room_logo.jpg`;

type HomeSEOProps = {
  latestArticles?: Pick<Story, "slug" | "title" | "publishedAt">[];
};

export function HomeSEO({ latestArticles = [] }: HomeSEOProps) {
  const articles = [...latestArticles]
    .sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0))
    .slice(0, 10);

  const structuredData = {
    "@context": "https://schema.org",
    "@graph":
      articles.length > 0
        ? [
            {
              "@type": "ItemList",
              "@id": `${SITE_URL}/#latest-stories`,
              name: "Latest Startup News",
              isPartOf: { "@id": `${SITE_URL}/#webpage` },
              itemListElement: articles.map((article, index) => ({
                "@type": "ListItem",
                position: index + 1,
                url: `${SITE_URL}/news/${encodeURIComponent(article.slug)}`,
                name: article.title,
              })),
            },
          ]
        : [],
  };
  const safeStructuredData = JSON.stringify(structuredData).replace(/</g, "\\u003c");

  return (
    <Helmet>
      <title>{pageTitle}</title>
      <meta name="description" content={pageDescription} />
      <meta
        name="keywords"
        content="startup news, Indian startup news, startup funding news, Bengaluru startups, tech news India"
      />
      <meta name="robots" content="index, follow, max-image-preview:large" />
      <link rel="canonical" href={`${SITE_URL}/`} />

      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="Startup News Room" />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDescription} />
      <meta property="og:url" content={`${SITE_URL}/`} />
      <meta property="og:image" content={logoUrl} />
      <meta property="og:image:alt" content="Startup News Room" />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={pageDescription} />
      <meta name="twitter:image" content={logoUrl} />

      <script type="application/ld+json">{safeStructuredData}</script>
    </Helmet>
  );
}
