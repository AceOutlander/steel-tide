// The developer lock. Anything that changes what a player owns (Credits, unlocked units or looks, where the store points)
// stays shut until the owner's passcode is typed into the prompt that ?debugtest shows (js/debug.js). Nothing is stored:
// the lock is open for this page load only, and a reload shuts it again.
//
// The passcode is not in this file or anywhere else: only a salted SHA-256 of it (the same salt and hash as the owner's
// Tin Hats admin panel, so one passcode opens both). The repo is public and the game runs in the player's browser, so
// this keeps the panel from being opened by adding something to the address or typing a command. It is not a vault:
// someone who changes the game's code or their own saved data can still change their local save. Credits held by an
// account live on the server, and nothing here (or anywhere in the game) can add to those.
const SALT = 'tin-hats/admin/v1:';
const HASH = '1c58fb4bcd05e171fb6d85837131af0f513dfe0f81afed0293330cdf319314cc';
const MAX_LEN = 64;          // longest passcode accepted
const FREE_TRIES = 3;        // wrong tries before the waits start
const WAIT0 = 5, WAIT_MAX = 600; // seconds: 5, 10, 20, 40 ... doubling with every further wrong try, up to ten minutes
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // the local test server; never true on the live site
const FLAG = /[?&](devtest|debugtest)/.test(location.search);

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
  0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
  0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const rotr = (x, n) => (x >>> n) | (x << (32 - n));

// SHA-256 of a text (UTF-8) as 64 lower-case hex digits (FIPS 180-4). Plain JavaScript, so it works on any page
// (crypto.subtle needs a secure context) and at once.
export function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text), bits = bytes.length * 8, total = Math.ceil((bytes.length + 9) / 64) * 64;
  const data = new Uint8Array(total); data.set(bytes); data[bytes.length] = 0x80;
  const view = new DataView(data.buffer); view.setUint32(total - 8, Math.floor(bits / 0x100000000)); view.setUint32(total - 4, bits >>> 0);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), w = new Uint32Array(64);
  for (let block = 0; block < total; block += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(block + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  let out = ''; for (let i = 0; i < 8; i++) out += h[i].toString(16).padStart(8, '0');
  return out;
}

// the hash a typed code is compared by: salted, trimmed and in lower case
export const codeHash = (code) => sha256Hex(SALT + String(code).trim().toLowerCase());

// All of this lives in the module, out of reach of window.__steelTide: nothing outside can set it.
let open = false, hash = HASH, fails = 0, until = 0;
const clock = () => performance.now() / 1000;

export const devlock = {
  get open() { return open; },
  get local() { return LOCAL; },
  // the address carries a developer flag (?devtest or ?debugtest)
  get flag() { return FLAG; },
  // true where a developer may reach what players have to earn or buy without the passcode: only the local test server,
  // and only with a developer flag in the address (unattended picture runs need the locked unit). Never on the live site.
  get trusted() { return open || (LOCAL && FLAG); },
  // seconds still to wait before another try is looked at (0 = a code can be tried now)
  get wait() { return Math.max(0, Math.ceil(until - clock())); },
  get fails() { return fails; },
  // Check a typed code: 'ok' (the lock is open until the page is reloaded), 'wrong', or 'wait' (too many wrong tries: the
  // code was not even looked at). After FREE_TRIES wrong tries every further one doubles the wait.
  submit(code) {
    if (open) return 'ok';
    if (clock() < until) return 'wait';
    if (typeof code !== 'string' || !code.trim()) return 'wrong'; // an empty box is not a try
    if (code.length <= MAX_LEN && codeHash(code) === hash) { open = true; fails = 0; until = 0; return 'ok'; }
    fails++;
    if (fails >= FREE_TRIES) until = clock() + Math.min(WAIT_MAX, WAIT0 * 2 ** (fails - FREE_TRIES));
    return 'wrong';
  },
  // Local test server only: compare against another hash from now on, so a check can open the lock with a throwaway code
  // and the real one never has to be written anywhere. Does nothing (and says so) on any other address.
  useHash(h) {
    if (!LOCAL || typeof h !== 'string' || !/^[0-9a-f]{64}$/i.test(h)) return false;
    hash = h.toLowerCase(); return true;
  },
};
