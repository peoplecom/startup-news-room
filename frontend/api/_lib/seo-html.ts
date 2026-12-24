export interface SeoHtmlPage {
  title: string;
  description: string;
  canonicalUrl: string;
  imageUrl: string;
  imageAlt: string;
  pageType: "article" | "website";
  robots?: string;
  structuredData: unknown;
  bodyHtml: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function replaceOrInsert(html: string, pattern: RegExp, tag: string): string {
  return pattern.test(html)
    ? html.replace(pattern, tag)
    : html.replace(/<\/head>/i, `${tag}\n</head>`);
}

export function injectSeoHtml(template: string, page: SeoHtmlPage): string {
  const safeTitle = escapeHtml(page.title);
  const safeDescription = escapeHtml(page.description);
  const safeCanonical = escapeHtml(page.canonicalUrl);
  const safeImage = escapeHtml(page.imageUrl);
  const safeImageAlt = escapeHtml(page.imageAlt);
  let html = template;

  const titlePattern = /<title\b[^>]*>[\s\S]*?<\/title>/i;
  html = titlePattern.test(html)
    ? html.replace(titlePattern, `<title>${safeTitle}</title>`)
    : html.replace(/<\/head>/i, `<title>${safeTitle}</title>\n</head>`);

  html = replaceOrInsert(
    html,
    /<meta\b(?=[^>]*\bname=["']description["'])[^>]*>/i,
    `<meta name="description" content="${safeDescription}" />`,
  );
  html = replaceOrInsert(
    html,
    /<meta\b(?=[^>]*\bname=["']robots["'])[^>]*>/i,
    `<meta name="robots" content="${escapeHtml(page.robots ?? "index, follow")}" />`,
  );
  html = replaceOrInsert(
    html,
    /<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/i,
    `<link rel="canonical" href="${safeCanonical}" />`,
  );

  const socialTags: [RegExp, string][] = [
    [
      /<meta\b(?=[^>]*\bproperty=["']og:type["'])[^>]*>/i,
      `<meta property="og:type" content="${page.pageType}" />`,
    ],
    [
      /<meta\b(?=[^>]*\bproperty=["']og:site_name["'])[^>]*>/i,
      '<meta property="og:site_name" content="Startup News Room" />',
    ],
    [
      /<meta\b(?=[^>]*\bproperty=["']og:title["'])[^>]*>/i,
      `<meta property="og:title" content="${safeTitle}" />`,
    ],
    [
      /<meta\b(?=[^>]*\bproperty=["']og:description["'])[^>]*>/i,
      `<meta property="og:description" content="${safeDescription}" />`,
    ],
    [
      /<meta\b(?=[^>]*\bproperty=["']og:url["'])[^>]*>/i,
      `<meta property="og:url" content="${safeCanonical}" />`,
    ],
    [
      /<meta\b(?=[^>]*\bproperty=["']og:image["'])[^>]*>/i,
      `<meta property="og:image" content="${safeImage}" />`,
    ],
    [
      /<meta\b(?=[^>]*\bproperty=["']og:image:alt["'])[^>]*>/i,
      `<meta property="og:image:alt" content="${safeImageAlt}" />`,
    ],
    [
      /<meta\b(?=[^>]*\bname=["']twitter:card["'])[^>]*>/i,
      '<meta name="twitter:card" content="summary_large_image" />',
    ],
    [
      /<meta\b(?=[^>]*\bname=["']twitter:title["'])[^>]*>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`,
    ],
    [
      /<meta\b(?=[^>]*\bname=["']twitter:description["'])[^>]*>/i,
      `<meta name="twitter:description" content="${safeDescription}" />`,
    ],
    [
      /<meta\b(?=[^>]*\bname=["']twitter:image["'])[^>]*>/i,
      `<meta name="twitter:image" content="${safeImage}" />`,
    ],
  ];

  for (const [pattern, tag] of socialTags) {
    html = replaceOrInsert(html, pattern, tag);
  }

  const jsonLd = JSON.stringify(page.structuredData).replace(/</g, "\\u003c");
  html = html.replace(
    /<script\b(?=[^>]*\btype=["']application\/ld\+json["'])[^>]*>[\s\S]*?<\/script>/gi,
    "",
  );
  html = html.replace(
    /<\/head>/i,
    `<script type="application/ld+json">${jsonLd}</script>\n</head>`,
  );

  const rootPattern = /<div\b(?=[^>]*\bid=["']root["'])[^>]*>[\s\S]*?<\/div>/i;
  if (rootPattern.test(html)) {
    html = html.replace(rootPattern, (root) =>
      root.replace(/>[\s\S]*<\/div>$/i, `>${page.bodyHtml}</div>`),
    );
  } else {
    html = html.replace(
      /<body\b[^>]*>/i,
      (bodyTag) => `${bodyTag}<div id="root">${page.bodyHtml}</div>`,
    );
  }

  return html;
}
