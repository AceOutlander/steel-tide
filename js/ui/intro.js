// The intro (item 11): a few short pages of the story over the live battle scene behind the menu, on the first launch of
// a save and again from the War Report. A menu screen ('intro' in js/ui/menus.js), so the battle HUD stays away and the
// menu camera keeps circling the fleet. Skip button, Esc, or a click / tap for the next page; the last page ends it.
// Text: INTRO in js/core/story.js; timings: STORY_RULES.intro (6 pages x 5.2 s = about 31 s).
// Automated checks never see it: a page with ?devtest, ?debugtest or ?auto= skips it unless ?intro=1 forces it.
import { INTRO, STORY_RULES, STORY_TEXT } from '../core/story.js';
import { save } from '../core/save.js';
import { input } from '../core/input.js';
import { NATIONS } from '../core/config.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let menus = null, timer = 0, keyOn = false;

export const intro = {
  on: false, i: 0, then: 'title', first: false,
  // the first launch of this save (and no test flag in the address), or a test that asks for it
  wanted() {
    const q = new URLSearchParams(location.search);
    if (q.get('intro') === '1') return true;
    if (q.has('devtest') || q.has('debugtest') || q.has('auto') || q.get('intro') === '0') return false;
    return !(save.data.story && save.data.story.intro);
  },
  html() {
    const p = INTRO[this.i] || INTRO[0], hint = STORY_TEXT.introHint[input.mode === 'touch' ? 'touch' : 'mouse'];
    return `<div class="screen intro" data-intro style="--fade:${STORY_RULES.intro.fade}s">
      <div class="ibar top"></div><div class="ibar bot"></div>
      <div class="ipage" id="intro-page"><div class="ikick"${p.side ? ` style="color:${NATIONS[p.side].color}"` : ''}>${esc(p.kick)}</div><p class="itext">${esc(p.text)}</p></div>
      <div class="idots">${INTRO.map((_, k) => `<i class="${k === this.i ? 'on' : k < this.i ? 'done' : ''}"></i>`).join('')}</div>
      <div class="ihint">${esc(hint)}</div>
      <button class="btn small iskip" data-introskip>${esc(STORY_TEXT.skip)}</button></div>`;
  },
  // start it: then = the screen to show afterwards; first = this is the save's first launch (the flag is set at the end)
  start(m, then = 'title', first = false) {
    menus = m; this.then = then; this.first = first; this.i = 0; this.on = true;
    if (!keyOn) { keyOn = true; addEventListener('keydown', (e) => { if (this.on && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.end(); } }, true); }
    menus.show('intro'); this.arm();
  },
  arm() { clearTimeout(timer); timer = setTimeout(() => this.next(), STORY_RULES.intro.page * 1000); },
  // the next page (a click or tap anywhere but Skip, or the page's time is up); after the last page it ends
  next() {
    if (!this.on) return;
    if (this.i >= INTRO.length - 1) { this.end(); return; }
    const pg = document.getElementById('intro-page');
    if (pg && !pg.classList.contains('out')) { pg.classList.add('out'); clearTimeout(timer); timer = setTimeout(() => this.go(this.i + 1), STORY_RULES.intro.fade * 1000); return; }
    this.go(this.i + 1);
  },
  go(i) { if (!this.on) return; this.i = Math.max(0, Math.min(INTRO.length - 1, i)); menus.show('intro'); this.arm(); },
  end() {
    if (!this.on) return;
    clearTimeout(timer); this.on = false;
    if (this.first) { save.data.story = { ...(save.data.story || {}), intro: true }; save.write(); }
    menus.show(this.then);
  },
  // the whole intro's length if nobody skips it (s)
  get length() { return INTRO.length * STORY_RULES.intro.page + (INTRO.length - 1) * STORY_RULES.intro.fade; },
};
