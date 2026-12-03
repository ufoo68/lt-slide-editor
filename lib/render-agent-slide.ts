import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { parseDeckMarkdown, renderSlides } from "@/lib/markdown";
import { collectSlideRenderReport } from "@/lib/slide-render-report";

let rendering = false;

export async function renderAgentSlide(markdown: string, slideNumber: number, png: boolean) {
  const slides = renderSlides(markdown);
  const slide = slides[slideNumber - 1];
  if (!slide) throw new Response("Slide not found", { status: 404 });
  if (rendering) throw new Response("Renderer busy; retry shortly", { status: 429, headers: { "Retry-After": "3" } });
  rendering = true;
  let browser;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  try {
    const { chromium } = await import("playwright-core");
    const executablePath = process.env.CHROMIUM_EXECUTABLE_PATH || [
      "/usr/bin/chromium",
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    ].find(existsSync);
    if (!executablePath) throw new Error("Chromium is not installed; set CHROMIUM_EXECUTABLE_PATH");
    browser = await chromium.launch({ executablePath, headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage"], timeout: 15_000 });
    const activeBrowser = browser;
    deadline = setTimeout(() => { void activeBrowser.close(); }, 45_000);
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1, serviceWorkers: "block" });
    const page = await context.newPage();
    if (process.env.NODE_ENV === "development") {
      page.on("pageerror", (error) => console.warn("Renderer page error", error.message));
      page.on("console", (message) => {
        if (message.text().includes("Mermaid rendering skipped")) console.warn(message.text());
      });
    }
    page.setDefaultTimeout(30_000);
    // Use our own loopback listener, never a request-controlled Host header.
    const origin = `http://localhost:${process.env.PORT || "3000"}`;
    const blockedUrls = new Set<string>();
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      const internal = url.origin === origin && (
        url.pathname === "/agent-render" || url.pathname === "/lt-slide-editor-icon.svg" || url.pathname.startsWith("/_next/") ||
        /^\/api\/media\/[^/]+\/file$/.test(url.pathname)
      );
      // Render uploaded media, without letting authored URLs reach metadata,
      // private network services, or unrelated authenticated app endpoints.
      if (internal || url.protocol === "data:") await route.continue();
      else {
        if (["image", "media"].includes(route.request().resourceType())) blockedUrls.add(url.origin + url.pathname);
        await route.abort();
      }
    });
    await page.goto(`${origin}/agent-render`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof window.renderAgentSlide === "function");
    await page.evaluate((input) => window.renderAgentSlide!(input), {
      html: slide.html, settings: parseDeckMarkdown(markdown).settings, sequence: slideNumber,
    });
    await page.waitForSelector(`[data-agent-ready="${slideNumber}"]`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images).map((image) => image.decode().catch(() => {})));
      await Promise.all(Array.from(document.querySelectorAll("video")).map((video) => {
        if (video.readyState >= 1 || video.error) return;
        return new Promise<void>((resolve) => {
          const done = () => { clearTimeout(timer); resolve(); };
          const timer = setTimeout(done, 3000);
          video.addEventListener("loadedmetadata", done, { once: true });
          video.addEventListener("error", done, { once: true });
        });
      }));
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    const revision = createHash("sha256").update(markdown).digest("hex");
    if (png) return { image: await page.locator("main").screenshot({ type: "png", animations: "disabled" }), revision };
    return { report: {
      slide: slideNumber, slideCount: slides.length, revision,
      canvas: { width: 1280, height: 720, units: "px", mediaLayoutUnits: "percent of canvas" },
      ...await page.evaluate(collectSlideRenderReport), blockedUrls: [...blockedUrls],
    }, revision };
  } finally {
    clearTimeout(deadline);
    try { await browser?.close(); } finally { rendering = false; }
  }
}
