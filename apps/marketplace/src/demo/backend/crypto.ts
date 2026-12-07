/** Demo replacement for backend/src/lib/crypto.ts (same hash format, pure JS). */
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { sha256 as nobleSha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, randomBytes } from '@noble/hashes/utils.js';

const N = 16384;
const enc = new TextEncoder();
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const derive = (pw: string, salt: Uint8Array, n: number, len: number) => scryptAsync(enc.encode(pw.normalize('NFKC')), salt, { N: n, r: 8, p: 1, dkLen: len });

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${N}$${toB64(salt)}$${toB64(await derive(pw, salt, N, 32))}`;
}

export async function verifyPassword(pw: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [alg, n, saltB64, keyB64] = stored.split('$');
  if (alg !== 'scrypt') return false;
  const key = fromB64(keyB64);
  const got = await derive(pw, fromB64(saltB64), Number(n), key.length);
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key[i] ^ got[i];
  return diff === 0 && got.length === key.length;
}

export const randomToken = (bytes = 32) => toB64(randomBytes(bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const sha256 = (s: string) => bytesToHex(nobleSha256(enc.encode(s)));
