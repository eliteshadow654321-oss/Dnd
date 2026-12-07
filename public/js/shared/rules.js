// A pocket rules reference, written in plain words from the 5e System Reference
// Document (SRD 5.1, CC-BY-4.0). The Rules Sage searches this when no Claude key is
// set, and hands the best matches to Claude as grounding when one is.
import { CONDITIONS_HELP } from './tables.js';

const ENTRIES = [
  ['Actions in combat', 'action attack dash disengage dodge help hide ready search object turn',
    'On your turn you can move up to your speed and take one action. Common actions: Attack, Cast a Spell, Dash (double your movement), Disengage (your movement doesn’t provoke opportunity attacks), Dodge (attacks against you have disadvantage and you have advantage on Dex saves until your next turn), Help (an ally gets advantage on their next check or attack), Hide (Dexterity (Stealth) check), Ready (prepare an action to trigger on something), Search, and Use an Object.'],
  ['Bonus actions', 'bonus action offhand',
    'You only get a bonus action if a feature, spell or ability says so (like two-weapon fighting or Cunning Action). You get at most one per turn, and you choose when to take it during your turn.'],
  ['Reactions', 'reaction opportunity shield counterspell',
    'A reaction is an instant response to a trigger, such as an opportunity attack. You get one reaction per round, and it comes back at the start of your turn.'],
  ['Opportunity attacks', 'opportunity attack leave reach provoke disengage',
    'When a hostile creature you can see moves out of your reach, you can use your reaction to make one melee attack against it. Moving away with the Disengage action, or being moved by someone else, doesn’t provoke one.'],
  ['Advantage and disadvantage', 'advantage disadvantage roll twice',
    'With advantage, roll two d20s and use the higher; with disadvantage, use the lower. If you have both, they cancel out and you roll one d20, no matter how many sources of each.'],
  ['Critical hits', 'critical crit natural 20 nat 20 double dice',
    'Rolling a natural 20 on an attack roll always hits and is a critical hit: roll all of the attack’s damage dice twice and add them together, then add modifiers once. A natural 1 always misses.'],
  ['Cover', 'cover half three-quarters total behind wall',
    'Half cover (a low wall, another creature) gives +2 to AC and Dex saves. Three-quarters cover (an arrow slit, a thick tree trunk) gives +5. Total cover means you can’t be targeted directly.'],
  ['Death saving throws', 'death save dying 0 hp unconscious stabilize stable',
    'At 0 hit points you fall unconscious. At the start of each of your turns, roll a d20: 10 or higher is a success, below 10 a failure. Three successes and you’re stable; three failures and you die. A natural 20 brings you back with 1 HP; a natural 1 counts as two failures. Taking damage at 0 HP is a failure (a critical hit is two). Any healing wakes you up.'],
  ['Instant death', 'massive damage instant death',
    'If damage reduces you to 0 HP and there is damage left over equal to or more than your hit point maximum, you die outright.'],
  ['Stabilizing a creature', 'stabilize medicine dc 10 healer',
    'You can use your action to make a DC 10 Wisdom (Medicine) check on a dying creature. On a success it becomes stable: it stops making death saves but stays at 0 HP and unconscious, and regains 1 HP after 1d4 hours.'],
  ['Concentration', 'concentration concentrate spell break con save',
    'Some spells need concentration. You lose it if you cast another concentration spell, are incapacitated or killed, or fail a Constitution save after taking damage. The DC is 10 or half the damage taken, whichever is higher.'],
  ['Grappling', 'grapple grab athletics acrobatics escape',
    'Use the Attack action to grapple a creature no more than one size larger than you: your Strength (Athletics) against its Strength (Athletics) or Dexterity (Acrobatics). If you win, its speed becomes 0. It can use its action to escape with the same contest.'],
  ['Shoving', 'shove push prone',
    'Use the Attack action to shove a creature no more than one size larger: your Strength (Athletics) against its Strength (Athletics) or Dexterity (Acrobatics). If you win, knock it prone or push it 5 feet away.'],
  ['Two-weapon fighting', 'two weapon dual wield offhand light',
    'When you attack with a light melee weapon in one hand, you can use a bonus action to attack with a different light melee weapon in the other. You don’t add your ability modifier to the bonus attack’s damage unless it’s negative.'],
  ['Surprise', 'surprise ambush stealth perception',
    'The GM compares the Dexterity (Stealth) checks of anyone hiding with the passive Wisdom (Perception) of each creature on the other side. A creature that doesn’t notice a threat is surprised: it can’t move or take an action on its first turn, and can’t take a reaction until that turn ends.'],
  ['Initiative', 'initiative order dexterity turn order',
    'At the start of combat everyone rolls initiative: a Dexterity check (d20 + Dex modifier). Turns go from highest to lowest. The GM decides ties between monsters; players decide ties among themselves.'],
  ['Short rest', 'short rest hit dice hour',
    'A short rest is at least 1 hour of downtime. You can spend Hit Dice to heal: roll each one and add your Constitution modifier.'],
  ['Long rest', 'long rest sleep 8 hours',
    'A long rest is at least 8 hours, mostly sleeping. You regain all hit points and up to half your total Hit Dice (minimum one), and many features recharge. You can only benefit from one long rest per 24 hours.'],
  ['Exhaustion', 'exhaustion level tired',
    'Exhaustion has six levels: 1 disadvantage on ability checks; 2 speed halved; 3 disadvantage on attacks and saves; 4 hit point maximum halved; 5 speed 0; 6 death. A long rest with food and water removes one level.'],
  ['Difficult terrain', 'difficult terrain rubble movement',
    'Every foot of movement in difficult terrain costs 1 extra foot. Rubble, undergrowth, steep stairs, snow and shallow bogs are typical.'],
  ['Jumping', 'jump long high leap',
    'Long jump: up to your Strength score in feet with a 10-foot run-up, half that standing. High jump: 3 + your Strength modifier in feet with a run-up, half that standing.'],
  ['Falling', 'fall falling damage height',
    'A fall deals 1d6 bludgeoning damage per 10 feet fallen, to a maximum of 20d6, and you land prone unless you avoid the damage.'],
  ['Suffocating', 'suffocate breath hold drowning underwater',
    'You can hold your breath for 1 + your Constitution modifier minutes (minimum 30 seconds). After that you can survive a number of rounds equal to your Constitution modifier (minimum 1), then you drop to 0 HP and are dying.'],
  ['Vision and light', 'light dim darkness darkvision bright see dark obscured',
    'Bright light lets most creatures see normally. Dim light is lightly obscured: disadvantage on Wisdom (Perception) checks that rely on sight. Darkness is heavily obscured: you are effectively blinded. Darkvision lets you see in dim light within its range as if it were bright, and in darkness as if it were dim (only in shades of gray).'],
  ['Hiding', 'hide hidden stealth unseen invisible',
    'To hide you need to be out of sight, then make a Dexterity (Stealth) check. Until you are found or stop hiding, that total is contested by the Wisdom (Perception) of anyone looking. Attacking from hiding gives you advantage, and reveals you.'],
  ['Unseen attackers and targets', 'unseen attacker target cant see',
    'When you attack a target you can’t see, you have disadvantage. When a creature can’t see you, you have advantage on attacks against it.'],
  ['Ranged attacks', 'ranged long range close adjacent disadvantage',
    'Attacking beyond a weapon’s normal range, up to its long range, has disadvantage. Making a ranged attack while a hostile creature that can see you is within 5 feet also has disadvantage.'],
  ['Temporary hit points', 'temporary temp hp',
    'Temporary hit points are lost first when you take damage. They don’t stack: if you get more, you choose which to keep. They can’t be healed and go away after a long rest.'],
  ['Spell components', 'component verbal somatic material focus',
    'Verbal (V) means speaking mystic words, so you can’t be gagged or in magical silence. Somatic (S) needs a free hand for gestures. Material (M) needs the listed item or a spellcasting focus, unless the item has a cost or is consumed.'],
  ['Casting a spell as a bonus action', 'bonus action spell cantrip same turn',
    'If you cast a spell with a casting time of a bonus action, the only other spell you can cast that turn is a cantrip with a casting time of 1 action.'],
  ['Ritual casting', 'ritual spell 10 minutes',
    'A spell with the ritual tag can be cast as a ritual if you have a feature that allows it. It takes 10 minutes longer and doesn’t use a spell slot.'],
  ['Saving throws', 'save saving throw dc',
    'A saving throw is d20 + the ability modifier (+ your proficiency bonus if proficient) against a DC. A spell’s save DC is 8 + your proficiency bonus + your spellcasting ability modifier.'],
  ['Ability checks and DCs', 'ability check dc difficulty easy medium hard',
    'Typical DCs: very easy 5, easy 10, medium 15, hard 20, very hard 25, nearly impossible 30. Ability checks don’t automatically succeed on a 20 or fail on a 1.'],
  ['Passive checks', 'passive perception 10',
    'A passive check is 10 + all modifiers that normally apply. Add 5 for advantage, subtract 5 for disadvantage. Passive Perception is the most common.'],
  ['Mounted combat', 'mount mounted horse ride',
    'Mounting or dismounting costs half your speed. A controlled mount moves on your initiative and can only Dash, Disengage or Dodge. An independent mount keeps its own initiative and acts as it wishes.'],
  ['Underwater combat', 'underwater swim water',
    'Without a swimming speed, melee weapon attacks have disadvantage unless the weapon is a dagger, javelin, shortsword, spear or trident. Ranged weapon attacks automatically miss beyond normal range and have disadvantage within it. Creatures fully under water have resistance to fire damage.'],
  ['Damage resistance and vulnerability', 'resistance vulnerable vulnerability immune immunity halve double',
    'Resistance halves damage of that type; vulnerability doubles it; immunity ignores it. Several resistances to the same type count as one.'],
  ['Healing', 'heal healing potion hit points',
    'Healing can’t take you above your hit point maximum. A potion of healing restores 2d4 + 2 HP. A dead creature can’t regain hit points until magic like revivify brings it back.'],
  ['Multiclassing proficiency bonus', 'proficiency bonus level',
    'Proficiency bonus is +2 at levels 1–4, +3 at 5–8, +4 at 9–12, +5 at 13–16 and +6 at 17–20, based on your total character level.'],
];

