import { PublicKey } from "@solana/web3.js";

const utf8 = new TextEncoder();

/** ["vehicle", owner, vehicleId] */
export function findVehiclePda(
  owner: PublicKey,
  vehicleId: string,
  programId: PublicKey,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [utf8.encode("vehicle"), owner.toBuffer(), utf8.encode(vehicleId)],
    programId,
  );
}

/** ["fuel", owner, vehicleId, sequence(u64 LE)] */
export function findEntryPda(
  owner: PublicKey,
  vehicleId: string,
  sequence: bigint,
  programId: PublicKey,
): [PublicKey, number] {
  const sequenceBytes = new Uint8Array(8);
  new DataView(sequenceBytes.buffer).setBigUint64(0, sequence, true);
  return PublicKey.findProgramAddressSync(
    [
      utf8.encode("fuel"),
      owner.toBuffer(),
      utf8.encode(vehicleId),
      sequenceBytes,
    ],
    programId,
  );
}
