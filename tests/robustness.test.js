// Robustez: invariantes sobre muchas combinaciones, respuestas corruptas y sesión restaurada.
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("./load.js");
require("../js/i18n.js");

const HASH = "0x" + "ab".repeat(32);
const ADDR = "0x" + "ab".repeat(20);
const SPANISH = /[¿¡ñ]|\b(?:fondos|proveedor|plazo|tu rol|equipo de soporte)\b/i;

function walk(flow) {
  let answers = {};
  for (let i = 0; i < 30; i++) {
    const q = K.nextQuestion(answers);
    if (!q) break;
    const raw = q.type === "choice" ? (q.id === "flow" ? flow : q.options(answers)[0].value)
      : q.type === "number" ? "10" : q.type === "text" ? "Binance" : q.type === "address" ? ADDR : HASH;
    answers = K.applyAnswer(answers, q.id, raw).answers;
  }
  return answers;
}

test("sanitizeAnswers conserva intactas las respuestas válidas de cada operación", () => {
  for (const flow of Object.keys(K.FLOWS)) {
    const answers = walk(flow);
    assert.deepEqual(K.sanitizeAnswers(JSON.parse(JSON.stringify(answers))), answers, flow);
  }
});

test("sanitizeAnswers descarta valores alterados, tipos raros y claves ajenas", () => {
  const good = walk("bridge");
  assert.deepEqual(K.sanitizeAnswers(null), {});
  assert.deepEqual(K.sanitizeAnswers([1, 2]), {});
  assert.deepEqual(K.sanitizeAnswers("x"), {});
  const tampered = { ...good, src_network: "Narnia", evil: "<script>", __proto__x: 1 };
  const clean = K.sanitizeAnswers(tampered);
  assert.equal(clean.src_network, undefined);
  assert.equal("evil" in clean, false);
  for (const bad of [{ flow: { a: 1 } }, { flow: "zzz" }, { flow: ["bridge"] }]) assert.deepEqual(K.sanitizeAnswers(bad), {});
  const badAmount = K.sanitizeAnswers({ ...good, amount: "abc" });
  assert.equal(badAmount.amount, undefined);
  assert.equal(badAmount.tx_hash, undefined, "no se acepta nada posterior a una respuesta inválida");
});

test("evaluate/describe/nextQuestion no fallan con respuestas basura", () => {
  const junk = [{}, { flow: "zzz" }, { flow: { a: 1 }, symptom: [], amount: {}, src_network: null, dst_network: 7, provider: "<img src=x onerror=alert(1)>" },
    { flow: "bridge", amount: "abc", asset: "USDC", elapsed: "nope", dst_address: "0x", tx_hash: "x" }];
  const ev = { errors: [], skipped: "no_key", nowSeconds: 1e9, noKey: true, hasTxHash: false };
  for (const a of junk) {
    assert.doesNotThrow(() => K.evaluate(a, ev));
    assert.doesNotThrow(() => K.describeAnswers(a));
    assert.doesNotThrow(() => K.nextQuestion(a));
  }
});

test("invariantes del dictamen en ES/EN/PT sobre una malla de combinaciones", () => {
  const flows = Object.keys(K.FLOWS);
  const nets = K.networkOptions().map((o) => o.value).slice(0, 5);
  const providers = [undefined, "Binance", "Across", "MetaMask", "Algo raro"];
  const statuses = ["completed_sent", "processing", "review"];
  const addresses = [undefined, ADDR, "T" + "r".repeat(33), "0x" + "00".repeat(20)];
  const bad = /undefined|\[object|NaN/;
  let count = 0;
  for (const locale of ["es", "en", "pt"]) {
    K.setLocale(locale);
    for (const flow of flows) for (const src of nets.slice(0, 3)) for (const dst of nets) for (const provider of providers)
      for (const provider_status of statuses) for (const dst_address of addresses) {
        const a = { flow, symptom: "not_arrived", elapsed: "1_24h", asset: "USDC", amount: "100", src_network: src, dst_network: dst, provider_status, viewing_network: dst, third_party: "no" };
        if (provider) a.provider = provider;
        if (dst_address) a.dst_address = dst_address;
        const r = K.evaluate(a, { errors: [], skipped: "no_key", nowSeconds: 1e9, noKey: true, addrClass: dst_address ? K.classifyAddress(dst_address) : null, hasTxHash: false });
        count++;
        assert.ok(K.EVALUATOR_VERDICTS.includes(r.verdict.code));
        assert.ok(r.guidance && K.ACTION_MODES.includes(r.guidance.actionMode));
        if (["none", "unlikely"].includes(r.recoverability.level)) assert.ok(["none", "wait"].includes(r.guidance.actionMode), r.verdict.code);
        assert.ok(r.explanation.length && r.nextSteps.length);
        const text = JSON.stringify([r.verdict, r.explanation, r.nextSteps, r.guidance.custody, r.guidance.timeframe, r.recoverability, r.alerts]);
        assert.doesNotMatch(text, bad, `${locale}/${r.verdict.code}`);
        if (locale !== "es") assert.doesNotMatch(text, SPANISH, `${locale}/${r.verdict.code}`);
      }
  }
  assert.ok(count > 5000);
  K.setLocale("es");
});
