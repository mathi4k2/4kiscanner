// E2E: guide (ejecutar con: node e2e/guide.js)
const { chromium, server, ROOT, SHOTS, WALLET, SENDER, HASH, USDC_POLY, USDC_BASE, SPOKE, BT, mockChain, mockExternal, answerChoice, answerText, skip } = require("./harness");
const fs = require("fs"), path = require("path");

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const problems = [];
  const watch = (page, tag) => { page.on("response", (r) => { if (r.status() === 404) problems.push(`${tag} 404 url: ${r.url()}`); }); page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(`${tag} console.${m.type()}: ${m.text()}`); }); page.on("pageerror", (e) => problems.push(`${tag} pageerror: ${e.message}`)); };
  const out = {};
  for (const [tag, vp, mobile] of [["m", { width: 390, height: 844 }, true], ["d", { width: 1280, height: 900 }, false]]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: mobile });
    await ctx.addInitScript(() => { try { localStorage.setItem("kiscan.locale", "es"); } catch (e) {} });
    const page = await ctx.newPage(); watch(page, tag);
    await page.goto(base);
    await page.getByRole("button", { name: "Empezar" }).click();
    await answerChoice(page, "Retiré de un exchange y no llegó a mi wallet").catch(async () => { await page.locator(".option").first().click(); });
    await answerText(page, "Binance");
    await answerChoice(page, "Los fondos no llegaron");
    await answerChoice(page, "Entre 1 y 24 horas");
    await answerChoice(page, "USDC");
    await answerText(page, "100");
    await answerChoice(page, "Ethereum");
    await answerChoice(page, "Polygon");
    await answerText(page, "0x" + "ab".repeat(20));
    await answerChoice(page, "De la página de depósito de la plataforma");
    await answerChoice(page, "No, lo decidí yo");
    await answerChoice(page, "Completada / enviada");
    await answerChoice(page, "Polygon");
    await skip(page);
    await page.getByRole("button", { name: "Evaluar la operación" }).click();
    await page.locator(".verdict__headline").waitFor();
    out[tag + "_guide"] = (await page.locator(".guide").innerText()).slice(0, 500);
    out[tag + "_links"] = await page.locator(".guide a").evaluateAll((a) => a.map((x) => x.href + " " + x.rel));
    out[tag + "_overflow"] = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    out[tag + "_precheckItems"] = await page.locator("#h-pre").count();
    out[tag + "_wide"] = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 6).map((e) => e.tagName + "." + e.className + " " + Math.round(e.getBoundingClientRect().right) + " vs " + document.documentElement.clientWidth));
    await page.screenshot({ path: `${SHOTS}/g-${tag}-pre.png`, fullPage: true });
    out[tag + "_boxes"] = await page.evaluate(() => ["guide", "guide__support", "result-actions", "result__aside", "pair"].map((c) => { const e = document.querySelector("." + c); const b = e && e.getBoundingClientRect(); const cs = e && getComputedStyle(e); return c + " " + (b ? [b.top + scrollY, b.height].map(Math.round).join("/") : "none") + " " + (cs ? cs.position + " " + cs.display + " o" + cs.order : ""); }));
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
    await page.locator("[data-action='copy-ticket']").click({ timeout: 4000 }).catch((e) => { out[tag + "_clickErr"] = e.message.slice(0, 80); });
    await page.locator("#toast:not(:empty)").waitFor({ timeout: 3000 }).catch(() => {});
    out[tag + "_toast"] = await page.locator("#toast").innerText();
    out[tag + "_ticket"] = (await page.evaluate(() => navigator.clipboard.readText().catch(() => "n/a"))).slice(0, 160);
    await page.screenshot({ path: `${SHOTS}/g-${tag}.png`, fullPage: true });
    await ctx.close();
  }
  console.log(JSON.stringify(out, null, 1));
  console.log("PROBLEMAS:", problems.join(" | "));
  if (problems.length || out.xss || out.dialog) process.exitCode = 1;
  await browser.close(); server.close();
})().catch((e) => { console.log("FALLÓ:", e.message); process.exit(1); });
