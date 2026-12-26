import { describe, expect, it } from "vitest";
import { csvToMarkdown, extractInternalLinks, extractSitemapUrls, normalizeCrawlUrl } from "./crawler";

describe("site crawler utilities", () => {
  const root = new URL("https://shop.example.com/");

  it("normalizes URLs, strips tracking params and skips assets or cart pages", () => {
    expect(normalizeCrawlUrl("https://shop.example.com/delivery/?utm_source=fb#top")).toBe(
      "https://shop.example.com/delivery",
    );
    expect(normalizeCrawlUrl("https://shop.example.com/logo.png")).toBeNull();
    expect(normalizeCrawlUrl("https://shop.example.com/checkout")).toBeNull();
  });

  it("extracts same-site URLs from sitemap XML", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <urlset>
        <url><loc>https://shop.example.com/about</loc></url>
        <url><loc>https://www.shop.example.com/returns</loc></url>
        <url><loc>https://evil.example.com/steal</loc></url>
      </urlset>`;
    const result = extractSitemapUrls(xml, root, 10);
    expect(result.urls).toEqual(["https://shop.example.com/about", "https://www.shop.example.com/returns"]);
  });

  it("extracts internal HTML links and ignores external or mailto links", () => {
    const html = `
      <a href="/delivery">Delivery</a>
      <a href="https://shop.example.com/faq">FAQ</a>
      <a href="https://other.example/page">External</a>
      <a href="mailto:hi@shop.example.com">Email</a>
    `;
    expect(extractInternalLinks(html, "https://shop.example.com/", root, 10)).toEqual([
      "https://shop.example.com/delivery",
      "https://shop.example.com/faq",
    ]);
  });

  it("converts CSV product catalog into structured Markdown sections", () => {
    const csv = `Name,Price,Sizes,Details\n"Blue Panjabi",1850 taka,"M, L, XL","Pure cotton panjabi"\n"White Shirt",1200 taka,"S, M","Formal slim fit"`;
    const md = csvToMarkdown(csv, "Product Catalog");
    expect(md).toContain("# Product Catalog");
    expect(md).toContain("## Blue Panjabi");
    expect(md).toContain("- Price: 1850 taka");
    expect(md).toContain("- Sizes: M, L, XL");
    expect(md).toContain("## White Shirt");
  });
});
