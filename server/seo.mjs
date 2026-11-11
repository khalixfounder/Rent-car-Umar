import { readFileSync } from "node:fs";
import { join } from "node:path";

const content = JSON.parse(readFileSync(join(process.cwd(), "src/seo-content.json"), "utf8"));
const SITE = content.site;

const paths = {
  uz: { home: "/", car: "/avtomobillar/", terms: "/shartlar", contact: "/aloqa" },
  ru: { home: "/ru", car: "/ru/avtomobili/", terms: "/ru/usloviya", contact: "/ru/kontakty" },
};

export const slugify = (text) => String(text ?? "").toLowerCase().replace(/[‘’'`ʻ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export function matchRoute(rawPath) {
  const path = rawPath.length > 1 ? rawPath.replace(/\/+$/, "") : rawPath;
  for (const lang of ["uz", "ru"]) {
    const table = paths[lang];
    if (path === table.home) return { lang, page: "home" };
    if (path === table.terms) return { lang, page: "terms" };
    if (path === table.contact) return { lang, page: "contact" };
    if (path.startsWith(table.car) && path.length > table.car.length) return { lang, page: "car", slug: path.slice(table.car.length) };
  }
  return null;
}

const urlFor = (lang, page, slug = "") => `${SITE}${page === "car" ? paths[lang].car + slug : paths[lang][page]}`;

const escapeHtml = (text) => String(text ?? "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
const number = (value) => String(value).replace(/\B(?=(\d{3})+$)/g, " ");
const absolute = (image) => (image ? (image.startsWith("http") ? image : `${SITE}${encodeURI(image)}`) : `${SITE}/Images/malibu-2-primer.png`);

const priceText = (lang, car, amount) => {
  const text = content[lang];
  if (amount === undefined) return text.agreed;
  return car.currency === "USD" ? `$${amount}` : `${number(amount)} ${text.som}`;
};

const depositDays = (company) => ({ min: company?.depositMinDays ?? 7, max: company?.depositMaxDays ?? 10 });

function business(company, lang) {
  return {
    "@context": "https://schema.org",
    "@type": "AutoRental",
    "@id": `${SITE}/#business`,
    name: content.brand,
    legalName: company?.name,
    url: urlFor(lang, "home"),
    image: absolute(),
    logo: `${SITE}/favicon.svg`,
    telephone: [company?.phone, company?.phone2].filter(Boolean),
    address: { "@type": "PostalAddress", streetAddress: company?.address, addressLocality: lang === "ru" ? "Ташкент" : "Toshkent", addressCountry: "UZ" },
    areaServed: lang === "ru" ? "Узбекистан" : "O‘zbekiston",
    sameAs: company?.telegram ? [`https://t.me/${company.telegram.replace("@", "")}`] : undefined,
  };
}

function headTags({ title, description, keywords, canonical, alternates, image, locale, robots, extra = "" }) {
  return [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    keywords ? `<meta name="keywords" content="${escapeHtml(keywords)}" />` : "",
    robots ? `<meta name="robots" content="${robots}" />` : "",
    canonical ? `<link rel="canonical" href="${canonical}" />` : "",
    ...(alternates ? [`<link rel="alternate" hreflang="uz" href="${alternates.uz}" />`, `<link rel="alternate" hreflang="ru" href="${alternates.ru}" />`, `<link rel="alternate" hreflang="x-default" href="${alternates.uz}" />`] : []),
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${content.brand}" />`,
    `<meta property="og:locale" content="${locale}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    canonical ? `<meta property="og:url" content="${canonical}" />` : "",
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    extra,
  ].filter(Boolean).join("\n    ");
}

const carListHtml = (lang, cars) => `<h2>${content[lang].carsHeading}</h2><ul>${cars.map((car) => `<li><a href="${paths[lang].car}${car.slug}">${escapeHtml(car.name)}</a>: ${priceText(lang, car, car.price)} ${content[lang].perDay}</li>`).join("")}</ul>`;

const faqHtml = (lang, company) => `<h2>${content[lang].faqHeading}</h2>${content[lang].faq.map((item) => `<h3>${escapeHtml(item.q)}</h3><p>${escapeHtml(fill(item.a, depositDays(company)))}</p>`).join("")}`;

const contactHtml = (lang, company) => `<h2>${content[lang].contactHeading}</h2><address>${[company?.phone, company?.phone2].filter(Boolean).map((phone) => `<a href="tel:${phone.replace(/[^\d+]/g, "")}">${escapeHtml(phone)}</a>`).join(" · ")}<br />${escapeHtml(company?.address)}</address>`;

function pageFor(route, { cars, company }) {
  const { lang, page } = route;
  const text = content[lang];
  const other = lang === "uz" ? "ru" : "uz";
  if (page === "car") {
    const car = cars.find((item) => item.slug === route.slug);
    if (!car) return null;
    const name = car.name;
    const price = priceText(lang, car, car.price);
    const title = (lang === "ru" ? car.seoTitleRu : car.seoTitle) || fill(text.car.title, { name });
    const description = (lang === "ru" ? car.seoDescriptionRu : car.seoDescription) || fill(text.car.description, { name, price });
    const about = (lang === "ru" ? car.descriptionRu : car.description) || "";
    const canonical = urlFor(lang, "car", car.slug);
    const product = {
      "@context": "https://schema.org", "@type": "Product", name, image: absolute(car.image), description, category: car.category, url: canonical,
      brand: { "@type": "Brand", name: name.split(" ")[0] },
      offers: { "@type": "Offer", price: car.price, priceCurrency: car.currency === "USD" ? "USD" : "UZS", url: canonical, seller: { "@id": `${SITE}/#business` } },
    };
    const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: text.home.h1, item: urlFor(lang, "home") }, { "@type": "ListItem", position: 2, name, item: canonical }] };
    return {
      status: 200, title, description, canonical, keywords: fill(text.car.keywords, { name }), image: absolute(car.image),
      alternates: { [lang]: canonical, [other]: urlFor(other, "car", car.slug) },
      extra: jsonLd(business(company, lang)) + jsonLd(product) + jsonLd(crumbs),
      body: `<h1>${escapeHtml(fill(lang === "ru" ? "Аренда {name} в Ташкенте" : "{name} ijarasi Toshkentda", { name }))}</h1>${about ? `<p>${escapeHtml(about)}</p>` : ""}<ul>${text.zones.map((zone, index) => `<li>${zone}: ${priceText(lang, car, [car.price, car.priceRegion, car.priceOther][index])}</li>`).join("")}</ul>${contactHtml(lang, company)}`,
    };
  }
  const canonical = urlFor(lang, page);
  const copy = text[page];
  const body = page === "home"
    ? `<h1>${copy.h1}</h1><p>${copy.intro}</p>${carListHtml(lang, cars)}${faqHtml(lang, company)}${contactHtml(lang, company)}`
    : page === "terms" ? `<h1>${copy.h1}</h1>${faqHtml(lang, company)}` : `<h1>${copy.h1}</h1>${contactHtml(lang, company)}`;
  return {
    status: 200, title: copy.title, description: copy.description, canonical, keywords: text.keywords, image: absolute(),
    alternates: { [lang]: canonical, [other]: urlFor(other, page) },
    extra: jsonLd(business(company, lang)) + (page === "home" ? `<link rel="preload" as="image" href="/Images/malibu-2-primer.png" />` : ""),
    body,
  };
}

