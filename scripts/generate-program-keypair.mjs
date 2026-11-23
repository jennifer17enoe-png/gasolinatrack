// Genera un keypair real para el programa. No despliega nada.
// Uso: node scripts/generate-program-keypair.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../app/package.json", import.meta.url));
const { Keypair } = require("@solana/web3.js");

const root = fileURLToPath(new URL("..", import.meta.url));
const outDir = path.join(root, "target", "deploy");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, "gasolinatrack-keypair.json");

if (fs.existsSync(outFile)) {
  const existing = JSON.parse(fs.readFileSync(outFile, "utf8"));
  console.log("Ya existe el keypair. Program ID:", Keypair.fromSecretKey(Uint8Array.from(existing)).publicKey.toBase58());
  process.exit(0);
}

const keypair = Keypair.generate();
fs.writeFileSync(outFile, JSON.stringify(Array.from(keypair.secretKey)), { mode: 0o600 });
console.log("Program ID generado:", keypair.publicKey.toBase58());
console.log("Keypair:", outFile);
