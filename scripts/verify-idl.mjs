// Verifica que el IDL generado por Anchor sea coherente con las semillas del
// programa y que las PDA calculadas por el cliente sean válidas. No usa red.
// Uso: node scripts/verify-idl.mjs
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../app/package.json", import.meta.url));
const { PublicKey } = require("@solana/web3.js");
const { readFileSync } = require("node:fs");

const root = fileURLToPath(new URL("..", import.meta.url));
const idl = JSON.parse(readFileSync(path.join(root, "app", "src", "idl", "gasolinatrack.json"), "utf8"));

const expectedInstructionNames = [
  "create_vehicle",
  "register_entry",
  "update_entry",
  "delete_entry",
];
const expectedAccountNames = ["VehicleProfile", "FuelEntry"];

const discriminator = (prefix, name) =>
  Array.from(createHash("sha256").update(`${prefix}:${name}`).digest().subarray(0, 8));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Anchor ordena instrucciones y cuentas por nombre; el orden no es significativo.
const sameSet = (a, b) => same([...a].sort(), [...b].sort());

let failures = 0;
function check(label, condition) {
  console.log(`${condition ? "OK  " : "FAIL"} ${label}`);
  if (!condition) failures++;
}

check("Program ID del IDL es una PublicKey válida", !!new PublicKey(idl.address));
check(
  "Instrucciones del IDL coinciden con el programa",
  sameSet(idl.instructions.map((i) => i.name), expectedInstructionNames),
);
check(
  "Cuentas del IDL coinciden con el programa",
  sameSet(idl.accounts.map((a) => a.name), expectedAccountNames),
);

for (const instruction of idl.instructions) {
  check(
    `Discriminador de ${instruction.name}`,
    same(instruction.discriminator, discriminator("global", instruction.name)),
  );
}
for (const account of idl.accounts) {
  check(
    `Discriminador de ${account.name}`,
    same(account.discriminator, discriminator("account", account.name)),
  );
}

// El IDL real debe describir las mismas semillas que deriva el cliente.
function seedSignature(ixName, accountName) {
  const ix = idl.instructions.find((i) => i.name === ixName);
  const account = ix?.accounts.find((a) => a.name === accountName);
  return (account?.pda?.seeds ?? []).map((s) => `${s.kind}:${s.path ?? ""}`);
}
check(
  "Semillas PDA de create_vehicle",
  same(seedSignature("create_vehicle", "vehicle"), [
    "const:",
    "account:owner",
    "arg:vehicle_id",
  ]),
);
check(
  "Semilla PDA de register_entry",
  same(seedSignature("register_entry", "entry"), [
    "const:",
    "account:owner",
    "account:vehicle.vehicle_id",
    "account:vehicle.entry_seq",
  ]),
);
for (const ixName of ["update_entry", "delete_entry"]) {
  check(
    `Semilla PDA de ${ixName}`,
    same(seedSignature(ixName, "entry"), [
      "const:",
      "account:owner",
      "account:vehicle.vehicle_id",
      "account:entry.sequence",
    ]),
  );
}
check(
  "Códigos de error consecutivos desde 6000",
  idl.errors.every((error, index) => error.code === 6000 + index),
);

const programId = new PublicKey(idl.address);
const owner = new PublicKey("11111111111111111111111111111111");
const vehicleId = "TEST-001";
const [vehiclePda, vehicleBump] = PublicKey.findProgramAddressSync(
  [Buffer.from("vehicle"), owner.toBuffer(), Buffer.from(vehicleId)],
  programId,
);
const sequence = new Uint8Array(8);
new DataView(sequence.buffer).setBigUint64(0, 0n, true);
const [entryPda, entryBump] = PublicKey.findProgramAddressSync(
  [Buffer.from("fuel"), owner.toBuffer(), Buffer.from(vehicleId), sequence],
  programId,
);
check("PDA de VehicleProfile derivable", vehicleBump >= 0 && vehiclePda.toBase58().length > 32);
check("PDA de FuelEntry derivable", entryBump >= 0 && entryPda.toBase58().length > 32);
check("Las PDAs de vehículo y carga son distintas", !vehiclePda.equals(entryPda));

console.log(`\nVehicle PDA: ${vehiclePda.toBase58()} (bump ${vehicleBump})`);
console.log(`Entry PDA:   ${entryPda.toBase58()} (bump ${entryBump})`);
console.log(failures === 0 ? "\nVerificación del IDL: PASS" : `\nVerificación del IDL: ${failures} fallo(s)`);
process.exitCode = failures === 0 ? 0 : 1;
