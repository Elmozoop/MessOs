import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const KEY_LENGTH = 64;
// No 0/O or 1/I, so codes survive being read aloud or copied off a notice board.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split(':');
  const actual = await derive(password, Buffer.from(salt, 'hex'));
  return timingSafeEqual(actual, Buffer.from(key, 'hex'));
}

export const newToken = () => randomBytes(32).toString('base64url');

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function newCode(length = 8): string {
  return Array.from(randomBytes(length), byte => CODE_ALPHABET[byte % 32]).join('');
}

/** Slows password guessing: after `limit` failures an account waits out the window. */
export class LoginThrottle {
  private failures = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private limit = 10,
    private windowMs = 15 * 60_000
  ) {}

  isBlocked(key: string, now: number): boolean {
    const entry = this.failures.get(key);
    return !!entry && entry.resetAt > now && entry.count >= this.limit;
  }

  fail(key: string, now: number): void {
    if (this.failures.size > 10_000) {
      for (const [k, entry] of this.failures) if (entry.resetAt <= now) this.failures.delete(k);
    }
    const entry = this.failures.get(key);
    if (entry && entry.resetAt > now) entry.count += 1;
    else this.failures.set(key, { count: 1, resetAt: now + this.windowMs });
  }

  clear(key: string): void {
    this.failures.delete(key);
  }
}
