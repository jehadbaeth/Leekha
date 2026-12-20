import { clearAdminToken } from './net/admin';
import { clearSession } from './net/session';
import { isNative, saveAuthToken, SERVER_OVERRIDE_KEY } from './native';

/**
 * Changing which backend the native apps talk to, gated behind a secret token.
 *
 * Why a gate at all: an app that anyone can repoint is an app a stranger can
 * talk a player into repointing at a server that collects their password. So
 * the server field stays locked until the switch token is entered.
 *
 * Why the check is local: the build only carries the SHA-256 of the token
 * (apps/mobile/scripts/build-web.mjs hashes it, the raw token never enters the
 * bundle). Shipping that hash is safe as long as the token itself is long and
 * random, because then guessing it from the hash is hopeless. Checking on the
 * device rather than asking the default server also means the switch still
 * works when the default server is down, which is exactly when you need it.
 *
 * What this does not protect against: someone with a debugger attached to
 * their own phone can write localStorage directly. That only hurts themselves.
 */

const TOKEN_HASH = (import.meta.env.VITE_SERVER_SWITCH_TOKEN_SHA256 ?? '').trim().toLowerCase();

/** Unlocked state lives in memory only: every app launch starts locked again. */
let unlocked = false;

/** True when this is a native build that was given a switch token hash. */
export function serverSwitchAvailable(): boolean {
  return isNative() && /^[0-9a-f]{64}$/.test(TOKEN_HASH);
}

export function serverSwitchUnlocked(): boolean {
  return unlocked;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Checks the entered token against the built-in hash; unlocks on a match. */
export async function unlockServerSwitch(token: string): Promise<boolean> {
  if (!serverSwitchAvailable()) return false;
  const candidate = await sha256Hex(token.trim());
  let diff = candidate.length ^ TOKEN_HASH.length;
  for (let i = 0; i < Math.min(candidate.length, TOKEN_HASH.length); i++) {
    diff |= candidate.charCodeAt(i) ^ TOKEN_HASH.charCodeAt(i);
  }
  unlocked = diff === 0;
  return unlocked;
}

/**
 * Normalises a typed server address to an origin plus optional path, or null if
 * it is not usable. HTTPS only: the webview serves the app from https://localhost
 * (or capacitor://localhost), so a plain-HTTP backend is blocked as mixed content
 * anyway, and silently failing to connect is worse than refusing up front.
 */
export function normalizeServerUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

/**
 * Confirms something that looks like a Leekha server answers at `url`:
 * /api/me answers 200 when signed in and 401 otherwise, and anything else
 * (a 404 from some other site, a network error) means wrong address.
 */
export async function probeServer(url: string): Promise<boolean> {
  // A manual timer rather than AbortSignal.timeout, which iOS only has from 16.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${url}/api/me`, { signal: controller.signal });
    return res.status === 200 || res.status === 401;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Everything tied to the old server is dropped before switching: the account
 * bearer token in particular must never be sent to a different server, and the
 * room seat token and admin token mean nothing there. Then the app reloads,
 * because SERVER_URL is read once at startup.
 */
function forgetServerState(): void {
  saveAuthToken(null);
  clearSession();
  clearAdminToken();
}

/** Points the app at `url`. Requires a prior successful unlockServerSwitch. */
export function switchServer(url: string): void {
  if (!unlocked) throw new Error('Server switch is locked');
  const normalized = normalizeServerUrl(url);
  if (!normalized) throw new Error('Invalid server address');
  forgetServerState();
  localStorage.setItem(SERVER_OVERRIDE_KEY, normalized);
  window.location.reload();
}

/**
 * Goes back to the server baked into the build. Deliberately needs no token:
 * returning to the official server is always safe, and it is the escape hatch
 * for someone who was talked into switching.
 */
export function resetServer(): void {
  forgetServerState();
  localStorage.removeItem(SERVER_OVERRIDE_KEY);
  window.location.reload();
}
