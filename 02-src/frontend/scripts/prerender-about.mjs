import assert from "node:assert/strict";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server.js";
import { createServer } from "vite";

// Render the existing page; never maintain a second copy of the About content.
// Middleware mode opens no HTTP listener. No browser or production service is needed.
const vite = await createServer({
  appType: "custom",
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null },
});
try {
  const { default: About } = await vite.ssrLoadModule("/src/src/pages/About.tsx");
  const { ABOUT_METADATA } = await vite.ssrLoadModule("/src/src/lib/aboutMetadata.ts");
  const body = renderToStaticMarkup(
    createElement(StaticRouter, { location: "/about" }, createElement(About))
  );
  const template = await readFile("dist/index.html", "utf8");
  const shell = template.replace("</head>", '<meta name="robots" content="noindex,nofollow"></head>');
  await writeFile("dist/app-shell.html", shell);
  // Production serves only files that exist, so a sample needs its own to open
  // from a shared link or a refresh.
  const { samples, diySample } = await vite.ssrLoadModule("/src/src/data/samples/index.ts");
  for (const { slug } of [...samples, diySample]) {
    await mkdir(`dist/sample/${slug}`, { recursive: true });
    await writeFile(`dist/sample/${slug}/index.html`, shell);
  }
  const manifest = JSON.parse(await readFile("dist/.vite/manifest.json", "utf8"));
  // The two fonts every page draws its first words with.
  const fonts = (await readdir("dist/assets")).filter(file => /^(inter|syne)-latin-wght-normal/.test(file));
  assert.equal(fonts.length, 2);
  const fontLinks = fonts.map(file => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/${file}">`);
  // Styles the page needs before it can be drawn, and the code that takes over from it.
  function pageHead(page) {
    const files = new Set();
    const scripts = new Set();
    const visited = new Set();
    function visit(key) {
      if (visited.has(key)) return;
      visited.add(key);
      const chunk = manifest[key];
      scripts.add(chunk.file);
      for (const file of chunk.css ?? []) files.add(file);
      for (const dependency of chunk.imports ?? []) visit(dependency);
    }
    // Index is shared with EquipmentLanding, so Rollup gives it a hashed chunk key.
    const entry = page === "Index" && !manifest["src/src/pages/Index.tsx"] ? "EquipmentLanding" : page;
    visit(`src/src/pages/${entry}.tsx`);
    const unlinked = file => !template.includes(`"/${file}"`);
    return [
      ...fontLinks,
      ...[...files].filter(unlinked).map(file => `<link rel="stylesheet" href="/${file}">`),
      ...[...scripts].filter(unlinked).map(file => `<link rel="modulepreload" fetchpriority="low" crossorigin href="/${file}">`),
    ].join("\n");
  }
  let html = template;
  const replaceOne = (pattern, replacement) => {
    assert.equal(
      [...html.matchAll(new RegExp(pattern.source, "g"))].length,
      1,
      `Expected exactly one template target: ${pattern}`
    );
    html = html.replace(pattern, () => replacement);
  };
  const escape = (text) =>
    text.replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c]
    );
  // Remembers a button tapped before the app is ready; main.tsx presses it afterwards.
  const rememberTap = `<script>addEventListener("click",function(e){var b=!document.documentElement.dataset.app&&e.target.closest("#root button");if(b)earlyTap=[].indexOf.call(document.querySelectorAll("#root button"),b)},true)</script>`;
  async function publish(slug, body, metadata, page) {
    html = template.replace("</head>", () => pageHead(page) + "\n</head>");
    const title = escape(metadata.title);
    const description = escape(metadata.description);
    // The page is already readable, so its picture and fonts come before the app.
    replaceOne(/<script type="module" crossorigin/, '<script type="module" fetchpriority="low" crossorigin');
    replaceOne(/<div id="root"><\/div>/, `<div id="root">${body}</div>\n    ${rememberTap}`);
    replaceOne(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
    replaceOne(
      /<meta\s+name="description"[^>]*>/,
      `<meta name="description" content="${description}">`
    );
    replaceOne(
      /<link\s+rel="canonical"[^>]*>/,
      `<link rel="canonical" href="https://diagnosticpro.io/${slug}">`
    );
    for (const [attribute, name, content] of [
      ["property", "og:title", title],
      ["property", "og:description", description],
      ["property", "og:url", `https://diagnosticpro.io/${slug}`],
      ["name", "twitter:title", title],
      ["name", "twitter:description", description],
    ]) {
      replaceOne(
        new RegExp(`<meta\\s+${attribute}="${name}"[^>]*>`),
        `<meta ${attribute}="${name}" content="${content}">`
      );
    }
    await mkdir(`dist/${slug}`, { recursive: true });
    await writeFile(`dist/${slug}/index.html`, html);
  }
  assert.equal((body.match(/<h1[ >]/g) || []).length, 1);
  assert.equal((body.match(/<h2[ >]/g) || []).length, 7);
  assert.ok(body.includes("<table") && body.includes('"@type":"FAQPage"'));
  await publish("about", body, ABOUT_METADATA, "About");
  const { default: Shops } = await vite.ssrLoadModule("/src/src/pages/Shops.tsx");
  const { SHOP_METADATA } = await vite.ssrLoadModule("/src/src/lib/shopMetadata.ts");
  const worksheet = renderToStaticMarkup(
    createElement(StaticRouter, { location: "/shops" }, createElement(Shops))
  );
  assert.ok(worksheet.includes("shop-intake.png"));
  await publish("shops", worksheet, SHOP_METADATA, "Shops");
  const { EQUIPMENT_LABELS, metadataForPath } = await vite.ssrLoadModule("/src/src/lib/routeMetadata.ts");
  const pages = { "": "Index", terms: "Terms", privacy: "Privacy", "acceptable-use": "AcceptableUse" };
  const slugs = ["about", "shops", ...Object.keys(pages)];
  for (const slug of Object.keys(EQUIPMENT_LABELS)) {
    pages[`equipment/${slug}`] = "Index";
    slugs.push(`equipment/${slug}`);
  }
  for (const [slug, page] of Object.entries(pages)) {
    const { default: Page } = await vite.ssrLoadModule(`/src/src/pages/${page}.tsx`);
    const props = slug.startsWith("equipment/") ? { initialEquipmentType: slug.slice(10) } : {};
    const markup = renderToStaticMarkup(
      createElement(StaticRouter, { location: "/" + slug }, createElement(Page, props))
    );
    assert.match(markup, /<h1[ >]/, slug || "homepage");
    await publish(slug, markup, metadataForPath("/" + slug), page);
  }
  const { default: RepairQuestions } = await vite.ssrLoadModule("/src/src/pages/RepairQuestions.tsx");
  const { questions, questionsPath, questionMetadata } = await vite.ssrLoadModule("/src/src/lib/repairQuestions.ts");
  const paths = [questionsPath, ...questions.map(q => questionsPath + q.slug + "/")];
  assert.equal(new Set(paths).size, paths.length, "Duplicate question URL");
  for (const q of questions) {
    const words = q.answer.trim().split(/\s+/).length;
    assert.ok(words >= 40 && words <= 80, q.slug);
    assert.ok(q.related.length >= 3 && q.related.length <= 5 && new Set(q.related).size === q.related.length, q.slug);
    assert.ok(q.related.every(slug => slug !== q.slug && paths.includes(questionsPath + slug + "/")), q.slug);
  }
  for (const path of paths) {
    const markup = renderToStaticMarkup(createElement(StaticRouter, { location: path }, createElement(RepairQuestions)));
    await publish(path.slice(1), markup, questionMetadata(path), "RepairQuestions");
    slugs.push(path.slice(1));
  }
  const urls = slugs.map(slug => `  <url><loc>https://diagnosticpro.io/${slug}</loc></url>`);
  await writeFile("dist/sitemap.xml", [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls, "</urlset>", ""
  ].join("\n"));
  console.log(`Prerendered ${slugs.length} public routes and their sitemap.`);
} finally {
  await vite.close();
}
