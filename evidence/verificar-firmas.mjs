// Verifica firmas de Devnet contra la RPC pública. Sin dependencias (Node >= 18).
// Uso: node evidence/verificar-firmas.mjs <firma> [firma ...]
const signatures = process.argv.slice(2);

if (signatures.length === 0) {
  console.error("Uso: node evidence/verificar-firmas.mjs <firma> [firma ...]");
  process.exit(1);
}

const rpcUrl = process.env.RPC_URL || "https://api.devnet.solana.com";

async function rpc(method, params) {
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const json = await response.json();
  if (json.error) throw new Error(JSON.stringify(json.error));
  return json.result;
}

const result = await rpc("getSignatureStatuses", [
  signatures,
  { searchTransactionHistory: true },
]);

console.log("| Firma | Estado | Slot | err | Explorer |");
console.log("| --- | --- | --- | --- | --- |");
signatures.forEach((signature, index) => {
  const status = result.value[index];
  const state = status ? status.confirmationStatus : "no encontrada";
  const slot = status ? status.slot : "—";
  const err = status ? JSON.stringify(status.err) : "—";
  const link = `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
  console.log(`| \`${signature.slice(0, 12)}…\` | ${state} | ${slot} | ${err} | [ver](${link}) |`);
});

const failed = result.value.some((status) => status && status.err !== null);
if (result.value.some((status) => status === null) || failed) process.exitCode = 1;
