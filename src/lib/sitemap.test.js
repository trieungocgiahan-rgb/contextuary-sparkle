import { describe, expect, test } from "bun:test";
import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { sitemapStaticPaths, sitemapXML } from "./sitemap";

describe("public sitemap", () => {
  test("includes public pages but never private descendants or auth flows", () => {
    const root = createRootRoute({ staticData: { sitemap: false } });
    const home = createRoute({ getParentRoute: () => root, path: "/", staticData: { sitemap: true } });
    const auth = createRoute({ getParentRoute: () => root, path: "auth", staticData: { sitemap: false } });
    const privateLayout = createRoute({ getParentRoute: () => root, id: "private", staticData: { sitemap: "exclude-subtree" } });
    const words = createRoute({ getParentRoute: () => privateLayout, path: "words", staticData: { sitemap: true } });
    const router = createRouter({ routeTree: root.addChildren([home, auth, privateLayout.addChildren([words])]) });
    expect(sitemapStaticPaths(router)).toEqual(["/"]);
  });

  test("uses the public origin and omits fabricated modification dates", () => {
    const xml = sitemapXML("https://contextuary.app", [{ path: "/" }, { path: "/" }]);
    expect(xml.match(/<loc>/g)?.length).toBe(1);
    expect(xml).toContain("<loc>https://contextuary.app/</loc>");
    expect(xml).not.toContain("<lastmod>");
  });
});