import { BN, Program, type AnchorProvider } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram, type TransactionSignature } from "@solana/web3.js";
import idlJson from "../idl/gasolinatrack.json";
import type { Gasolinatrack } from "../idl/gasolinatrack";
import { PROGRAM_ID } from "../config";
import { findEntryPda, findVehiclePda } from "./pdas";

export interface VehicleView {
  publicKey: PublicKey;
  owner: PublicKey;
  vehicleId: string;
  latestOdometerM: bigint;
  createdAt: bigint;
  entrySeq: bigint;
  activeEntries: bigint;
}

export interface EntryView {
  publicKey: PublicKey;
  owner: PublicKey;
  vehicle: PublicKey;
  sequence: bigint;
  odometerM: bigint;
  litersMl: bigint;
  priceMilli: bigint;
  totalMilli: bigint;
  createdAt: bigint;
}

const toBigInt = (value: BN): bigint => BigInt(value.toString());
const toBN = (value: bigint): BN => new BN(value.toString());

function getProgram(
  provider: AnchorProvider,
  programId: PublicKey,
): Program<Gasolinatrack> {
  const idl = {
    ...idlJson,
    address: programId.toBase58(),
  } as unknown as Gasolinatrack;
  return new Program(idl, provider);
}

async function confirm(
  provider: AnchorProvider,
  signature: TransactionSignature,
): Promise<string> {
  await provider.connection.confirmTransaction(signature, "confirmed");
  return signature;
}

export async function createVehicle(
  provider: AnchorProvider,
  vehicleId: string,
  programId: PublicKey = PROGRAM_ID,
): Promise<string> {
  const program = getProgram(provider, programId);
  const [vehicle] = findVehiclePda(provider.wallet.publicKey, vehicleId, programId);
  const signature = await program.methods
    .createVehicle(vehicleId)
    .accountsStrict({
      owner: provider.wallet.publicKey,
      vehicle,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  return confirm(provider, signature);
}

export async function registerEntry(
  provider: AnchorProvider,
  vehicleId: string,
  odometerM: bigint,
  litersMl: bigint,
  priceMilli: bigint,
  programId: PublicKey = PROGRAM_ID,
): Promise<string> {
  const program = getProgram(provider, programId);
  const owner = provider.wallet.publicKey;
  const [vehicle] = findVehiclePda(owner, vehicleId, programId);
  const profile = await program.account.vehicleProfile.fetch(vehicle);
  const [entry] = findEntryPda(
    owner,
    vehicleId,
    toBigInt(profile.entrySeq as BN),
    programId,
  );

  const signature = await program.methods
    .registerEntry(toBN(odometerM), toBN(litersMl), toBN(priceMilli))
    .accountsStrict({
      owner,
      vehicle,
      entry,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  return confirm(provider, signature);
}

export async function fetchVehicle(
  provider: AnchorProvider,
  vehicleId: string,
  programId: PublicKey = PROGRAM_ID,
): Promise<VehicleView | null> {
  const program = getProgram(provider, programId);
  const [vehicle] = findVehiclePda(provider.wallet.publicKey, vehicleId, programId);
  try {
    const account = await program.account.vehicleProfile.fetch(vehicle);
    return {
      publicKey: vehicle,
      owner: account.owner,
      vehicleId: account.vehicleId,
      latestOdometerM: toBigInt(account.latestOdometerM as BN),
      createdAt: toBigInt(account.createdAt as BN),
      entrySeq: toBigInt(account.entrySeq as BN),
      activeEntries: toBigInt(account.activeEntries as BN),
    };
  } catch {
    return null;
  }
}

export async function fetchVehicles(
  provider: AnchorProvider,
  programId: PublicKey = PROGRAM_ID,
): Promise<VehicleView[]> {
  const program = getProgram(provider, programId);
  const accounts = await program.account.vehicleProfile.all([
    { memcmp: { offset: 8, bytes: provider.wallet.publicKey.toBase58() } },
  ]);
  return accounts.map(({ publicKey, account }) => ({
    publicKey,
    owner: account.owner,
    vehicleId: account.vehicleId,
    latestOdometerM: toBigInt(account.latestOdometerM as BN),
    createdAt: toBigInt(account.createdAt as BN),
    entrySeq: toBigInt(account.entrySeq as BN),
    activeEntries: toBigInt(account.activeEntries as BN),
  }));
}

export async function fetchEntries(
  provider: AnchorProvider,
  vehicleId: string,
  programId: PublicKey = PROGRAM_ID,
): Promise<EntryView[]> {
  const program = getProgram(provider, programId);
  const owner = provider.wallet.publicKey;
  const [vehicle] = findVehiclePda(owner, vehicleId, programId);
  // FuelEntry: 8 bytes discriminador + 32 owner + 32 vehicle.
  const accounts = await program.account.fuelEntry.all([
    { memcmp: { offset: 40, bytes: vehicle.toBase58() } },
    { memcmp: { offset: 8, bytes: owner.toBase58() } },
  ]);
  return accounts
    .map(({ publicKey, account }) => ({
      publicKey,
      owner: account.owner,
      vehicle: account.vehicle,
      sequence: toBigInt(account.sequence as BN),
      odometerM: toBigInt(account.odometerM as BN),
      litersMl: toBigInt(account.litersMl as BN),
      priceMilli: toBigInt(account.priceMilli as BN),
      totalMilli: toBigInt(account.totalMilli as BN),
      createdAt: toBigInt(account.createdAt as BN),
    }))
    .sort((a, b) => (a.sequence < b.sequence ? -1 : 1));
}

function otherEntryMetas(entries: EntryView[], target: EntryView) {
  return entries
    .filter((entry) => !entry.publicKey.equals(target.publicKey))
    .map((entry) => ({
      pubkey: entry.publicKey,
      isSigner: false,
      isWritable: false,
    }));
}

export async function updateEntry(
  provider: AnchorProvider,
  vehicleId: string,
  target: EntryView,
  entries: EntryView[],
  values: { odometerM: bigint; litersMl: bigint; priceMilli: bigint },
  programId: PublicKey = PROGRAM_ID,
): Promise<string> {
  const program = getProgram(provider, programId);
  const [vehicle] = findVehiclePda(provider.wallet.publicKey, vehicleId, programId);
  const signature = await program.methods
    .updateEntry(
      toBN(values.odometerM),
      toBN(values.litersMl),
      toBN(values.priceMilli),
    )
    .accountsStrict({
      owner: provider.wallet.publicKey,
      vehicle,
      entry: target.publicKey,
    })
    .remainingAccounts(otherEntryMetas(entries, target))
    .rpc();
  return confirm(provider, signature);
}

export async function deleteEntry(
  provider: AnchorProvider,
  vehicleId: string,
  target: EntryView,
  entries: EntryView[],
  programId: PublicKey = PROGRAM_ID,
): Promise<string> {
  const program = getProgram(provider, programId);
  const [vehicle] = findVehiclePda(provider.wallet.publicKey, vehicleId, programId);
  const signature = await program.methods
    .deleteEntry()
    .accountsStrict({
      owner: provider.wallet.publicKey,
      vehicle,
      entry: target.publicKey,
    })
    .remainingAccounts(otherEntryMetas(entries, target))
    .rpc();
  return confirm(provider, signature);
}

export function explainError(error: unknown): string {
  const candidate = error as { error?: { errorMessage?: string }; message?: string };
  return candidate?.error?.errorMessage ?? candidate?.message ?? String(error);
}
