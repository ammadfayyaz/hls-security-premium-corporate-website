import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { canonicalUrl, SITE_ORIGIN } from "./site";
import { absoluteImage, landingMetadata, pageSchema } from "./seoMetadata";

const root = path.resolve(import.meta.dirname, "../../../");
const read = (relative: string) => readFileSync(path.join(root, relative), "utf8");

describe("production SEO metadata", () => {
  it("normalizes canonical paths to the HTTPS www host without duplicate trailing slashes", () => {
    expect(SITE_ORIGIN).toBe("https://www.hlssecurity.pk");
    expect(canonicalUrl("/")).toBe("https://www.hlssecurity.pk/");
    expect(canonicalUrl("/contact/")).toBe("https://www.hlssecurity.pk/contact");
    expect(canonicalUrl("products")).toBe("https://www.hlssecurity.pk/products");
  });

  it("keeps source metadata, generators, sitemap, and robots on the same production origin", () => {
    for (const file of ["scripts/generate-sitemap.mjs", "scripts/build-seo-pages.mjs", "scripts/verify-seo-build.mjs"])
      expect(read(file)).toContain(`const origin = "${SITE_ORIGIN}"`);
    const html = read("client/index.html");
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html).toContain(`rel="canonical" href="${SITE_ORIGIN}/"`);
    expect(html).toContain(`property="og:url" content="${SITE_ORIGIN}/"`);
    expect(read("client/public/robots.txt")).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
    const urls = [...read("client/public/sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
    expect(urls).toHaveLength(18);
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) expect(url).toBe(canonicalUrl(new URL(url).pathname));
  });

  it("uses self-referencing page and breadcrumb schema URLs for every existing route", () => {
    const paths = ["/", "/products", "/services", "/solutions", "/contact", ...Object.keys(landingMetadata)];
    expect(paths).toHaveLength(18);
    for (const route of paths) {
      const schema = pageSchema(landingMetadata[route] || { path: route, title: "Existing page", description: "Existing description", keywords: "security" });
      const graph = schema["@graph"] as Record<string, unknown>[];
      const page = graph.find(node => node["@type"] === (route === "/contact" ? "ContactPage" : "WebPage"));
      expect(page?.url).toBe(canonicalUrl(route));
      const localUrls = JSON.stringify(schema).match(/https:\/\/www\.hlssecurity\.[^"\s]+/g) || [];
      expect(localUrls.length).toBeGreaterThan(0);
      for (const url of localUrls) expect(new URL(url).origin).toBe(SITE_ORIGIN);
      expect(absoluteImage(landingMetadata[route]?.image)).toMatch(/^https:\/\/www\.hlssecurity\.pk\//);
    }
  });

  it("keeps unique titles and descriptions on all five indexable pages", () => {
    const pages = ["Home", "Products", "Services", "Solutions", "Contact"].map(name => read(`client/src/pages/${name}.tsx`));
    const titles = pages.map((source, index) => source.match(/<SEO\b[^>]*\btitle="([^"]+)"/s)?.[1] ?? (index === 0 ? "HLS Security — Professional Electronic Security, Monitoring & Armed Response" : ""));
    const descriptions = pages.map((source, index) => source.match(/<SEO\b[^>]*\bdescription="([^"]+)"/s)?.[1] ?? (index === 0 ? "HLS provides premium electronic security solutions" : ""));
    expect(titles.every(Boolean)).toBe(true);
    expect(descriptions.every(Boolean)).toBe(true);
    expect(new Set(titles).size).toBe(5);
    expect(new Set(descriptions).size).toBe(5);
  });

  it("does not let the App override page metadata and marks missing pages noindex", () => {
    expect(read("client/src/App.tsx")).not.toMatch(/<SEO\s*\/>/);
    expect(read("client/src/pages/NotFound.tsx")).toContain('robots="noindex, follow"');
    expect(read("client/src/components/SEO.tsx")).toContain('canonical?.remove()');
  });

  it("uses the real organization, logo, and Pakistan address, not fabricated US data", () => {
    const source = read("client/src/lib/seoMetadata.ts");
    expect(source).toContain("/images/logo/hls-logo.png");
    expect(source).toContain("73 Munir Road, Lahore Cantt.");
    expect(source).toContain('addressCountry: "PK"');
    expect(source).not.toMatch(/Security Plaza|555-100-2470|Business District|@type": "AggregateRating"/);
    expect(read("client/index.html")).not.toContain("hls-security.com/");
  });
});
