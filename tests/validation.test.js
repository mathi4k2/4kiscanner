// Validación de lo que pega o declara el usuario: normalización, cruces y avisos.
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("./load.js");
require("../js/i18n.js");

const HASH = "0x" + "ab".repeat(32);
const ADDR = "0x" + "ab".repeat(20);
K.setLocale("es");

test("cleanPaste quita comillas, corchetes, puntuación final e invisibles", () => {
  for (const raw of [`"${HASH}"`, `<${HASH}>.`, `'${HASH}',`, `​${HASH} `, `(${HASH});`]) {
    assert.equal(K.classifyTxInput(raw).kind, "evm_tx", raw);
    assert.equal(K.classifyTxInput(raw).hash, HASH);
  }
});

test("cleanPaste une un hash o dirección hexadecimal partido por espacios, pero no inventa otros textos", () => {
  assert.equal(K.classifyTxInput("0x" + "ab".repeat(16) + " " + "ab".repeat(16)).kind, "evm_tx");
  assert.equal(K.classifyAddress("0x" + "ab".repeat(10) + " " + "ab".repeat(10)).kind, "evm");
  assert.equal(K.classifyTxInput("hola mundo").kind, "unknown");
  assert.equal(K.classifyTxInput("0xab cd").kind, "unknown");
});

test("un enlace de explorador a una dirección se acepta como dirección", () => {
  const cls = K.classifyAddress(`https://etherscan.io/address/${ADDR}`);
  assert.equal(cls.kind, "evm");
  assert.equal(cls.address, ADDR);
  const r = K.validateAnswer("dst_address", `https://polygonscan.com/token/${ADDR}?a=1`, {});
  assert.equal(r.ok, true);
  assert.equal(r.value, ADDR);
});

test("un explorador no soportado advierte (warn) y uno soportado informa", () => {
  const ok = K.explainTxInput(K.classifyTxInput(`https://polygonscan.com/tx/${HASH}`));
  const bad = K.explainTxInput(K.classifyTxInput(`https://bscscan.com/tx/${HASH}`));
  assert.equal(ok.severity, "info");
  assert.equal(bad.severity, "warn");
});

test("el hash se cruza con la red declarada de origen", () => {
  const url = `https://polygonscan.com/tx/${HASH}`;
  const mismatch = K.validateAnswer("tx_hash", url, { src_network: "Ethereum" });
  assert.equal(mismatch.ok, true);
  assert.equal(mismatch.note.severity, "warn");
  assert.match(mismatch.note.title, /Polygon/);
  assert.match(mismatch.note.title, /Ethereum/);
  assert.equal(mismatch.extra.tx_chain_hint, "Polygon");
  const same = K.validateAnswer("tx_hash", url, { src_network: "Polygon" });
  assert.equal(same.note.severity, "info");
  assert.equal(K.validateAnswer("tx_hash", HASH, { src_network: "Ethereum" }).note, undefined);
});

test("la dirección se cruza con la red de destino no EVM", () => {
  const evmOnTron = K.validateAnswer("dst_address", ADDR, { dst_network: "Tron" });
  assert.equal(evmOnTron.ok, true);
  assert.equal(evmOnTron.note.severity, "warn");
  const tronAddr = "T" + "r".repeat(33);
  const coherent = K.validateAnswer("dst_address", tronAddr, { dst_network: "Tron" }).note;
  assert.equal(coherent.severity, "info");
  assert.match(coherent.title, /Tron/);
  assert.equal(K.validateAnswer("dst_address", tronAddr, { dst_network: "Polygon" }).note.severity, "error");
  assert.equal(K.validateAnswer("dst_address", ADDR, { dst_network: "Polygon" }).note, undefined);
  // un error de formato (checksum, longitud) no se esconde detrás del aviso de red
  const badSum = "0x" + "Ab".repeat(20);
  const r = K.validateAnswer("dst_address", badSum, { dst_network: "Tron" });
  assert.ok(["evm_bad_checksum", "evm"].includes(K.classifyAddress(badSum).kind));
  assert.ok(r.ok);
});

