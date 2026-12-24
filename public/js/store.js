// Tiny shared state + event bus for the client.
const listeners = new Map();

export const store = {
  code: null,
  isGM: false,
  playerId: null,
  tableName: '',
  players: {},
  scenes: {},
  sceneOrder: [],
  activeScene: null,
  viewScene: null, // what this user is looking at (the GM can prep another scene)
  chat: [],
  initiative: { entries: [], turn: 0, round: 1, active: false },
  selected: null, // token id
  group: new Set(), // token ids, when several are picked at once (includes the selected one)
  ai: { enemies: false, party: false, claude: false, solo: false },
  notes: '',
  handouts: [],
  journal: '', // my private notes
  partyNotes: '',
  partyNotesBy: '',
  encounters: [], // GM's saved encounters
  recap: {}, // GM: { auto, ai }
  library: [], // add-on packs and books: summaries only
  session: null,
  targeting: null, // { attackerId, attackIndex, range }
  tool: 'select',
  template: 'circle', // spell area shape
  drawColor: null,
  fogBrush: { reveal: true, size: 3, shape: 'brush' }, // shape: brush, rect or poly
  fogPreview: false, // GM: see the map the way players do
  voice: { on: false, roster: [], speaking: new Set() },
  build: { terrain: 1, brush: 1, prop: 'tree', mode: 'paint' },
};

export function on(evt, fn) {
  if (!listeners.has(evt)) listeners.set(evt, new Set());
  listeners.get(evt).add(fn);
  return () => listeners.get(evt).delete(fn);
}

export function emit(evt, payload) {
  for (const fn of listeners.get(evt) || []) fn(payload);
}

export function currentScene() {
  return store.scenes[store.viewScene];
}

export function canControl(token) {
  return !!token && (store.isGM || token.owner === store.playerId);
}

/** Every token picked right now that you're allowed to move. */
export function pickedTokens() {
  const s = currentScene();
  const ids = store.group.size ? [...store.group] : [store.selected];
  return ids.map((id) => s?.tokens[id]).filter(canControl);
}

export function myTokens() {
  const s = store.scenes[store.activeScene];
  return s ? Object.values(s.tokens).filter((t) => t.owner === store.playerId) : [];
}
