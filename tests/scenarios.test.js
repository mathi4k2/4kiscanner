// Escenarios reales simulados. Los datos salen de una captura de Polygonscan aportada por el usuario
// (retiro de Binance de 10,81 USDT0 el 13-oct-2026 16:48:22 UTC, 47 días antes de consultarlo).
// La captura truncaba las direcciones: aquí se usan direcciones SINTÉTICAS que conservan el prefijo y
// el sufijo visibles; el contrato del token es el de USDT en Polygon del catálogo, no un dato verificado.
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("./load.js");
require("../js/i18n.js");

const TS = Date.UTC(2026, 9, 13, 16, 48, 22) / 1000;
const NOW = TS + 47 * 86400;
const WALLET = "0x41723cad" + "0".repeat(23) + "3ced9ddf7";
const HOT = "0x290275e3" + "0".repeat(29) + "b88";
const TOKEN = "0x9417669fbf23357d2774e9d421307bd5ea1006d2";
const HASH = "0x7b1a4796e6571f3c7a3c5c6e95473d76ccd547641b2a72b12da6c33d438d8c36";
const RAW = 10_810_000;
const w = (h) => h.replace(/^0x/, "").padStart(64, "0");
const hex = (n) => "0x" + BigInt(n).toString(16);

function api({ withTransfer = true } = {}) {
  return {
    hasKey: true,
    detectNetwork: async () => ({ state: "detected", networks: ["Polygon"], errors: [] }),
    getTxAndReceipt: async () => ({
      transaction: { hash: HASH, from: HOT, to: TOKEN, value: "0x0", input: "0xa9059cbb" + w(WALLET) + w(hex(RAW)), nonce: "0x9", gas: "0x30d40" },
      receipt: { status: "0x1", logs: [{ address: TOKEN, topics: [K.TRANSFER_TOPIC, "0x" + w(HOT), "0x" + w(WALLET)], data: hex(RAW) }], blockNumber: "0x5b00000", gasUsed: "0x9c40", effectiveGasPrice: "0x1" },
    }),
    latestBlock: async () => ({ number: 97_000_000, timestamp: NOW }),
    blockTimestamp: async () => TS,
    assetTransfers: async (chain) => ({
      transfers: chain === "Polygon" && withTransfer
        ? [{ hash: HASH, from: HOT, to: WALLET, category: "erc20", blockNum: "0x5b00000", asset: "USDT", rawContract: { address: TOKEN, value: hex(RAW), decimal: "0x6" }, metadata: { blockTimestamp: new Date(TS * 1000).toISOString() } }]
        : [],
    }),
    tokenLabels: async () => ({ symbol: "USD₮0", name: "USDT0" }),
    tokenDecimals: async () => 6,
    historicalPrice: async () => null,
    lifiStatus: async () => ({ available: false, reason: "not_lifi" }),
    getCode: async () => "0x", getNonce: async () => 0, ethCall: async () => { throw new K.RpcError("x", "revert"); },
  };
}
const answers = (dst) => ({
  flow: "exchange_withdrawal", provider: "Binance", symptom: "not_visible", elapsed: "gt7d", asset: "USDT", amount: "10.81",
  src_network: "Polygon", dst_network: "Polygon", dst_address: dst, addr_source: "provider_page", third_party: "no",
  provider_status: "completed_sent", viewing_network: "Polygon", tx_hash: HASH,
});

test("retiro de Binance (USDT0) a la wallet declarada: fondos llegados, nada que reclamar", async () => {
  for (const locale of ["es", "en", "pt"]) {
    K.setLocale(locale);
    const a = answers(WALLET);
    const r = K.evaluate(a, await K.gatherEvidence(api(), a, { nowSeconds: NOW }));
    assert.equal(r.verdict.code, "FUNDS_DELIVERED", locale);
    assert.equal(r.recoverability.level, "none_needed");
    assert.equal(r.guidance.custody.controlOwner, "you");
    assert.equal(r.guidance.actionMode, "none");
    assert.equal(r.guidance.precheckItems.length, 0);
  }
  K.setLocale("es");
});

test("el mismo retiro declarado hacia otra wallet: receptor distinto, reclamo con el proveedor", async () => {
  const a = answers("0x" + "ab".repeat(20));
  const r = K.evaluate(a, await K.gatherEvidence(api(), a, { nowSeconds: NOW }));
  assert.equal(r.verdict.code, "WRONG_RECIPIENT");
  assert.equal(r.guidance.custody.controlOwner, "third_party");
  assert.equal(r.guidance.actionMode, "provider_ticket");
  for (const locale of ["es", "en", "pt"]) {
    const ticket = K.buildSupportTicket(a, r, { locale, links: [{ label: "Polygon", url: `https://polygonscan.com/tx/${HASH}` }] });
    assert.ok(ticket.body.includes(HASH), `${locale}: el ticket debe incluir el hash completo`);
    assert.ok(ticket.body.includes(`https://polygonscan.com/tx/${HASH}`));
    const providerLines = ticket.body.split(String.fromCharCode(10)).filter((l) => /^- [^:]+: Binance/.test(l));
    assert.equal(providerLines.length, 1, `${locale}: el proveedor no debe repetirse`);
  }
});
