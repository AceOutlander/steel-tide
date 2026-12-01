// Names a player types: the callsign and the custom names of ships, submarines and aircraft. This file is the rules a
// name has to meet and the offensive-word filter. It imports nothing, so a server can run the very same file on a name
// before it accepts it (the game's own check can be skipped by anyone who edits the page; only the server's counts).
// js/core/names.js keeps the names in the save; js/core/report.js is the "Report name" side.

// ---- config: the rules of a name -----------------------------------------------------------------------------------------------
// min / max: how many characters (counted after tidying: no spaces at either end, runs of spaces made one).
// chars: what a name may be made of: letters A to Z in either case, digits, space, underscore and hyphen.
export const NAME_RULES = { min: 3, max: 16, chars: /^[A-Za-z0-9 _-]+$/ };

// What the player is told. The filter never says which word it found.
export const NAME_REASONS = {
  empty: 'Type a name first.',
  short: `Too short: a name needs at least ${NAME_RULES.min} characters.`,
  long: `Too long: a name can have at most ${NAME_RULES.max} characters.`,
  chars: 'Only letters, numbers, spaces, _ and - can be used.',
  letters: 'A name needs at least one letter.',
  word: 'That name is not allowed. Please choose another.',
  reserved: 'That name is kept for the game itself. Please choose another.',
};

// ---- config: the word list ------------------------------------------------------------------------------------------------------
// ANYWHERE: refused wherever it turns up in the name, even inside a longer word and across spaces ("f u c k").
// WHOLE: refused only as a word of its own (or with a plural s), because it is also the inside of ordinary words:
//   "torpedo", "cockpit", "sextant", "canal", "grape", "saltwater", "Titan", "raccoon".
// Before the test the name is made lower case, common digit swaps are turned back into letters (SWAPS), and a letter typed
// several times over counts as typed once ("fuuuck"); a word with a double letter still needs two ("ass" is not "as").
// Keep the list short and plain: it is here to stop the obvious, not to win an argument with someone determined.
const ANYWHERE = [
  'fuck', 'fuk', 'fck', 'fuq', 'phuck', 'fvck', 'shit', 'shyt', 'bitch', 'biatch', 'cunt', 'kunt', 'asshole', 'arsehole', 'bastard',
  'dickhead', 'cocksuck', 'whore', 'slut', 'pussy', 'penis', 'vagina', 'porn', 'dildo', 'blowjob', 'handjob', 'jizz', 'wanker',
  'piss', 'bollock', 'hentai', 'rapist', 'molest', 'pedophil', 'paedo', 'nigg', 'faggot', 'retard', 'tranny', 'wetback',
  'beaner', 'nazi', 'hitler', 'killyourself',
];
const WHOLE = [
  'ass', 'azz', 'arse', 'cock', 'dick', 'dik', 'prick', 'twat', 'tit', 'boob', 'cum', 'sex', 'sexy', 'anal', 'anus', 'clit', 'milf',
  'horny', 'rape', 'raper', 'pedo', 'fag', 'dyke', 'homo', 'lesbo', 'kike', 'spic', 'chink', 'coon', 'gook', 'paki', 'spaz',
  'kkk', 'kys', 'wank',
];
// Names nobody may take: they would read as the game or its staff speaking. Tested on the whole name with spaces removed.
const RESERVED = ['admin', 'administrator', 'moderator', 'mod', 'developer', 'dev', 'staff', 'system', 'server', 'support', 'official', 'steeltide', 'hunteracedev', 'hunterace', 'aceoutlander', 'you'];
// digit for letter. 1 is tried both as i and as l.
const SWAPS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' };

// ---- the filter -----------------------------------------------------------------------------------------------------------------
// one pattern per word: every letter may be repeated, and a double letter in the word needs at least two
const pattern = (word) => word.replace(/(.)\1*/g, (run, c) => `${c}{${run.length},}`);
const RE_ANY = new RegExp(ANYWHERE.map(pattern).join('|'));
const RE_WHOLE = new RegExp(`^(?:${WHOLE.map(pattern).join('|')})(?:s|es)?$`);
const swap = (s, one) => s.replace(/[0-9]/g, (d) => (d === '1' ? one : SWAPS[d] || d));

/** A name as it is kept: no spaces at the ends, runs of spaces made one. */
export function tidyName(text) { return String(text == null ? '' : text).replace(/\s+/g, ' ').trim(); }

/** true if the (tidied) name holds a word from the list */
function offensive(name) {
  const low = name.toLowerCase();
  // the words of the name as typed: split at spaces, _ and -, at a change between letters and digits, and at a capital
  // inside a word ("BigAss", "ass69")
  const typed = name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/).filter(Boolean);
  for (const one of ['i', 'l']) {
    const s = swap(low, one), words = s.split(/[ _-]+/).filter(Boolean), all = words.join('');
    if (RE_ANY.test(all)) return true;                       // anywhere, across spaces too
    if (RE_WHOLE.test(all)) return true;                     // "a s s", "a_s_s"
    for (const w of words) if (RE_WHOLE.test(w)) return true;
  }
  for (const w of typed) if (RE_WHOLE.test(w)) return true;
  return false;
}

/**
 * May this be a callsign or a unit name? Returns { ok, reason, code, name }:
 *   ok      true or false
 *   reason  '' when ok, otherwise a sentence for the player (NAME_REASONS)
 *   code    '' when ok, otherwise 'empty' | 'short' | 'long' | 'chars' | 'letters' | 'word' | 'reserved'
 *   name    the tidied name (what to store when ok)
 */
export function checkName(text) {
  const name = tidyName(text), no = (code) => ({ ok: false, reason: NAME_REASONS[code], code, name });
  if (!name) return no('empty');
  if (!NAME_RULES.chars.test(name)) return no('chars');
  if (name.length < NAME_RULES.min) return no('short');
  if (name.length > NAME_RULES.max) return no('long');
  if (!/[A-Za-z]/.test(name)) return no('letters');
  if (RESERVED.includes(name.toLowerCase().replace(/[ _-]+/g, ''))) return no('reserved');
  if (offensive(name)) return no('word');
  return { ok: true, reason: '', code: '', name };
}