// 2024 rules (SRD 5.2, CC-BY-4.0), in our own words
ENTRIES.push(
  ['2024 rules: Weapon Mastery', '2024 weapon mastery cleave graze nick push sap slow topple vex',
    'In the 2024 rules, fighters, barbarians, paladins, rangers and rogues can use the mastery property of a few weapons. Cleave: hit a second creature next to the first. Graze: a miss still deals your ability modifier in damage. Nick: the extra light-weapon attack is part of your Attack action. Push: shove a Large or smaller target 10 ft. Sap: the target has disadvantage on its next attack. Slow: the target loses 10 ft of speed. Topple: Con save or fall prone. Vex: advantage on your next attack against the target.'],
  ['2024 rules: Backgrounds and origin feats', '2024 background origin feat ability scores species',
    'In the 2024 rules your background, not your species, raises your ability scores: +2 to one and +1 to another of its three abilities, or +1 to all three. Each background also gives an origin feat (Alert, Magic Initiate, Savage Attacker, Skilled and others), two skills and a tool.'],
  ['2024 rules: Exhaustion', '2024 exhaustion level tired',
    'In the 2024 rules exhaustion has six levels. Each level gives -2 to every d20 test and -5 ft of speed. A long rest removes one level, and at level 6 you die.'],
  ['2024 rules: Heroic Inspiration', '2024 heroic inspiration reroll human',
    'Heroic Inspiration lets you reroll any one die right after rolling it, and you must use the new roll. Humans get it after every long rest; the GM can hand it out for great play.'],
  ['2024 rules: Spellcasting changes', '2024 paladin ranger spells level 1 prepare cantrip upgrade',
    'In the 2024 rules paladins and rangers cast spells from level 1, and every class prepares spells from a fixed number on its table. You can change one prepared spell when you gain a level.'],
);
for (const [k, v] of Object.entries(CONDITIONS_HELP)) ENTRIES.push([`Condition: ${k}`, `${k} condition`, v]);

export const RULES = ENTRIES.map(([title, keys, text]) => ({ title, keys, text }));

const STOP = new Set(['the', 'a', 'an', 'do', 'does', 'i', 'you', 'can', 'how', 'what', 'is', 'are', 'to', 'of', 'in', 'on', 'my', 'it', 'and', 'or', 'with', 'if', 'when', 'for', 'work', 'works', 'rule', 'rules', 'get', 'be']);
const words = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));

/** Best matching rules for a question, best first. */
export function searchRules(question, limit = 3) {
  const q = words(question);
  if (!q.length) return [];
  return RULES.map((r) => {
    const title = words(r.title);
    const keys = words(r.keys);
    const body = words(r.text);
    let score = 0;
    for (const w of q) {
      const stem = w.length > 4 ? w.slice(0, -1) : w;
      if (title.some((t) => t.startsWith(stem))) score += 4;
      if (keys.some((t) => t.startsWith(stem))) score += 3;
      if (body.some((t) => t.startsWith(stem))) score += 1;
    }
    return { r, score };
  }).filter((x) => x.score >= 3).sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.r);
}
