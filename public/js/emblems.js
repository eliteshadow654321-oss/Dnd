// A small emblem and a color for each class, drawn as line art.
const P = {
  artificer: ['#c98a3c', '<circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2"/>'],
  barbarian: ['#c4573a', '<path d="M12 3v18"/><path d="M12 5C8 3 5 4 4 8c1 4 4 5 8 3M12 5c4-2 7-1 8 3-1 4-4 5-8 3"/>'],
  bard: ['#b562a8', '<path d="M7 4c-2 6-1 12 5 14 6-2 7-8 5-14"/><path d="M7 4c3 2 7 2 10 0M10 6v11M14 6v11M12 18v3M9 21h6"/>'],
  cleric: ['#c9b458', '<circle cx="12" cy="12" r="4"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'],
  druid: ['#6c9a4c', '<path d="M5 19C4 10 9 4 20 4c0 11-6 16-15 15z"/><path d="M5 19L14 10"/>'],
  fighter: ['#8d99a6', '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M12 7v10M9 10h6"/>'],
  monk: ['#4f9fb0', '<path d="M7 12V7a1.5 1.5 0 0 1 3 0v4M10 11V5a1.5 1.5 0 0 1 3 0v6M13 11V6a1.5 1.5 0 0 1 3 0v6M16 12V9a1.5 1.5 0 0 1 3 0v5c0 4-3 7-7 7s-6-3-8-7c0-2 2-2 3-1"/>'],
  paladin: ['#d3a64b', '<path d="M12 2v14M8 6h8M9 16h6l-3 6z"/><path d="M4 9c0 4 2 6 5 7M20 9c0 4-2 6-5 7"/>'],
  ranger: ['#5f8f5a', '<path d="M6 3c9 2 13 6 15 15"/><path d="M6 3l15 15M3 21L15 9M15 9h-4M15 9v4M3 21l1-4M3 21l4-1"/>'],
  rogue: ['#8276a8', '<path d="M20 3l-9 11-2-2z"/><path d="M8 11l5 5M9 14l-5 6"/>'],
  sorcerer: ['#cf5a4a', '<path d="M12 3c1 5 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 3-6 0 2 1 3 2 3 0-4-1-6 1-9z"/>'],
  warlock: ['#8a5bb8', '<path d="M2 12c4-6 16-6 20 0-4 6-16 6-20 0z"/><circle cx="12" cy="12" r="3"/><path d="M12 2v2M12 20v2"/>'],
  wizard: ['#4c7fc4', '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1z"/><path d="M12 6v13"/>'],
};
export const classColor = (key) => P[key]?.[0] || '#a88a5a';
export const emblem = (key) => `<span class="emblem" style="--c:${classColor(key)}"><svg viewBox="0 0 24 24" aria-hidden="true">${P[key]?.[1] || '<circle cx="12" cy="12" r="7"/>'}</svg></span>`;
