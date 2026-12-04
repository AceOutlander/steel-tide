// Where the game's online services live. Leave `enabled` false and `api` empty to run in local-save mode (no accounts,
// no store, no network). To switch the store on, set `api` to the deployed backend's address and `enabled` to true.
// No secret ever goes in this file: it is public.
export const STORE_CONFIG = {
  enabled: true,
  api: 'https://api.hunteracedev.com',
  // The owner's test path while the store is closed. Opening the game once with ?tester=1 in the address switches
  // accounts and the store on IN THAT BROWSER ONLY, against this fixed address (?tester=0 switches it off again and
  // puts the guest save back). It is not a way round anything: the server itself decides who may pay (in Stripe test
  // mode only the accounts on its own testers list), and what an account owns.
  testerApi: 'https://api.hunteracedev.com',
};
