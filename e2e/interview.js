// E2E: interview (ejecutar con: node e2e/interview.js)
const { chromium, server, ROOT, SHOTS, WALLET, SENDER, HASH, USDC_POLY, USDC_BASE, SPOKE, BT, mockChain, mockExternal, answerChoice, answerText, skip } = require("./harness");
const fs = require("fs"), path = require("path");

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const problems = [];
  const watch = (page, tag) => { page.on("response", (r) => { if (r.status() === 404) problems.push(`${tag} 404 url: ${r.url()}`); }); page.on("console", (m) => { if (["error", "warning"].includes(m.type())) problems.push(`${tag} console.${m.type()}: ${m.text()}`); }); page.on("pageerror", (e) => problems.push(`${tag} pageerror: ${e.message}`)); };
  const out = {};

  // ───── Escenario A: sin clave, solo declarado (escritorio) ─────
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { try { localStorage.setItem("kiscan.locale","es"); } catch (e) {} }); const page = await ctx.newPage(); watch(page, "A");
    await page.goto(base);
    await page.screenshot({ path: `${SHOTS}/a1-intro.png` });
    await page.getByRole("button", { name: "Empezar" }).click();
    await answerChoice(page, "Retiré de un exchange y no llegó a mi wallet").catch(async () => { await page.locator(".option").first().click(); });
    await answerText(page, "Binance");
    await answerChoice(page, "Los fondos no llegaron");
    await page.screenshot({ path: `${SHOTS}/a2-question.png` });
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
    await skip(page); // sin hash
    out.reviewHeading = await page.locator("h1").innerText();
    await page.screenshot({ path: `${SHOTS}/a3-review.png` });
    await page.getByRole("button", { name: "Evaluar la operación" }).click();
    await page.locator(".verdict__headline").waitFor();
    out.A_headline = await page.locator(".verdict__headline").innerText();
    out.A_stamp = await page.locator(".stamp").innerText();
    out.A_noKeyBanner = await page.getByText("Esta evaluación no consultó la red").count();
    await page.screenshot({ path: `${SHOTS}/a4-result.png`, fullPage: true });
    // copiar informe
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "Copiar informe" }).click();
    await page.locator("#toast:not(:empty)").waitFor();
    out.A_toast = await page.locator("#toast").innerText();
    out.A_clip = (await page.evaluate(() => navigator.clipboard.readText())).slice(0, 60);
    // editar una respuesta desde la transcripción
    await page.getByRole("button", { name: "Revisar respuestas" }).click();
    await page.locator("[data-edit='amount']").click();
    out.A_editPrefill = await page.locator("#answer-input").inputValue();
    await ctx.close();
  }

  // ───── Escenario B: con clave y red simulada (escritorio, oscuro) ─────
  {
    const now = Math.floor(Date.now() / 1000);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" });
    await ctx.addInitScript(() => { try { localStorage.setItem("kiscan.locale","es"); } catch (e) {} }); const page = await ctx.newPage(); watch(page, "B");
    await mockChain(page, now);
    await mockExternal(page);
    await page.addInitScript(() => localStorage.setItem("kiscan.apiKey", "TESTKEY123"));
    await page.goto(base);
    out.B_link = await page.locator("#link-label").innerText();
    await page.getByRole("button", { name: "Empezar" }).click();
    await page.locator(".option").filter({ hasText: "puente" }).first().click();
    await answerText(page, "Across");
    await answerChoice(page, "Los fondos no llegaron");
    await answerChoice(page, "Menos de 1 hora");
    await answerChoice(page, "USDC");
    await answerText(page, "5");
    await answerChoice(page, "Polygon");
    await answerChoice(page, "Base");
    await answerText(page, WALLET);
    await answerChoice(page, "No, lo decidí yo");
    await answerChoice(page, "Completada / enviada");
    await answerChoice(page, "Base");
    await answerText(page, HASH);
    await page.getByRole("button", { name: "Evaluar la operación" }).click();
    await page.locator(".verdict__headline").waitFor({ timeout: 20000 });
    out.B_headline = await page.locator(".verdict__headline").innerText();
    out.B_stamp = await page.locator(".stamp").innerText();
    out.B_links = await page.locator(".bullets--after a").count();
    out.B_basisChain = await page.locator(".ledger__item[data-basis='chain']").count();
    out.B_basisDeclared = await page.locator(".ledger__item[data-basis='declared']").count();
    await page.screenshot({ path: `${SHOTS}/b1-result-dark.png`, fullPage: true });
    await ctx.close();
  }

  // ───── Escenario C: móvil, validación de entradas ─────
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
    await ctx.addInitScript(() => { try { localStorage.setItem("kiscan.locale","es"); } catch (e) {} }); const page = await ctx.newPage(); watch(page, "C");
    await page.goto(base);
    await page.getByRole("button", { name: "Empezar" }).click();
    await page.locator(".option").first().click();
    await skip(page);
    await answerChoice(page, "Los fondos no llegaron");
    await answerChoice(page, "Menos de 1 hora");
    await answerChoice(page, "USDC");
    await answerText(page, "abc"); // monto inválido
    out.C_amountError = await page.locator("#answer-error").innerText();
    await answerText(page, "1,5");
    await answerChoice(page, "Polygon");
    await answerChoice(page, "Polygon");
    await answerText(page, "TQrY8tryqsYVCYS3MFbtffiPp2ccyn4STm"); // dirección Tron para red EVM
    out.C_flash = await page.locator(".flash").innerText();
    out.C_flashVisible = await page.locator(".flash").isVisible();
    await page.screenshot({ path: `${SHOTS}/c1-mobile.png` });
    out.C_overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    await ctx.close();
  }

  // ───── Escenario D: abrir index.html con doble clic (file://) ─────
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    await ctx.addInitScript(() => { try { localStorage.setItem("kiscan.locale","es"); } catch (e) {} }); const page = await ctx.newPage(); watch(page, "D");
    await page.goto("file://" + ROOT + "/index.html");
    await page.getByRole("button", { name: "Empezar" }).click();
    out.D_fileProtocolWorks = await page.locator(".question__prompt").count();
    await ctx.close();
  }

  console.log(JSON.stringify(out, null, 1));
  // El 404 de LI.FI es parte de la simulación (el puente no tiene estado para ese hash).
  const unexpected = problems.filter((p) => !/li\.quest|status of 404/.test(p));
  console.log("PROBLEMAS DE CONSOLA/CSP:", unexpected.length ? "\n" + unexpected.join("\n") : "ninguno");
  if (unexpected.length) process.exitCode = 1;
  await browser.close(); server.close();
})().catch((e) => { console.error("FALLÓ:", e.message); process.exit(1); });
