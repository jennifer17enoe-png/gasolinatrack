import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import { Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { expect } from "chai";
import idl from "../src/idl/gasolinatrack.json";
import type { Gasolinatrack } from "../src/idl/gasolinatrack";
import {
  createVehicle,
  deleteEntry,
  fetchEntries,
  fetchVehicle,
  registerEntry,
  updateEntry,
} from "../src/client/gasolinatrack";
import { findVehiclePda } from "../src/client/pdas";

describe("GasolinaTrack", () => {
  const provider = AnchorProvider.env();
  const programId = new PublicKey((idl as unknown as { address: string }).address);
  const program = new Program(idl as unknown as Gasolinatrack, provider);
  const owner = provider.wallet.publicKey;
  const foreign = Keypair.generate();
  // ID único por ejecución: permite repetir la suite sin encontrar cuentas previas.
  const runId = Date.now().toString(36).toUpperCase().slice(-8);
  const vehicleId = `TEST-${runId}`;

  async function expectError(promise: Promise<unknown>, code: string) {
    try {
      await promise;
      expect.fail(`Se esperaba el error ${code}`);
    } catch (error) {
      const candidate = error as {
        error?: { errorCode?: { code?: string }; errorMessage?: string };
        message?: string;
      };
      const actual =
        candidate.error?.errorCode?.code ??
        candidate.error?.errorMessage ??
        candidate.message ??
        "";
      expect(actual, `se esperaba ${code}`).to.include(code);
    }
  }

  before(async () => {
    // En un validador local el faucet da SOL; en Devnet puede estar cerrado.
    // La wallet del provider necesita fondos para pagar las transacciones.
    if ((await provider.connection.getBalance(owner)) < LAMPORTS_PER_SOL) {
      try {
        const sig = await provider.connection.requestAirdrop(
          owner,
          2 * LAMPORTS_PER_SOL,
        );
        await provider.connection.confirmTransaction(sig, "confirmed");
      } catch (error) {
        console.warn("No se pudo financiar la wallet del provider:", String(error));
      }
    }
    // La wallet ajena necesita existir y tener SOL para que el programa evalúe
    // sus cuentas; en Devnet el faucet está cerrado, así que la financiamos
    // desde el provider en lugar de pedir un airdrop.
    const payer = (provider.wallet as anchor.Wallet & { payer: Keypair }).payer;
    const transfer = anchor.web3.SystemProgram.transfer({
      fromPubkey: owner,
      toPubkey: foreign.publicKey,
      lamports: LAMPORTS_PER_SOL / 5,
    });
    await provider.sendAndConfirm(
      new anchor.web3.Transaction().add(transfer),
      [payer],
    );
    await createVehicle(provider, vehicleId, programId);
  });

  it("1. crea el perfil del vehículo con propietario y PDA correctos", async () => {
    const vehicle = await fetchVehicle(provider, vehicleId, programId);
    expect(vehicle).to.not.equal(null);
    expect(vehicle!.owner.equals(owner)).to.equal(true);
    expect(vehicle!.vehicleId).to.equal(vehicleId);
    expect(vehicle!.latestOdometerM).to.equal(0n);
    const [pda] = findVehiclePda(owner, vehicleId, programId);
    expect(vehicle!.publicKey.equals(pda)).to.equal(true);
  });

  it("2. registra una carga y calcula el importe en el programa", async () => {
    await registerEntry(provider, vehicleId, 120_000n, 40_000n, 1_500n, programId);
    const entries = await fetchEntries(provider, vehicleId, programId);
    expect(entries.length).to.equal(1);
    expect(entries[0].totalMilli).to.equal(60_000n);
    const vehicle = await fetchVehicle(provider, vehicleId, programId);
    expect(vehicle!.latestOdometerM).to.equal(120_000n);
  });

  it("3. consulta únicamente las cargas del vehículo indicado", async () => {
    await createVehicle(provider, `OTRO-${runId}`, programId);
    const entries = await fetchEntries(provider, vehicleId, programId);
    expect(entries.length).to.equal(1);
    expect(entries[0].owner.equals(owner)).to.equal(true);
  });

  it("4. modifica una carga y recalcula el importe", async () => {
    const entries = await fetchEntries(provider, vehicleId, programId);
    await updateEntry(
      provider,
      vehicleId,
      entries[0],
      entries,
      { odometerM: 121_000n, litersMl: 41_000n, priceMilli: 1_600n },
      programId,
    );
    const updated = await fetchEntries(provider, vehicleId, programId);
    expect(updated[0].totalMilli).to.equal(65_600n);
    expect(updated[0].odometerM).to.equal(121_000n);
    const vehicle = await fetchVehicle(provider, vehicleId, programId);
    expect(vehicle!.latestOdometerM).to.equal(121_000n);
  });

  it("5. rechaza litros iguales o inferiores a cero", async () => {
    await expectError(
      registerEntry(provider, vehicleId, 130_000n, 0n, 1_500n, programId),
      "InvalidLiters",
    );
  });

  it("6. rechaza kilometraje inválido", async () => {
    await expectError(
      registerEntry(provider, vehicleId, 121_000n, 10_000n, 1_500n, programId),
      "InvalidOdometer",
    );
    await expectError(
      registerEntry(provider, vehicleId, 0n, 10_000n, 1_500n, programId),
      "InvalidOdometer",
    );
  });

  it("7. rechaza operaciones de una wallet ajena", async () => {
    const foreignProvider = new AnchorProvider(
      provider.connection,
      new anchor.Wallet(foreign),
      { ...provider.opts },
    );
    const foreignProgram = new Program(idl as unknown as Gasolinatrack, foreignProvider);
    const [vehiclePda] = findVehiclePda(owner, vehicleId, programId);
    const [foreignVehiclePda] = findVehiclePda(
      foreign.publicKey,
      vehicleId,
      programId,
    );
    const [foreignEntryPda] = PublicKey.findProgramAddressSync(
      [
        Buffer.from("fuel"),
        foreign.publicKey.toBuffer(),
        Buffer.from(vehicleId),
        new BN(0).toArrayLike(Buffer, "le", 8),
      ],
      programId,
    );

    await expectError(
      foreignProgram.methods
        .registerEntry(new BN(200_000), new BN(10_000), new BN(1_500))
        .accountsStrict({
          owner: foreign.publicKey,
          vehicle: vehiclePda,
          entry: foreignEntryPda,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .rpc(),
      "ConstraintSeeds",
    );

    const entries = await fetchEntries(provider, vehicleId, programId);
    await expectError(
      foreignProgram.methods
        .updateEntry(new BN(200_000), new BN(10_000), new BN(1_500))
        .accountsStrict({
          owner: foreign.publicKey,
          vehicle: vehiclePda,
          entry: entries[0].publicKey,
        })
        .rpc(),
      "ConstraintSeeds",
    );
    expect(foreignVehiclePda.equals(vehiclePda)).to.equal(false);
  });

  it("8. rechaza la eliminación de una carga que no es la más reciente", async () => {
    await registerEntry(provider, vehicleId, 130_000n, 10_000n, 1_700n, programId);
    const entries = await fetchEntries(provider, vehicleId, programId);
    expect(entries.length).to.equal(2);
    await expectError(
      deleteEntry(provider, vehicleId, entries[0], entries, programId),
      "EntryNotLatest",
    );
  });

  it("9. elimina la carga más reciente y devuelve el alquiler", async () => {
    const before = await provider.connection.getBalance(owner);
    const entries = await fetchEntries(provider, vehicleId, programId);
    await deleteEntry(provider, vehicleId, entries[1], entries, programId);
    const after = await provider.connection.getBalance(owner);
    expect(after).to.be.greaterThan(before);
    const remaining = await fetchEntries(provider, vehicleId, programId);
    expect(remaining.length).to.equal(1);
  });

  it("10. actualiza el kilometraje del vehículo tras la eliminación", async () => {
    const vehicle = await fetchVehicle(provider, vehicleId, programId);
    expect(vehicle!.latestOdometerM).to.equal(121_000n);
    expect(vehicle!.activeEntries).to.equal(1n);
  });

  it("extra: rechaza modificar una carga rompiendo el orden cronológico", async () => {
    await registerEntry(provider, vehicleId, 140_000n, 12_000n, 1_800n, programId);
    const entries = await fetchEntries(provider, vehicleId, programId);
    await expectError(
      updateEntry(
        provider,
        vehicleId,
        entries[0],
        entries,
        { odometerM: 150_000n, litersMl: 12_000n, priceMilli: 1_800n },
        programId,
      ),
      "ChronologyViolation",
    );
  });

  it("extra: rechaza identificador de vehículo vacío", async () => {
    await expectError(
      createVehicle(provider, "   ", programId),
      "EmptyVehicleId",
    );
  });
});
