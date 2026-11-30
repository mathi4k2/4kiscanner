// Utilidades compartidas de las pruebas E2E (requieren Playwright instalado aparte).
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..");
const SHOTS = path.join(require("os").tmpdir(), "4kiscan-shots");
fs.mkdirSync(SHOTS, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, req.url === "/" ? "index.html" : req.url.split("?")[0]);
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "text/plain" }); res.end(d); } });
});
const WALLET = "0x" + "ab".repeat(20), SENDER = "0x" + "cd".repeat(20), HASH = "0x" + "11".repeat(32);
const USDC_POLY = "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359", USDC_BASE = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", SPOKE = "0x9295ee1d8c5b022be115a2ad3c30c72e34e7f096";
const w = (h) => h.replace(/^0x/, "").padStart(64, "0"); const hex = (n) => "0x" + BigInt(n).toString(16);
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const BT = { polygon: 2, eth: 12, opt: 2, arb: 0.25, base: 2 };
function mockChain(page, now) {
  const LATEST = 1_000_000;
  return page.route(/g\.alchemy\.com/, async (route) => {
    const url = route.request().url(); const body = JSON.parse(route.request().postData());
    const slug = url.match(/https:\/\/([a-z]+)-/)[1]; const isPoly = slug === "polygon";
    const ts = (n) => now - (LATEST - n) * BT[slug];
    let result = null;
    switch (body.method) {
      case "eth_getTransactionByHash": result = isPoly ? { hash: HASH, from: SENDER, to: SPOKE, value: "0x0", input: "0x12345678" + w(WALLET), nonce: "0x1", gas: "0x30d40" } : null; break;
      case "eth_getTransactionReceipt": result = isPoly ? { status: "0x1", blockNumber: "0x10", gasUsed: "0x5208", effectiveGasPrice: "0x1", logs: [{ address: USDC_POLY, topics: [TRANSFER, "0x" + w(SENDER), "0x" + w(SPOKE)], data: hex(5_000_000) }] } : null; break;
      case "eth_getBlockByNumber": { const n = body.params[0] === "latest" ? LATEST : parseInt(body.params[0], 16); result = { number: hex(n), timestamp: hex(Math.floor(n === 16 && isPoly ? now - 300 : ts(n))) }; break; }
      case "eth_getCode": result = "0x"; break;
      case "eth_getTransactionCount": result = "0x0"; break;
      case "alchemy_getAssetTransfers": result = slug === "base" ? { transfers: [{ hash: "0x" + "22".repeat(32), from: SENDER, to: WALLET, category: "erc20", asset: "USDC", blockNum: hex(LATEST - 100), rawContract: { address: USDC_BASE, value: hex(4_980_000), decimal: "0x6" }, metadata: { blockTimestamp: new Date((now - 200) * 1000).toISOString() } }] } : { transfers: [] }; break;
      case "eth_call": return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ jsonrpc: "2.0", id: body.id, error: { code: 3, message: "execution reverted" } }) });
    }
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ jsonrpc: "2.0", id: body.id, result }) });
  });
}
async function mockExternal(page) {
  await page.route(/coins\.llama\.fi/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coins: {} }) }));
  await page.route(/li\.quest/, (r) => r.fulfill({ status: 404, contentType: "application/json", body: "{}" }));
}
async function answerChoice(page, label) { await page.getByRole("button", { name: label, exact: true }).click(); }
async function answerText(page, value) { await page.locator("#answer-input").fill(value); await page.getByRole("button", { name: "Continuar" }).click(); }
async function skip(page) { await page.getByRole("button", { name: /omitir/ }).click(); }


module.exports = { chromium, server, ROOT, SHOTS, WALLET, SENDER, HASH, USDC_POLY, USDC_BASE, SPOKE, BT, mockChain, mockExternal, answerChoice, answerText, skip };
