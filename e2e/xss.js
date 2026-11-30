// E2E: xss (ejecutar con: node e2e/xss.js)
const { chromium, server, ROOT, SHOTS, WALLET, SENDER, HASH, USDC_POLY, USDC_BASE, SPOKE, BT, mockChain, mockExternal, answerChoice, answerText, skip } = require("./harness");
const fs = require("fs"), path = require("path");

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const problems = [];
  const watch = (page, tag) => { page.on("response", (r) => { if (r.status() === 404) problems.push(`${tag} 404 url: ${r.url()}`); }); page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(`${tag} console.${m.type()}: ${m.text()}`); }); page.on("pageerror", (e) => problems.push(`${tag} pageerror: ${e.message}`)); };
  const out = {};
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem("kiscan.locale", "es"); window.__xss = 0; } catch (e) {} });
  const page = await ctx.newPage(); watch(page, "x");
  page.on("dialog", async (d) => { out.dialog = d.message(); await d.dismiss(); });
  // sesión alterada con HTML en varios campos
  await page.addInitScript(() => {
    try { sessionStorage.setItem("kiscan.session", JSON.stringify({ answers: { flow: "<img src=x onerror=window.__xss=1>", provider: "<img src=x onerror=window.__xss=2>" }, notes: { provider: { severity: "<b>", title: "<img src=x onerror=window.__xss=3>", detail: "x" } } })); } catch (e) {}
  });
  await page.goto(base);
  await page.getByRole("button", { name: "Empezar" }).click().catch(() => {});
  await page.waitForTimeout(300);
  await page.locator(".option").first().click().catch(() => {});
  // proveedor con HTML
  const input = page.locator("#answer-input");
  await input.waitFor({ timeout: 3000 }).catch(() => {});
  if (await input.count()) { await input.fill("<img src=x onerror=window.__xss=4><script>window.__xss=5</script>"); await page.getByRole("button", { name: "Continuar" }).click(); }
  await page.waitForTimeout(400);
  out.xss = await page.evaluate(() => window.__xss);
  out.injectedNodes = await page.evaluate(() => document.querySelectorAll("#stage img, #stage script").length);
  out.bodyHasLiteral = (await page.locator("body").innerText()).includes("<img");
  console.log(JSON.stringify(out, null, 1));
  console.log("PROBLEMAS:", problems.join(" | "));
  if (problems.length || out.xss || out.dialog) process.exitCode = 1;
  await browser.close(); server.close();
})().catch((e) => { console.log("FALLÓ:", e.message.slice(0, 300)); process.exit(1); });
