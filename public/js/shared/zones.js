// Zones: an area the GM draws that fills itself with wandering, talking NPCs.
// The NPCs roam inside their zone and never leave it.
import { npc, rumor } from './tables.js';
import { WALL } from './map.js';

export const ZONE_SHAPES = ['rect', 'circle', 'lasso'];

export const ZONE_THEMES = {
  townsfolk: {
    label: 'Townsfolk', color: '#c9a66b',
    jobs: ['baker', 'washerwoman', 'cobbler', 'town crier', 'farmer in for the day', 'street sweeper', 'flower seller', 'retired soldier', 'apprentice scribe', 'lamplighter'],
    barks: ['Lovely day, isn’t it?', 'Mind the puddle, friend.', 'Have you heard? The mill burned down again.', 'Fresh bread! Well… yesterday’s bread.', 'Adventurers, eh? Don’t break anything.', 'My cousin saw a ghost by the well, you know.', 'Taxes are up again.', 'Watch your purse around here.'],
  },
  market: {
    label: 'Market', color: '#e0a34a',
    jobs: ['spice merchant', 'fishmonger', 'potion peddler', 'rug seller', 'fruit vendor', 'trinket dealer', 'butcher', 'cloth merchant', 'pickpocket pretending to shop', 'tinker'],
    barks: ['Finest wares in the city!', 'Two for a silver, today only!', 'You look like someone who needs a lucky charm.', 'Fresh from the coast this morning!', 'No haggling! …Fine, a little haggling.', 'Don’t touch what you can’t afford.', 'Special price, just for you.'],
  },
  tavern: {
    label: 'Tavern crowd', color: '#b87a4a',
    jobs: ['barmaid', 'drunk sailor', 'traveling bard', 'card shark', 'mercenary between jobs', 'tired farmer', 'nervous young noble', 'old storyteller', 'arm-wrestling champion', 'hooded stranger'],
    barks: ['Another round over here!', 'I could tell you a story, for a drink.', 'Hey! That’s my seat.', 'You want to arm-wrestle? Ha!', 'Heard there’s treasure in the old crypt.', '*hiccup* …Where was I?', 'Keep your voice down, people are listening.'],
  },
  guards: {
    label: 'Guards', color: '#5b7fa8',
    jobs: ['gate guard', 'watch sergeant', 'bored patrolman', 'new recruit', 'veteran guard', 'crossbow sentry'],
    barks: ['Move along.', 'No weapons drawn inside the walls.', 'Papers, please.', 'Keep out of trouble, citizen.', 'Quiet night. Too quiet.', 'I used to be an adventurer like you.', 'Halt! …Oh, carry on.'],
  },
  temple: {
    label: 'Temple', color: '#d8d0a8',
    jobs: ['acolyte', 'pilgrim', 'temple guardian', 'healer', 'grieving widow', 'wandering monk', 'beggar on the steps'],
    barks: ['May the light keep you.', 'Have you come to pray, or to ask for healing?', 'Speak softly in this holy place.', 'A coin for the poor?', 'The gods are watching, friend.', 'I walked here from the far mountains.'],
  },
  camp: {
    label: 'Camp', color: '#8a9a5b',
    jobs: ['scout', 'cook', 'quartermaster', 'wounded mercenary', 'camp follower', 'hunter', 'sentry'],
    barks: ['Stew’s almost ready.', 'Keep the fire low, we don’t want company.', 'Wolves were howling all night.', 'Who goes there? Oh, it’s you.', 'Pass the salt, would you?', 'My feet are killing me.'],
  },
  cultists: {
    label: 'Shady folk', color: '#7a4a8a',
    jobs: ['hooded cultist', 'smuggler', 'informant', 'fence', 'nervous lookout', 'masked stranger'],
    barks: ['You didn’t see me.', 'The master will rise…', 'Wrong alley, friend.', 'Got coin? I’ve got secrets.', 'Keep walking.', 'Shh. They’re watching.'],
  },
};

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

/** A wandering NPC with a personality, used for its chatter and its Claude persona. */
export function zonePersona(theme, r = Math.random) {
  const t = ZONE_THEMES[theme] || ZONE_THEMES.townsfolk;
  const base = npc(r);
  return { name: base.name, race: base.race, job: pick(r, t.jobs), look: base.look, manner: base.manner, want: base.want, rumor: rumor(r), theme };
}

export function randomBark(theme, r = Math.random) {
  const t = ZONE_THEMES[theme] || ZONE_THEMES.townsfolk;
  return pick(r, t.barks);
}

/** A reply without AI: in character, built from the NPC's personality. */
export function cannedReply(p, said = '', r = Math.random) {
  const q = said.toLowerCase();
  if (/rumou?r|news|heard|gossip|happen/.test(q)) return `Well… ${p.rumor}`;
  if (/who are you|your name|name\??$/.test(q)) return `${p.name.split(' ')[0]}. I’m a ${p.job}. And you are?`;
  if (/help|quest|work|job/.test(q)) return `Work? I know someone who ${p.want}. …Fine, it’s me. Keep that between us.`;
  if (/buy|sell|price|shop|wares/.test(q)) return 'I might have something. Depends what you’re offering.';
  if (/(^| )(hi|hello|hey|greetings|good (day|morning|evening))/.test(q)) return pick(r, ['Hello there.', 'Oh! You startled me.', 'Well met, traveler.', 'Afternoon.']);
  if (/bye|farewell|see you/.test(q)) return pick(r, ['Safe travels.', 'Off with you, then.', 'Mind how you go.']);
  return pick(r, [
    `Hm? Sorry, I’m just a ${p.job}. I don’t know much about that.`,
    `You should ask someone else. Though… ${p.rumor.charAt(0).toLowerCase()}${p.rumor.slice(1)}`,
    'Can’t say I know. Can’t say I care, either.',
    `*${p.manner.replace(/^is /, 'looks ').replace(/^talks/, 'talks')}* …What was the question?`,
    'Interesting. Very interesting. Anyway, I must be going.',
  ]);
}

// ------------------------------------------------------------------ zone shapes
const walkable = (map, i) => map.walls[i] === WALL.NONE || map.walls[i] === WALL.DOOR_OPEN
  ? (map.floor[i] !== 0 || !!map.bg) && map.floor[i] !== 7 && map.floor[i] !== 11
  : false;

function inPolygon(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Walkable squares inside a zone shape. */
export function zoneCells(map, zone) {
  const out = [];
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      let inside = false;
      if (zone.shape === 'rect') {
        inside = cx >= Math.min(zone.a.x, zone.b.x) && cx <= Math.max(zone.a.x, zone.b.x) && cy >= Math.min(zone.a.y, zone.b.y) && cy <= Math.max(zone.a.y, zone.b.y);
      } else if (zone.shape === 'circle') {
        inside = Math.hypot(cx - zone.a.x, cy - zone.a.y) <= Math.hypot(zone.b.x - zone.a.x, zone.b.y - zone.a.y);
      } else if (zone.shape === 'lasso') inside = inPolygon(zone.pts, cx, cy);
      const i = y * map.w + x;
      if (inside && walkable(map, i)) out.push(i);
    }
  return out;
}
