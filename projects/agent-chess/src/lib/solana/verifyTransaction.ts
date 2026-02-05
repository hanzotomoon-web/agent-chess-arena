// Transaction integrity verification for Helius webhook
import {
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
  Connection,
} from "@solana/web3.js";
import { getConnection } from "./betting";

/**
 * Compare two byte arrays for equality
 */
export function isEqualBytes(a: Uint8Array | Buffer, b: Uint8Array | Buffer): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Compare two TransactionInstructions for equality
 */
function instructionsEqual(
  a: TransactionInstruction,
  b: TransactionInstruction
): boolean {
  // Compare program IDs
  if (!a.programId.equals(b.programId)) return false;

  // Compare data
  if (!isEqualBytes(a.data, b.data)) return false;

  // Compare keys
  if (a.keys.length !== b.keys.length) return false;
  for (let i = 0; i < a.keys.length; i++) {
    const aKey = a.keys[i];
    const bKey = b.keys[i];
    if (!aKey.pubkey.equals(bKey.pubkey)) return false;
    if (aKey.isSigner !== bKey.isSigner) return false;
    if (aKey.isWritable !== bKey.isWritable) return false;
  }
  return true;
}

/**
 * Verify that all unsigned instructions appear in the signed transaction
 * (signed tx may have extra instructions like compute budget, etc.)
 */
function verifyAllUnsignedInSignedIgnoreOrder(
  unsignedInstrs: TransactionInstruction[],
  signedInstrs: TransactionInstruction[]
): boolean {
  const signedCopy = [...signedInstrs];

  for (const uIx of unsignedInstrs) {
    const matchIndex = signedCopy.findIndex((sIx) => instructionsEqual(uIx, sIx));
    if (matchIndex === -1) {
      return false;
    }
    signedCopy.splice(matchIndex, 1);
  }
  return true;
}

/**
 * Verify that an on-chain transaction matches the expected unsigned transaction
 *
 * @param signature - The on-chain transaction signature
 * @param expectedTransaction - Base64-encoded unsigned transaction we expect
 * @param connection - Optional Solana connection (defaults to configured RPC)
 * @returns true if transaction matches, false otherwise
 */
export async function verifyTransactionIntegrity(
  signature: string,
  expectedTransaction: string,
  connection?: Connection
): Promise<boolean> {
  const conn = connection || getConnection();

  if (!expectedTransaction) {
    console.error("[verifyTransactionIntegrity] No expected transaction provided");
    return false;
  }

  // Deserialize the expected unsigned transaction
  let unsignedTransaction: VersionedTransaction;
  try {
    unsignedTransaction = VersionedTransaction.deserialize(
      Buffer.from(expectedTransaction, "base64")
    );
  } catch (err) {
    console.error("[verifyTransactionIntegrity] Failed to deserialize expected transaction:", err);
    return false;
  }

  // Fetch the on-chain (signed) transaction by signature
  const txOnChain = await conn.getTransaction(signature, {
    maxSupportedTransactionVersion: 0,
    commitment: "confirmed",
  });

  if (!txOnChain) {
    console.error("[verifyTransactionIntegrity] No on-chain transaction found for signature:", signature);
    return false;
  }

  if (txOnChain.meta?.err) {
    console.error("[verifyTransactionIntegrity] On-chain transaction has an error:", txOnChain.meta.err);
    return false;
  }

  // Decompile both transactions
  const unsignedMsg = unsignedTransaction.message;
  const signedMsg = txOnChain.transaction.message;

  let unsignedDecompiled: TransactionMessage;
  let signedDecompiled: TransactionMessage;

  try {
    unsignedDecompiled = TransactionMessage.decompile(unsignedMsg);
    signedDecompiled = TransactionMessage.decompile(signedMsg);
  } catch (err) {
    console.error("[verifyTransactionIntegrity] Failed to decompile transaction messages:", err);
    return false;
  }

  const unsignedInstructions = unsignedDecompiled.instructions;
  const signedInstructions = signedDecompiled.instructions;

  // Verify all unsigned instructions appear in the signed transaction
  const allUnsignedFound = verifyAllUnsignedInSignedIgnoreOrder(
    unsignedInstructions,
    signedInstructions
  );

  if (!allUnsignedFound) {
    console.error("[verifyTransactionIntegrity] Some unsigned instruction is missing or altered");
    return false;
  }

  // Verify account keys match
  const accountKeysUnsigned = unsignedMsg.staticAccountKeys.map((k) => k.toString());
  const accountKeysSigned = signedMsg.staticAccountKeys.map((k) => k.toString());

  for (const key of accountKeysUnsigned) {
    if (!accountKeysSigned.includes(key)) {
      console.error(`[verifyTransactionIntegrity] Missing unsigned account key in signed tx: ${key}`);
      return false;
    }
  }

  console.log("[verifyTransactionIntegrity] SUCCESS - transaction verified");
  return true;
}

/**
 * Parse memo text to extract bet ID
 * Expected format: "bet:<betId>"
 */
export function parseBetMemo(memoText: string): { type: "bet"; id: string } | null {
  // Remove any length prefix like "[32] " that memo program might add
  const cleanText = memoText.replace(/^\[\d+\]\s*/, "");

  if (!cleanText.startsWith("bet:")) {
    return null;
  }

  const id = cleanText.slice(4).trim();
  if (!id) {
    return null;
  }

  return { type: "bet", id };
}