export function renderPage(path, template, data) {
  const route = matchRoute(path);
  const lang = route?.lang ?? (path.startsWith("/ru") ? "ru" : "uz");
  const page = route ? pageFor(route, data) : null;
  const final = page ?? { status: 404, title: content[lang].notFound.title, description: content[lang].notFound.title, robots: "noindex", image: absolute(), body: `<h1>${content[lang].notFound.h1}</h1>` };
  const head = headTags({ ...final, locale: content[lang].locale });
  const html = template
    .replace(/<html lang="[^"]*">/, `<html lang="${lang}">`)
    .replace(/<title>.*?<\/title>/s, "")
    .replace(/<meta\s+name="description"[^>]*\/>/s, "")
    .replace("</head>", `    ${head}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root"><main class="seo-static">${final.body}</main></div>`);
  return { status: final.status, html };
}

export const robotsTxt = () => `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`;

export function sitemapXml(cars) {
  const entry = (page, slug, lastmod) => ["uz", "ru"].map((lang) => `  <url>\n    <loc>${urlFor(lang, page, slug)}</loc>${lastmod ? `\n    <lastmod>${lastmod.slice(0, 10)}</lastmod>` : ""}\n    <xhtml:link rel="alternate" hreflang="uz" href="${urlFor("uz", page, slug)}" />\n    <xhtml:link rel="alternate" hreflang="ru" href="${urlFor("ru", page, slug)}" />\n  </url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[entry("home"), entry("terms"), entry("contact"), ...cars.map((car) => entry("car", car.slug, car.updatedAt))].join("\n")}\n</urlset>\n`;
}
