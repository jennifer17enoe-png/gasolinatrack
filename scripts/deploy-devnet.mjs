import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const {
  Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction,
  sendAndConfirmTransaction, SYSVAR_RENT_PUBKEY, SYSVAR_CLOCK_PUBKEY,
} = require('C:/Users/jenni/OneDrive/Documentos/Proyecto predeterminado/gasolinatrack/app/node_modules/@solana/web3.js');

const ROOT = 'C:/Users/jenni/OneDrive/Documentos/Proyecto predeterminado/gasolinatrack';
const RPC = 'https://api.devnet.solana.com';
const LOADER = new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');

const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/solana/id.json'), 'utf8'))));
const program = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(ROOT, 'target/deploy/gasolinatrack-keypair.json'), 'utf8'))));
const elf = fs.readFileSync(path.join(ROOT, 'target/deploy/gasolinatrack.so'));
const buffer = process.env.BUFFER_PUBKEY
  ? { publicKey: new PublicKey(process.env.BUFFER_PUBKEY) }
  : Keypair.generate();
const [programData] = PublicKey.findProgramAddressSync([program.publicKey.toBuffer()], LOADER);
const connection = new Connection(RPC, 'confirmed');

const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };

const initIx = () => new TransactionInstruction({
  keys: [
    { pubkey: buffer.publicKey, isSigner: true, isWritable: true },
    { pubkey: payer.publicKey, isSigner: false, isWritable: false },
  ],
  programId: LOADER,
  data: u32(0),
});
const writeIx = (offset, bytes) => new TransactionInstruction({
  keys: [
    { pubkey: buffer.publicKey, isSigner: false, isWritable: true },
    { pubkey: payer.publicKey, isSigner: true, isWritable: false },
  ],
  programId: LOADER,
  data: Buffer.concat([u32(1), u32(offset), u64(bytes.length), bytes]),
});
const deployIx = () => new TransactionInstruction({
  keys: [
    { pubkey: payer.publicKey, isSigner: true, isWritable: true },
    { pubkey: programData, isSigner: false, isWritable: true },
    { pubkey: program.publicKey, isSigner: true, isWritable: true },
    { pubkey: buffer.publicKey, isSigner: false, isWritable: true },
    { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
    { pubkey: SYSVAR_CLOCK_PUBKEY, isSigner: false, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    { pubkey: payer.publicKey, isSigner: true, isWritable: false },
  ],
  programId: LOADER,
  data: Buffer.concat([u32(2), u64(elf.length + 128 - 37)]),
});

console.log('Payer:', payer.publicKey.toBase58());
console.log('Program:', program.publicKey.toBase58());
console.log('ELF bytes:', elf.length);
let balance = await connection.getBalance(payer.publicKey);
console.log('Balance:', balance / 1e9);
if (balance < 0.2e9) {
  const sig = await connection.requestAirdrop(payer.publicKey, 10e9);
  await connection.confirmTransaction(sig, 'confirmed');
  balance = await connection.getBalance(payer.publicKey);
  console.log('Airdrop confirmed, balance:', balance / 1e9);
}

if (!process.env.BUFFER_PUBKEY) {
  const bufferSpace = elf.length + 128;
  const bufferRent = await connection.getMinimumBalanceForRentExemption(bufferSpace);
  const tx1 = new Transaction().add(
    SystemProgram.createAccount({ fromPubkey: payer.publicKey, newAccountPubkey: buffer.publicKey, lamports: bufferRent, space: bufferSpace, programId: LOADER }),
    initIx(),
  );
  console.log('CREATE_BUFFER:', await sendAndConfirmTransaction(connection, tx1, [payer, buffer], { commitment: 'confirmed' }));
}

const CHUNK = 900;
const START_OFFSET = Number(process.env.START_OFFSET || 0);
for (let offset = START_OFFSET; offset < elf.length; offset += CHUNK) {
  const tx = new Transaction().add(writeIx(offset, elf.subarray(offset, offset + CHUNK)));
  const sig = await sendAndConfirmTransaction(connection, tx, [payer], { commitment: 'confirmed' });
  if (offset % (CHUNK * 20) === 0) console.log('WRITE', Math.min(offset + CHUNK, elf.length), '/', elf.length, sig.slice(0, 8));
  await new Promise((resolve) => setTimeout(resolve, 250));
}
console.log('BUFFER_COMPLETE');

const programRent = await connection.getMinimumBalanceForRentExemption(36);
const tx3 = new Transaction().add(
  SystemProgram.createAccount({ fromPubkey: payer.publicKey, newAccountPubkey: program.publicKey, lamports: programRent, space: 36, programId: LOADER }),
  deployIx(),
);
console.log('DEPLOY:', await sendAndConfirmTransaction(connection, tx3, [payer, program], { commitment: 'confirmed' }));

const info = await connection.getAccountInfo(program.publicKey, 'confirmed');
console.log('DEPLOYED_OK=' + Boolean(info?.executable), info?.owner?.toBase58());
