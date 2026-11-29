// Guía de custodia, plazos, modos de acción, canales oficiales y ticket de soporte.
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("./load.js");
require("../js/i18n.js");

const LEVELS = ["accessible", "depends", "none_needed", "unlikely", "none", "wait", "unknown"];
const OWNERS = ["you", "provider", "contract", "third_party", "nobody", "unknown"];
const SPANISH = /[¿¡ñ]|\b(?:fondos|tu rol|plazo|proveedor|ninguna|inmediato|equipo de soporte)\b/i;
const PROVIDERS = [null, { key: "binance", kind: "exchange", label: "Binance" }, { key: "metamask", kind: "wallet", label: "MetaMask" }, { key: "across", kind: "bridge", label: "Across" }];
const TIMING = { id: "exchange_withdrawal", label: "Exchange withdrawal", expected: "a few minutes to several hours" };

test("VERDICT_META cubre exactamente los 26 códigos reales de VERDICTS", () => {
  assert.equal(K.EVALUATOR_VERDICTS.length, 26);
  assert.deepEqual(Object.keys(K.VERDICT_META).sort(), [...K.EVALUATOR_VERDICTS].sort());
});

test("modos de acción: solo los permitidos en la v1 (sin asistencia técnica independiente)", () => {
  assert.deepEqual([...K.ACTION_MODES].sort(), ["none", "provider_ticket", "self_service", "wait"]);
  for (const code of K.EVALUATOR_VERDICTS) for (const provider of PROVIDERS) for (const level of LEVELS) {
    const g = K.buildGuidance(code, { provider, timing: TIMING }, level);
    assert.ok(OWNERS.includes(g.custody.controlOwner), `${code}: owner`);
    assert.ok(K.ACTION_MODES.includes(g.actionMode), `${code}: mode ${g.actionMode}`);
    assert.equal(g.timeframe.guarantee, false, `${code}: nunca se promete plazo`);
    assert.ok(g.timeframe.text && g.custody.who && g.custody.yourRole, `${code}: textos`);
  }
});

test("sin recuperación posible (none/unlikely) nunca se ofrece vía de rescate", () => {
  for (const code of K.EVALUATOR_VERDICTS) for (const level of ["none", "unlikely"]) {
    const g = K.buildGuidance(code, { provider: PROVIDERS[1], timing: TIMING }, level);
    assert.ok(["none", "wait"].includes(g.actionMode), `${code}/${level}: ${g.actionMode}`);
  }
  for (const code of ["BURN_ADDRESS", "TOKEN_CONTRACT", "LOOKALIKE_ADDRESS"]) {
    const g = K.buildGuidance(code, { provider: PROVIDERS[1], timing: TIMING }, "none");
    assert.equal(g.actionMode, "none");
    assert.equal(g.precheckItems.length, 0);
  }
});

test("el checklist siempre termina con la advertencia de no compartir claves y nada pide claves", () => {
  const ask = /seed|semilla|semente|private key|clave privada|chave privada/i;
  for (const locale of ["es", "en", "pt"]) {
    K.setLocale(locale);
    for (const code of K.EVALUATOR_VERDICTS) {
      const g = K.buildGuidance(code, { provider: PROVIDERS[1], timing: TIMING }, "depends");
      if (!g.precheckItems.length) continue;
      const last = g.precheckItems[g.precheckItems.length - 1];
      assert.equal(last.id, "no_secrets");
      assert.match(last.text, /never|nunca/i);
      for (const item of g.precheckItems.slice(0, -1)) assert.doesNotMatch(item.text, ask, `${locale}/${code}/${item.id}`);
    }
  }
  K.setLocale("es");
});

test("la guía no contiene español en EN/PT y sí cambia respecto de ES", () => {
  for (const code of K.EVALUATOR_VERDICTS) {
    K.setLocale("es");
    const es = JSON.stringify(K.buildGuidance(code, { provider: PROVIDERS[1], timing: TIMING }, "depends"));
    for (const locale of ["en", "pt"]) {
      K.setLocale(locale);
      const text = JSON.stringify(K.buildGuidance(code, { provider: PROVIDERS[1], timing: TIMING }, "depends"));
      assert.notEqual(text, es, `${locale}/${code} igual a ES`);
      assert.doesNotMatch(text, SPANISH, `${locale}/${code} tiene español`);
    }
  }
  K.setLocale("es");
});

