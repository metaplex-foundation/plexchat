// Sign-In With Solana (SIWS) helpers for PlexChat.
//
// The agent server builds the canonical message and stores its bytes in the
// pending-nonce record. The chat UI reconstructs the same canonical message
// from the `auth_challenge` fields and asks the wallet to sign those bytes.
// On `auth_response` the server verifies the signature against the
// reconstructed canonical bytes — so any whitespace or formatting drift
// between client and server breaks verification. Both sides MUST share this
// builder; do not reimplement it.

import nacl from 'tweetnacl';
import bs58 from 'bs58';

import type { SiwsNetwork } from './protocol.js';

export interface SiwsParams {
  agentName: string;
  agentAsset: string | null;
  network: SiwsNetwork;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
}

export function buildSiwsMessage(p: SiwsParams): string {
  return [
    `Sign in to ${p.agentName}`,
    '',
    `Agent: ${p.agentAsset ?? 'unregistered'}`,
    `Network: ${p.network}`,
    `Nonce: ${p.nonce}`,
    `Issued: ${p.issuedAt}`,
    `Expires: ${p.expiresAt}`,
  ].join('\n');
}

export interface VerifySiwsParams {
  message: string;
  signatureBase58: string;
  publicKeyBase58: string;
}

/**
 * Verify a base58-encoded Ed25519 signature over a canonical SIWS message.
 * Returns false on any decode/length/verify failure — never throws — so
 * callers can treat any falsy return as a flat "invalid".
 */
export function verifySiwsSignature(p: VerifySiwsParams): boolean {
  let sig: Uint8Array;
  let pk: Uint8Array;
  try {
    sig = bs58.decode(p.signatureBase58);
    pk = bs58.decode(p.publicKeyBase58);
  } catch {
    return false;
  }
  if (sig.length !== 64 || pk.length !== 32) return false;
  const msgBytes = new TextEncoder().encode(p.message);
  try {
    return nacl.sign.detached.verify(msgBytes, sig, pk);
  } catch {
    return false;
  }
}
