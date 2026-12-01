import { PublicKey } from "@solana/web3.js";

/** Program ID desplegado y verificado en Devnet (ver README §8 y Explorer). */
export const PROGRAM_ID_STRING = "7KFYu4JqXCkuLSbTi2JomA5R3CX7oExRQVAV34MtUqh2";

export const DEFAULT_RPC_URL = "https://api.devnet.solana.com";

export const PROGRAM_ID = new PublicKey(PROGRAM_ID_STRING);
