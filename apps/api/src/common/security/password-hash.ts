import { hash, type Options } from '@node-rs/argon2';

/**
 * Argon2id with the OWASP minimum (SECURITY_GUIDELINES.md §3). The parameters are stored
 * in the PHC string, so they can be raised later with rehash-on-login.
 */
export const ARGON2_OPTIONS: Options = {
  // Algorithm.Argon2id; the package exports a const enum, which isolatedModules cannot read.
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}
