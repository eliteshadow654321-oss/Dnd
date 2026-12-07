# Emberhold

A virtual tabletop for D&D that runs in your browser. Make a battle map in one click, send your friends a link, and play. No downloads, no accounts, no paywalled features.

## What's in it today

- **Instant maps.** Pick Dungeon, Cavern, Forest or Tavern and get a finished, decorated map. Click again for a new variation.
- **Easy map builder.** Paint the ground, drag out rooms (walls go up by themselves), draw walls, drop in doors, fill areas, and place objects like trees, torches, chests and pillars. Ctrl+Z undoes. Or upload your own map image and build on top of it.
- **Hand-drawn look, no asset packs.** Every floor, wall and object is drawn by the app, with soft wall shadows, flickering torch and campfire light, and shimmering water and lava.
- **Real-time table.** Everyone sees moves, map edits, and rolls instantly. Players can open and close doors (double-click).
- **Tokens.** Add characters and creatures with a picture, HP, AC and size. Quick monsters (Goblin, Orc, Ogre, Troll…) drop in with one click. Damage/heal buttons, conditions, bloodied markers, and hide-from-players for ambushes.
- **Dice.** One-click dice tray with advantage/disadvantage and modifiers, or type `/r 2d6+3 for Longsword`. Rolls happen on the server so nobody can fudge them. Secret GM rolls (`/gr`). Natural 20s get a little celebration.
- **Turn order.** Roll initiative for everyone in one click; the order sorts itself and the current turn glows on the map.
- **Scenes.** Prep the next map while players are still exploring this one, then move everyone over.
- **Solo play.** No group tonight? Pick one to four heroes (Fighter, Rogue, Wizard, Cleric) and explore a generated dungeon. Monster groups wait in the rooms ahead; when one spots you, initiative is rolled and the AI fights back.
- **AI-controlled monsters.** Turn on "AI controls the monsters" and enemies take their own turns: they path around walls, archers keep their distance, they gang up on the wounded, and cowards flee when a fight turns. Players attack by picking an attack on their token and clicking a target; the server rolls to hit and damage.
- **Encounter simulator.** "Test this fight" plays the battle on your map hundreds of times with AI on both sides, then tells you how often the party wins, how long it lasts, who goes down, and whether it's Easy, Medium, Hard or Deadly. "Watch it play out" runs one fight live on the map.
- **GM toolbox** (the GM tab):
  - *Generators:* NPCs with a look, a manner and a secret; names for people, taverns, shops and places; treasure by challenge level; rumors and plot hooks. Share any result in chat, save it to your notes, or drop an NPC on the map.
  - *Encounter builder:* add monsters or roll a random Easy/Medium/Hard/Deadly fight for your party's level, see its XP and difficulty by the rules, test it in the simulator against the heroes on the map, then place it (optionally hidden for an ambush).
  - *Monster lookup:* searchable stat blocks with one-click "Add to map".
  - *Notes:* a private notebook that saves as you type.
  - *Handouts:* write letters, clues and pictures ahead of time and reveal them when the moment comes; they pop up on every player's screen and stay in their Handouts list.
  - *Table:* session timer, short and long rests for the party, and a conditions cheat sheet.
- **Measuring and pings.** Ruler shows distance in feet. Ping a spot for everyone (GM can shift-click to pull everyone's view there).

## Running it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm start
```

Then open http://localhost:3000. Create a table, click **Invite players**, and send them the link. For friends outside your home network, host it on any Node-friendly service (Render, Railway, Fly.io, a small VPS) — tables are saved to the `data/` folder.

Settings (optional): `PORT` (default 3000) and `DATA_DIR` (default `./data`).

### Smarter monsters with Claude (optional)

Monsters work out of the box with the built-in tactics engine. If the server has Anthropic credentials, Claude also picks each monster's move from the legal options and gives it a line of in-character narration. Sign in once with `ant auth login` on the machine running the server, or set `ANTHROPIC_API_KEY`. If Claude is slow or unavailable, the built-in AI takes over for that turn, so the game never stalls. `AI_BRAIN=off` turns it off, and `AI_PACE_MS` changes how fast AI turns play out (default 650).

## Keyboard shortcuts

| Key | What it does |
| --- | --- |
| V / R / P | Move, Measure, Ping |
| B | Open the map builder (GM) |
| G / F | Toggle grid, fit map to screen |
| Space + drag, right-drag | Pan the map |
| Mouse wheel | Zoom |
| Arrow keys | Nudge the selected token |
| Delete | Remove the selected token |
| Ctrl+Z | Undo a map edit (GM) |
| Enter | Jump to chat |

## Coming next

1. Dynamic lighting and fog of war (walls and doors already block sight in the data model)
2. Ambient sound and weather effects (rain, snow, fog, embers)
3. A built-in AI helper for rules questions
4. Voice chat at the table
5. Spells with saving throws and areas, and opportunity attacks

## Developing

```bash
npm run dev   # restarts the server when files change
npm test      # dice, map generators, combat AI, and server tests
```

The server is Node + Express + Socket.IO (`server/`). The client is plain JavaScript modules with an HTML canvas, no build step (`public/`). Code shared by both — dice, map model, generators, the combat engine and AI (`combat.js`), and the creature list (`bestiary.js`) — lives in `public/js/shared/`. Live AI turns run in `server/ai.js`, the optional Claude brain is `server/brain.js`, and solo dungeons come from `server/solo.js`.