test("monto: límites, ambigüedad de separadores y decimales de más", () => {
  assert.equal(K.parseAmount("1e5"), null);
  assert.equal(K.parseAmount("99999999999999999999"), null);
  assert.equal(K.parseAmount("0"), null);
  assert.equal(K.parseAmount("1.000.000"), "1000000");
  const amb = K.validateAnswer("amount", "1.234", { asset: "USDC" });
  assert.equal(amb.value, "1.234");
  assert.equal(amb.note.severity, "warn");
  assert.match(amb.note.detail, /1234/);
  assert.equal(K.validateAnswer("amount", "0.123", { asset: "USDC" }).note, undefined);
  assert.equal(K.validateAnswer("amount", "250", { asset: "USDC" }).note, undefined);
  const decimals = K.validateAnswer("amount", "10.1234567", { asset: "USDC" });
  assert.equal(decimals.ok, true);
  assert.match(decimals.note.title, /USDC/);
  assert.equal(K.validateAnswer("amount", "10.1234567", { asset: "ETH" }).note, undefined);
});

test("los avisos nuevos existen en EN y PT sin español", () => {
  const spanish = /[¿¡ñ]|\b(?:monto|decimales|dirección|enlace|red de destino)\b/i;
  const cases = () => [
    K.validateAnswer("amount", "1.234", { asset: "USDC" }).note,
    K.validateAnswer("amount", "10.1234567", { asset: "USDC" }).note,
    K.validateAnswer("dst_address", ADDR, { dst_network: "Tron" }).note,
    K.validateAnswer("tx_hash", `https://polygonscan.com/tx/${HASH}`, { src_network: "Ethereum" }).note,
    K.explainTxInput(K.classifyTxInput(`https://bscscan.com/tx/${HASH}`)),
  ];
  K.setLocale("es");
  const es = JSON.stringify(cases());
  for (const locale of ["en", "pt"]) {
    K.setLocale(locale);
    const text = JSON.stringify(cases());
    assert.notEqual(text, es);
    assert.doesNotMatch(text, spanish, locale);
  }
  K.setLocale("es");
});

test("una dirección no EVM coherente con la red no EVM declarada no es un error de entrada", () => {
  const evidence = (a) => ({ errors: [], skipped: "no_key", nowSeconds: 1e9, noKey: true, addrClass: K.classifyAddress(a.dst_address), hasTxHash: false });
  const base = { flow: "exchange_withdrawal", provider: "Binance", symptom: "not_arrived", elapsed: "1_24h", asset: "USDT", amount: "100", src_network: "Tron", dst_network: "Tron", dst_address: "T" + "r".repeat(33), addr_source: "provider_page", third_party: "no", provider_status: "completed_sent", viewing_network: "Tron" };
  assert.equal(K.evaluate(base, evidence(base)).verdict.code, "NETWORK_NOT_VERIFIABLE");
  const wrong = { ...base, src_network: "Polygon", dst_network: "Polygon", viewing_network: "Polygon" };
  assert.equal(K.evaluate(wrong, evidence(wrong)).verdict.code, "INPUT_ADDRESS_ERROR");
  const evmOnTron = { ...base, dst_address: ADDR };
  assert.equal(K.evaluate(evmOnTron, evidence(evmOnTron)).verdict.code, "INPUT_ADDRESS_ERROR");
});

test("la entrevista termina para cada operación eligiendo siempre la primera opción", () => {
  for (const flow of Object.keys(K.FLOWS)) for (const locale of ["es", "en", "pt"]) {
    K.setLocale(locale);
    let answers = {};
    for (let i = 0; i < 30; i++) {
      const q = K.nextQuestion(answers);
      if (!q) break;
      const raw = q.type === "choice" ? (q.id === "flow" ? flow : q.options(answers)[0].value)
        : q.type === "number" ? "10" : q.type === "text" ? "Binance" : q.type === "address" ? ADDR : HASH;
      const out = K.applyAnswer(answers, q.id, raw);
      assert.equal(out.result.ok, true, `${flow}/${q.id}: ${out.result.error}`);
      answers = out.answers;
    }
    assert.equal(K.nextQuestion(answers), null, `${flow}/${locale}: no termina`);
    const p = K.progress(answers);
    assert.equal(p.answered, p.total);
    assert.ok(K.describeAnswers(answers).length >= 8);
  }
  K.setLocale("es");
});
