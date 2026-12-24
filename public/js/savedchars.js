import { exportCharacter } from './shared/sheetimport.js';

// Characters made from the main menu, kept in this browser so they can be brought to any table.
const KEY = 'emberhold:characters';

export function savedChars() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveChar(data) {
  const list = savedChars();
  const id = data.savedId || (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
  const entry = { ...data, savedId: id, savedAt: Date.now() };
  const i = list.findIndex((c) => c.savedId === id);
  if (i >= 0) list[i] = entry;
  else list.unshift(entry);
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, 40)));
  return entry;
}

export function removeChar(id) {
  localStorage.setItem(KEY, JSON.stringify(savedChars().filter((c) => c.savedId !== id)));
}

/** "Level 3 High Elf Wizard" style summary line. */
export function charSummary(c) {
  const s = c.sheet || {};
  return [s.level ? `Level ${s.level}` : '', s.race || s.ancestry || '', s.class || s.cls || '', s.subclass ? `(${s.subclass})` : ''].filter(Boolean).join(' ');
}

/** The token data to put on a map: without the browser-only fields. */
export function charToken(c) {
  const { savedId, savedAt, id, x, y, owner, portrait, build, ...rest } = c;
  return rest;
}

export function downloadChar(c) {
  const token = charToken(c);
  const blob = new Blob([JSON.stringify({ ...exportCharacter(token), ...(c.portrait ? { portrait: c.portrait } : {}) }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(c.name || 'character').replace(/[^\w\- ]+/g, '').trim() || 'character'}.emberhold.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const PICTURE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
/** The picture inside a downloaded character file, if it has a safe one. */
export function portraitIn(text) {
  try {
    const p = JSON.parse(text).portrait;
    return typeof p === 'string' && p.length < 300_000 && PICTURE.test(p) ? p : '';
  } catch {
    return '';
  }
}
export const portraitFile = async (c) => (c.portrait ? new File([await (await fetch(c.portrait)).blob()], 'portrait.jpg', { type: 'image/jpeg' }) : null);
