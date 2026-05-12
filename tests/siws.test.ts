import { describe, expect, it } from 'vitest';
import nacl from 'tweetnacl';
import bs58 from 'bs58';

import { buildSiwsMessage, verifySiwsSignature } from '../src/siws.js';

describe('buildSiwsMessage', () => {
  it('produces the canonical message for a fully populated input', () => {
    const message = buildSiwsMessage({
      agentName: 'TestBot',
      agentAsset: 'AsSeT1111111111111111111111111111111111111',
      network: 'solana-mainnet',
      nonce: 'NONCEnonce',
      issuedAt: '2026-05-12T12:00:00.000Z',
      expiresAt: '2026-05-12T12:05:00.000Z',
    });

    expect(message).toBe(
      [
        'Sign in to TestBot',
        '',
        'Agent: AsSeT1111111111111111111111111111111111111',
        'Network: solana-mainnet',
        'Nonce: NONCEnonce',
        'Issued: 2026-05-12T12:00:00.000Z',
        'Expires: 2026-05-12T12:05:00.000Z',
      ].join('\n'),
    );
  });

  it('falls back to "unregistered" when agentAsset is null', () => {
    const message = buildSiwsMessage({
      agentName: 'TestBot',
      agentAsset: null,
      network: 'solana-devnet',
      nonce: 'n',
      issuedAt: '2026-05-12T12:00:00.000Z',
      expiresAt: '2026-05-12T12:05:00.000Z',
    });

    expect(message).toBe(
      [
        'Sign in to TestBot',
        '',
        'Agent: unregistered',
        'Network: solana-devnet',
        'Nonce: n',
        'Issued: 2026-05-12T12:00:00.000Z',
        'Expires: 2026-05-12T12:05:00.000Z',
      ].join('\n'),
    );
  });

  it('joins fields with LF only (no CRLF) and emits exactly 7 lines', () => {
    const message = buildSiwsMessage({
      agentName: 'X',
      agentAsset: null,
      network: 'solana-mainnet',
      nonce: 'n',
      issuedAt: 'i',
      expiresAt: 'e',
    });
    expect(message).not.toContain('\r');
    expect(message.split('\n')).toHaveLength(7);
  });
});

describe('verifySiwsSignature', () => {
  function freshKeypair() {
    const kp = nacl.sign.keyPair();
    return {
      publicKeyBase58: bs58.encode(kp.publicKey),
      secretKey: kp.secretKey,
    };
  }

  function signMessage(msg: string, secretKey: Uint8Array): string {
    const bytes = new TextEncoder().encode(msg);
    return bs58.encode(nacl.sign.detached(bytes, secretKey));
  }

  const message = buildSiwsMessage({
    agentName: 'TestBot',
    agentAsset: null,
    network: 'solana-mainnet',
    nonce: 'nonce-123',
    issuedAt: '2026-05-12T12:00:00.000Z',
    expiresAt: '2026-05-12T12:05:00.000Z',
  });

  it('accepts a valid signature (sign-then-verify round-trip)', () => {
    const { publicKeyBase58, secretKey } = freshKeypair();
    const signatureBase58 = signMessage(message, secretKey);
    expect(
      verifySiwsSignature({ message, signatureBase58, publicKeyBase58 }),
    ).toBe(true);
  });

  // --- Negative paths: each one must return false WITHOUT throwing ---

  it('returns false for a non-base58 signature string', () => {
    const { publicKeyBase58 } = freshKeypair();
    const params = { message, signatureBase58: 'not!base58!', publicKeyBase58 };
    expect(() => verifySiwsSignature(params)).not.toThrow();
    expect(verifySiwsSignature(params)).toBe(false);
  });

  it('returns false for a non-base58 pubkey string', () => {
    const { secretKey } = freshKeypair();
    const params = {
      message,
      signatureBase58: signMessage(message, secretKey),
      publicKeyBase58: '0OIl!!',
    };
    expect(() => verifySiwsSignature(params)).not.toThrow();
    expect(verifySiwsSignature(params)).toBe(false);
  });

  it('returns false for a signature of the wrong length (63 bytes)', () => {
    const { publicKeyBase58 } = freshKeypair();
    const params = {
      message,
      signatureBase58: bs58.encode(new Uint8Array(63)),
      publicKeyBase58,
    };
    expect(() => verifySiwsSignature(params)).not.toThrow();
    expect(verifySiwsSignature(params)).toBe(false);
  });

  it('returns false for a pubkey of the wrong length (31 bytes)', () => {
    const { secretKey } = freshKeypair();
    const params = {
      message,
      signatureBase58: signMessage(message, secretKey),
      publicKeyBase58: bs58.encode(new Uint8Array(31)),
    };
    expect(() => verifySiwsSignature(params)).not.toThrow();
    expect(verifySiwsSignature(params)).toBe(false);
  });

  it('returns false when the signature was made over a different message', () => {
    const { publicKeyBase58, secretKey } = freshKeypair();
    const params = {
      message,
      signatureBase58: signMessage(message + 'tampered', secretKey),
      publicKeyBase58,
    };
    expect(() => verifySiwsSignature(params)).not.toThrow();
    expect(verifySiwsSignature(params)).toBe(false);
  });

  it('returns false when the signature was made by a different key', () => {
    const a = freshKeypair();
    const b = freshKeypair();
    const params = {
      message,
      signatureBase58: signMessage(message, a.secretKey),
      publicKeyBase58: b.publicKeyBase58,
    };
    expect(() => verifySiwsSignature(params)).not.toThrow();
    expect(verifySiwsSignature(params)).toBe(false);
  });
});
