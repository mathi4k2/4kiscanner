// E2E: hints (ejecutar con: node e2e/hints.js)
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
    await skip(page);
    await answerChoice(page, "Los fondos no llegaron");
    await answerChoice(page, "Menos de 1 hora");
    await answerChoice(page, "USDC");
    const input = page.locator("#answer-input");
    await input.fill("1.234");
    out[tag + "_amountHint"] = await page.locator("#answer-hint").innerText();
    await input.fill("abc");
    out[tag + "_amountHintBad"] = await page.locator("#answer-hint").innerText();
    await page.getByRole("button", { name: "Continuar" }).click();
    out[tag + "_err"] = await page.locator("#answer-error").innerText();
    await input.fill("250");
    out[tag + "_hintOk"] = await page.locator("#answer-hint").innerText();
    await page.getByRole("button", { name: "Continuar" }).click();
    await answerChoice(page, "Ethereum");
    await answerChoice(page, "Tron (TRC-20)");
    await input.fill("0x" + "ab".repeat(20));
    out[tag + "_addrHint"] = await page.locator("#answer-hint").innerText();
    await page.getByRole("button", { name: "Continuar" }).click();
    out[tag + "_flash"] = (await page.locator(".flash").innerText().catch(() => "sin flash")).slice(0, 140);
    out[tag + "_overflow"] = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    await page.screenshot({ path: `${SHOTS}/h-${tag}.png` });
    await ctx.close();
  }
  console.log(JSON.stringify(out, null, 1));
  console.log("PROBLEMAS:", problems.join(" | "));
  if (problems.length || out.xss || out.dialog) process.exitCode = 1;
  await browser.close(); server.close();
})().catch((e) => { console.log("FALLÓ:", e.message.slice(0, 300)); process.exit(1); });
