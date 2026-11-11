export type Lang = "uz" | "ru";
export type PublicPage = "home" | "car" | "terms" | "contact" | "notfound";
export type PublicRoute = { lang: Lang; page: PublicPage; slug?: string };

const paths: Record<Lang, { home: string; car: string; terms: string; contact: string }> = {
  uz: { home: "/", car: "/avtomobillar/", terms: "/shartlar", contact: "/aloqa" },
  ru: { home: "/ru", car: "/ru/avtomobili/", terms: "/ru/usloviya", contact: "/ru/kontakty" },
};

export const pathFor = (lang: Lang, page: Exclude<PublicPage, "notfound">, slug = "") =>
  page === "car" ? `${paths[lang].car}${slug}` : paths[lang][page];

export const matchRoute = (rawPath: string): PublicRoute => {
  const path = rawPath.length > 1 ? rawPath.replace(/\/+$/, "") : rawPath;
  for (const lang of ["uz", "ru"] as const) {
    const table = paths[lang];
    if (path === table.home) return { lang, page: "home" };
    if (path === table.terms) return { lang, page: "terms" };
    if (path === table.contact) return { lang, page: "contact" };
    if (path.startsWith(table.car) && path.length > table.car.length) return { lang, page: "car", slug: path.slice(table.car.length) };
  }
  return { lang: path.startsWith("/ru") ? "ru" : "uz", page: "notfound" };
};

export const go = (to: string) => {
  const [path, anchor] = to.split("#");
  window.history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.setTimeout(() => {
    if (anchor) document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth" });
    else if (path) window.scrollTo(0, 0);
  }, 30);
};
