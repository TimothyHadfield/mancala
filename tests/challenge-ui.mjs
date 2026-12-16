// Challenge games + game log, headless: node tests/challenge-ui.mjs <url> [shotDir]
import { check } from '../tools/challenge-check.mjs';
const noThanks = async (p) => { const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) await no.click(); };
// one tap on screen: skip any sowing, close a sheet, or play the first pit that can be played
const tap = (p) => p.evaluate(() => {
  const A = window.MancalaApp, G = A.G; if (!G || G.s.over) return true;
  const back = document.querySelector('.sheet-back [data-act=close]'); if (back) { back.click(); return false; }
  if (A.busy) { const b = document.querySelector('.board'); if (b) b.click(); return false; }
  const pit = document.querySelector('.pit.can'); if (pit) pit.click();
  return false;
});
await check({
  game: 'mancala', url: process.argv[2], out: process.argv[3],
  init: () => { try { if (!localStorage.getItem('mancala:settings')) localStorage.setItem('mancala:settings', JSON.stringify({ mode: 'computer', level: 'easy', stones: 3, speed: 'fast' })); } catch (e) {} },
  ready: async (p) => { await p.waitForTimeout(400); await noThanks(p); },
  start: async (p) => { await p.waitForTimeout(300); await noThanks(p); await p.click('[data-act="play"]'); await p.waitForTimeout(300); },
  off: (p) => p.evaluate(() => !document.querySelector('.chip') && ![...document.querySelectorAll('.pit .tag')].some((t) => t.textContent) && /numbers are off/.test((document.querySelector('.under') || {}).textContent || '')),
  move: async (p) => { for (let i = 0; i < 8; i++) { await tap(p); await p.waitForTimeout(150); } },
  resume: async () => {},
  leave: async (p) => { await p.click('#tabs [data-tab="settings"]'); await p.click('#v-settings [data-act="quit"]'); },
  home: async (p) => { await p.click('#tabs [data-tab="play"]'); await p.waitForTimeout(300); },
  lost: () => localStorage.removeItem('mancala:game'),
  finish: async (p) => { await p.click('#tabs [data-tab="play"]'); for (let i = 0; i < 1500; i++) { if (await tap(p)) return; await p.waitForTimeout(80); } },
  finishMs: 8000, need: ['n', 'k', 'l', 'v', 'o', 'sc', 'os'], x: [],
  verify: (g, p) => p.evaluate((g) => { const b = MancalaApp.G.s.b; return g.sc === b[6] && g.n === 2 && g.os[0] === b[13] && b[6] + b[13] === 36 ? true : JSON.stringify([b, g]); }, g),
});
