import { expect, test } from "@playwright/test";

test("publishes llms.txt as plain text in the llmstxt.org shape", async ({ request }) => {
  const response = await request.get("/llms.txt");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^text\/plain/);
  const body = await response.text();
  expect(body.startsWith("# DiagnosticPro\n")).toBe(true);
  expect(body).toMatch(/^> .+/m);
  expect(body).not.toMatch(/[\u2013\u2014]/);
  expect(body).toContain("$4.99");
});
