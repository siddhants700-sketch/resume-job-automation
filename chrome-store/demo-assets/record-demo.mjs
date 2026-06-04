import { writeFile } from "node:fs/promises";
import { chromium } from "../../runner/node_modules/playwright/index.mjs";

const url = "http://localhost:4321/chrome-store/demo-assets/careerpilot-review-demo.html";
const outPath = new URL("./careerpilot-chrome-companion-demo.webm", import.meta.url);

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof window.recordCareerPilotDemo === "function", { timeout: 10000 });
  const result = await page.evaluate(() => window.recordCareerPilotDemo());
  if (!result?.base64) throw new Error("Demo page did not return a recording.");
  await writeFile(outPath, Buffer.from(result.base64, "base64"));
  console.log(JSON.stringify({ outPath: outPath.pathname, mimeType: result.mimeType, durationMs: result.durationMs, size: result.size }));
} finally {
  await browser.close();
}
