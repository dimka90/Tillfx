import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Hex } from 'viem';

/**
 * Server-only secret store for ephemeral Altana session private keys (stored under gitignored .data/).
 * Never serialize or return these keys in API responses.
 */
function keyStorePath(): string {
  if (process.env.TILLFX_SESSION_KEYS_FILE) {
    return resolve(process.env.TILLFX_SESSION_KEYS_FILE);
  }
  const dataDir = process.env.TILLFX_DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH;
  if (dataDir) return resolve(dataDir, 'session-keys.json');
  return resolve(process.cwd(), '.data/session-keys.json');
}

function readAll(): Record<string, Hex> {
  try {
    return JSON.parse(readFileSync(/*turbopackIgnore: true*/ keyStorePath(), 'utf8')) as Record<string, Hex>;
  } catch {
    return {};
  }
}

export function saveSessionPrivateKey(sessionId: string, privateKey: Hex): void {
  const path = keyStorePath();
  mkdirSync(dirname(path), { recursive: true });
  const map = readAll();
  map[sessionId] = privateKey;
  writeFileSync(path, JSON.stringify(map, null, 2), { encoding: 'utf8', mode: 0o600 });
  try {
    chmodSync(path, 0o600);
  } catch {
    // Ignore on filesystems that do not support chmod
  }
}

export function loadSessionPrivateKey(sessionId: string): Hex | null {
  return readAll()[sessionId] ?? null;
}

export function deleteSessionPrivateKey(sessionId: string): void {
  const path = keyStorePath();
  const map = readAll();
  if (!(sessionId in map)) return;
  delete map[sessionId];
  writeFileSync(path, JSON.stringify(map, null, 2), { encoding: 'utf8', mode: 0o600 });
}