test("evaluate() devuelve la guía sin alterar el veredicto", () => {
  const answers = { flow: "exchange_withdrawal", provider: "Binance", symptom: "not_arrived", asset: "USDC" };
  const r = K.evaluate(answers, { errors: [], skipped: "no_key" });
  assert.ok(r.guidance);
  assert.ok(K.EVALUATOR_VERDICTS.includes(r.verdict.code));
  assert.deepEqual(Object.keys(r.guidance).sort(), ["actionMode", "custody", "precheckItems", "providerKey", "timeframe"]);
});

test("PROVIDER_SUPPORT: solo https, dominio oficial y fecha de verificación", () => {
  const keys = Object.keys(K.PROVIDER_SUPPORT);
  assert.ok(keys.length >= 5 && keys.length <= 8);
  for (const key of keys) {
    const e = K.PROVIDER_SUPPORT[key];
    assert.equal(e.verified, true, key);
    assert.match(e.verifiedAt, /^\d{4}-\d{2}-\d{2}$/, key);
    const urls = [e.supportUrl, e.docsUrl].filter(Boolean);
    assert.ok(urls.length, `${key}: sin enlaces`);
    for (const url of urls) {
      const u = new URL(url);
      assert.equal(u.protocol, "https:", url);
      assert.ok(u.hostname === e.host || u.hostname.endsWith("." + e.host), `${key}: ${u.hostname} fuera de ${e.host}`);
      assert.equal(u.username + u.password, "", url);
    }
  }
});

test("supportFor devuelve null para proveedores sin enlace verificado o claves raras", () => {
  assert.ok(K.supportFor("binance"));
  for (const key of ["lemon", "", null, undefined, "constructor", "__proto__", "toString"]) assert.equal(K.supportFor(key), null, String(key));
  for (const locale of ["es", "en", "pt"]) { K.setLocale(locale); assert.ok(K.genericSupportNote().length > 20); }
  K.setLocale("es");
});

test("buildSupportTicket: paridad ES/EN/PT, sin español en EN/PT y sin claves", () => {
  const answers = { flow: "exchange_withdrawal", provider: "Binance", symptom: "not_arrived", asset: "USDC", amount: "250" };
  const out = {};
  for (const locale of ["es", "en", "pt"]) {
    K.setLocale(locale);
    const result = K.evaluate(answers, { errors: [], skipped: "no_key" });
    out[locale] = K.buildSupportTicket(answers, result, { locale });
    const { subject, body, text } = out[locale];
    assert.ok(subject.includes("Binance") && subject.includes(result.verdict.code));
    assert.equal(text, `${subject}\n\n${body}`);
    assert.ok(body.split("\n").length >= 8);
    assert.doesNotMatch(body, /(?<![0-9a-fx])[0-9a-f]{64}(?![0-9a-f])/i, "clave privada simulada");
    assert.match(body, /seed|semilla|semente/i);
    assert.match(body, /not|no |não/i);
  }
  for (const locale of ["en", "pt"]) assert.doesNotMatch(out[locale].text, SPANISH, `${locale} tiene español`);
  assert.notEqual(out.en.body, out.es.body);
  assert.notEqual(out.pt.body, out.en.body);
  K.setLocale("es");
});

test("el ticket omite lo inferido y no inventa datos", () => {
  const result = { verdict: { code: "X", headline: "H" }, facts: [
    { label: "Red", value: "Polygon", basis: "chain" }, { label: "Monto", value: "5", basis: "declared" }, { label: "Dato", value: "SUPUESTO", basis: "inferred" },
  ] };
  const { body } = K.buildSupportTicket({}, result, { locale: "en" });
  assert.match(body, /Polygon/);
  assert.match(body, /Monto: 5/);
  assert.doesNotMatch(body, /SUPUESTO/);
});
