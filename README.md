# Emberhold

A virtual tabletop for D&D that runs in your browser. Build or import a battle map, send your friends a link, and play. No downloads, no accounts, no paywalled features.

## What's in it today

- **Easy map builder.** Paint the ground, drag out rooms (walls go up by themselves), draw walls, drop in doors, fill areas, and place objects like trees, torches, chests and pillars. Ctrl+Z undoes. Or upload your own map image and build on top of it.
- **Hand-drawn look, no asset packs.** Every floor, wall and object is drawn by the app, with soft wall shadows, flickering torch and campfire light, and shimmering water and lava.
- **Starts on a blank page.** New tables and new scenes open on an empty sheet. Draw your own rooms on it (they get their walls), or import a picture to trace over.
- **Real-time table.** Everyone sees moves, map edits, and rolls instantly. Players can open and close doors (double-click).
- **Tokens.** Add characters and creatures with a picture, HP, AC and size. Monsters (Goblin, Orc, Ogre, Troll…) drop in from the Monsters list. Damage/heal buttons, conditions, bloodied markers, and hide-from-players for ambushes.
- **Dice.** One-click dice tray with advantage/disadvantage and modifiers, or type `/r 2d6+3 for Longsword`. Rolls happen on the server so nobody can fudge them. Secret GM rolls (`/gr`). Natural 20s get a little celebration. 3D dice tumble across the map for everyone and land on the server's numbers; each person can switch them off next to the dice.
- **Move a whole group.** Shift+click tokens, Shift+drag a box, or use the Group tool (good on tablets), then drag one to move them all. The GM can also hide, copy and paste a group, even onto another scene.
- **Turn order.** Roll initiative for everyone in one click; the order sorts itself and the current turn glows on the map.
- **Scenes.** Prep the next map while players are still exploring this one, then move everyone over.
- **Solo play.** No group tonight? Pick one to four heroes (Fighter, Rogue, Wizard, Cleric) and explore a generated dungeon. Monster groups wait in the rooms ahead; when one spots you, initiative is rolled and the AI fights back.
- **AI-controlled monsters.** Turn on "AI controls the monsters" and enemies take their own turns: they path around walls, archers keep their distance, they gang up on the wounded, and cowards flee when a fight turns. Players attack by picking an attack on their token and clicking a target; the server rolls to hit and damage.
- **Encounter simulator.** "Test this fight" plays the battle on your map hundreds of times with AI on both sides, then tells you how often the party wins, how long it lasts, who goes down, and whether it's Easy, Medium, Hard or Deadly. "Watch it play out" runs one fight live on the map.
- **A table that stays out of the way.** Five tools on the left (related ones share a button), five tabs on the right (Log, Combat, Tokens, Journal, World), and the side panel folds away when you want the whole map.
- **GM toolbox** (inside the Tokens, Journal and World tabs):
  - *Generators:* NPCs with a look, a manner and a secret; names for people, taverns, shops and places; treasure by challenge level; rumors and plot hooks. Share any result in chat, save it to your notes, or drop an NPC on the map.
  - *Encounter builder:* add monsters or roll a random Easy/Medium/Hard/Deadly fight for your party's level, see its XP and difficulty by the rules, test it in the simulator against the heroes on the map, then place it (optionally hidden for an ambush).
  - *Monster lookup:* searchable stat blocks with one-click "Add to map", filtered by type, size, challenge and source. Monsters from your Library show up here too.
  - *Notes:* a private notebook that saves as you type.
  - *Handouts:* write letters, clues and pictures ahead of time and reveal them when the moment comes; they pop up on every player's screen and stay in their Handouts list.
  - *Table:* session timer, short and long rests for the party, and a conditions cheat sheet.
- **Measuring and pings.** Ruler shows distance in feet. Ping a spot for everyone (GM can shift-click to pull everyone's view there).
- **Fog of war and lighting.** Free, built in, and on by default in solo play. "Heroes' sight" reveals what the party's tokens can see: walls and closed doors throw real shadows, and places you've been stay dimly remembered. In dark scenes heroes see only torch- and fire-lit areas plus as far as their darkvision (set per token). Or reveal the map by hand: paint with the brush, drag a box, or click out any shape. The GM sees through the fog, with a "See as players" preview.
- **Drawing and spell areas.** Freehand drawing for everyone (works with touch and pens). Spell areas (circle, cone, line, cube) snap to the grid, light up the squares they cover by the 5e rules, and show how many creatures are caught.
- **Character sheets.** Everything on one page: hit points with damage and heal, saves, skills and senses down the side, and tabs for Actions, Spells, Inventory, Features, About and Notes. Click any number to roll it, with advantage or disadvantage. Changes save by themselves. "Edit sheet" opens up the numbers when you need to change them by hand.
- **Inventory that does the math.** Put on armor or swap weapons and your armor class and attacks follow, magic bonuses included. Buy from the SRD price list with your own coins, add anything by name, and see how much you're carrying.
- **Feats and more than one class.** Take a feat in place of ability points, and split levels between up to three classes. Hit points, spell slots, hit dice, training and cantrips are added up by the rules. (Only Grappler is in the free rules; other feats show a one-line reminder and point to the book.)
- **Voice chat.** Click the microphone at the top to talk to your table, no Discord needed. Mute button, and a green ring shows who's speaking.
- **Weather and ambient sound.** Rain, storm (with lightning and thunder), snow, fog, embers and ash over the map. Ambient soundscapes (dungeon, cave, rain, storm, wind, forest, tavern, fire, waves) are generated in the browser, so there's nothing to download or license. The GM sets them per scene; each player switches sound on and sets their own volume.
- **Rules Sage.** Click "📖 Rules" or type `/ask how does grappling work?` and get a short, plain answer from the 5e SRD. Only you see it (use `/askall` to share). With a Claude key it answers anything; without one it answers from built-in rule notes.
- **Zones with living NPCs.** The GM draws a zone (rectangle, circle or freehand) and picks who lives there: townsfolk, market, tavern crowd, guards, temple, camp or shady folk. NPCs appear, wander inside the zone without ever leaving it, mutter to themselves when heroes pass, and talk back when a player double-clicks one. Each has a name, a job, a look, a manner, a rumor and a secret (only the GM sees the secret). With a Claude key they hold real in-character conversations and remember what was said; without one they answer with built-in lines.
- **Whispers.** `/w Name message` sends a private message.
- **Characters page.** Every character you've made, with a full sheet view, level up, copy, rename, import and download. They're saved in your browser, ready for any table.
- **Character builder.** Its own page, one section at a time: class, background, species, abilities, equipment, spells, details. Each section explains itself in plain words and comes with good picks already filled in, plus a "Pick for me" button, and equipment can be a ready-made set or bought with starting gold, so a first-timer can press Next all the way. Details holds a picture (it becomes the token), looks, personality and backstory, with a die for ideas. Starting above level 1 gives you the ability points you've earned. Finished characters can be opened again and edited. The last page adds up every modifier and shows where each number came from. There are 72 species and 53 backgrounds for the 2014 rules, with the simple ones up front and the rest a search away. Entries from paid books give names, numbers and a short reminder in our own words, never the book's text. Quick build does it in three choices. Started from a table, the finished character walks straight onto the map.
- **Classes page.** All 13 classes and 118 subclasses: search by name or book, see what you get at every level, and start a character from any of them. Free-rules subclasses are explained in full; for the rest it lists the features by level and links to where the rules are.
- **2024 rules too.** The character builder offers the 2014 rules (SRD 5.1) or the 2024 rules (SRD 5.2): the 2024 species, backgrounds that raise your ability scores and give an origin feat, paladins and rangers casting from level 1, and weapon mastery notes. The Rules Sage knows the main 2024 changes.
- **Import from D&D Beyond.** Paste a public D&D Beyond character link (or its JSON) into Import on the sheet. Scores, skills, saves, spells, slots, HP, AC, coins, gear and features come across.
- **Combat bookkeeping.** Click a spell area to roll saves for everyone inside: pick the spell (or type the save, DC and damage), and Emberhold rolls each save, applies full or half damage and any condition, with a timer if it lasts. Casting a concentration spell starts concentration; taking damage rolls the Constitution save for you. Conditions and spells count down at the start of each creature's turn.
- **Session recaps.** The GM can write a recap of the session (fights, who fell, big rolls, spells) into everyone's Journal, by hand or automatically when the session timer stops. If the server has a Claude key and the GM allows it, Claude writes it as a short story instead.
- **Backups.** The GM downloads the whole campaign, pictures included, as one file, and restores it from the start page on any Emberhold server.
- **Spells, rests and death saves.** Spellcasters pick their cantrips and spells in the builder (over 500: the SRD spells, plus ones from other books as a one-line reminder with a link to the full rules). The sheet's Spellbook casts them: it spends the right slot, posts the spell to chat and rolls its dice, with cantrips growing at levels 5, 11 and 17. Short rests spend hit dice to heal; long rests bring back hit points, slots and abilities. At 0 hit points the sheet shows death saves, rolled by the table so everyone sees them. Coins live on the sheet too.
- **Import your character.** On any character sheet, press Import and choose a file exported from Emberhold or Foundry VTT (dnd5e), or paste a character from anywhere as text. Ability scores, class and level, ancestry, AC, HP, speed, saves, skills (with expertise), spell slots, spells and weapons come across. Export saves a character as a file to take to another table.
- **Journal.** A Journal tab for everyone: every handout you've been given, party notes the whole table can edit, and private notes only you can see. The GM can reveal a handout to everyone or to just some players.
- **Brick, wood and rock walls.** Pick what a wall is made of. It keeps its type whatever ground you paint beside it.
- **Character tab at the table.** Your sheet and inventory sit beside the map: add items from the list or make your own, equip them, write notes on them, drink potions, and give things to other characters. The DM can open anyone's and hand out loot.
- **Saved encounters.** Build an encounter, press "Save for later", and drop it on any map in one click from the saved list.
- **Import maps from anywhere.** In the map builder, "Import a map" takes any map picture (Emberhold guesses the grid and you can adjust it) or a Universal VTT file (.dd2vtt, .uvtt) from Dungeondraft, Dungeon Alchemist and other map makers. Walls, doors and lights come in with it. The picture's own walls stay as drawn; Emberhold uses them for movement and sight and shows them in red while you build.
- **Library: add-ons and your own books.** The GM's Library imports monsters, spells, items and random tables from 5etools-style JSON (homebrew too), Foundry VTT exports, or stat blocks pasted as text, plus books as text, Markdown or PDF (read in the browser and split into searchable sections). Imported monsters show up in the encounter builder, tables roll into chat, and the Rules Sage answers from your books. Emberhold ships only the free SRD 5.1; everything imported stays inside that table, the GM confirms they own it, and players only see packs the GM shares.
- **Phones and tablets.** Pinch to zoom, two fingers to pan, and a compact layout for small screens.

## Running it

To put it online for free, see [HOSTING.md](HOSTING.md).

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm start
```

Then open http://localhost:3000. Create a table, click **Invite players**, and send them the link. For friends outside your home network, host it online (see [HOSTING.md](HOSTING.md)). Tables are saved to the `data/` folder, or to Postgres when `DATABASE_URL` is set.

Settings (optional): `PORT` (default 3000), `DATA_DIR` (default `./data`) and `DATABASE_URL` (a Postgres connection string; tables and pictures are kept there instead of on disk).

### Claude-powered extras (optional)

Everything works without AI. If the server has Anthropic credentials, Claude also picks each monster's move from the legal options and gives it a line of in-character narration, answers rules questions in the Rules Sage, and voices the NPCs in zones. Sign in once with `ant auth login` on the machine running the server, or set `ANTHROPIC_API_KEY`. If Claude is slow or unavailable, the built-in versions take over, so the game never stalls. `AI_BRAIN=off` turns it off, and `AI_PACE_MS` changes how fast AI turns play out (default 650).

### Voice chat on strict networks

Voice connects players' browsers directly, using a public STUN server to find each other. That works for most home connections. If someone sits behind a very strict office or school network, add a TURN server: set `ICE_SERVERS` to a JSON list, for example `[{"urls":"turn:turn.example.com:3478","username":"u","credential":"p"}]`. Voice needs the site to be served over https (or from localhost).

## Keyboard shortcuts

| Key | What it does |
| --- | --- |
| V / M / R / P | Move, Group, Measure, Ping |
| D / T | Draw, Spell areas |
| H / Z | Fog brush, Zones (GM) |
| B | Open the map builder (GM) |
| G / F | Toggle grid, fit map to screen |
| Space + drag, right-drag | Pan the map |
| Mouse wheel | Zoom |
| Shift+click, Shift+drag | Pick several tokens |
| Ctrl+C / Ctrl+V | Copy and paste tokens (GM) |
| Shift+H | Hide or show what's picked (GM) |
| Arrow keys | Nudge what's picked |
| Delete | Remove what's picked |
| Ctrl+Z | Undo a map edit (GM) |
| Enter | Jump to chat |

## Coming next

1. Opportunity attacks and reactions in AI combat
2. Video for players who want faces as well as voices

## Developing

```bash
npm run dev   # restarts the server when files change
npm test      # dice, maps, combat AI, fog of war, areas, sheets, zones, and server tests
```

The server is Node + Express + Socket.IO (`server/`). The client is plain JavaScript modules with an HTML canvas, no build step (`public/`). Code shared by both — dice, map model, generators, the combat engine and AI (`combat.js`), and the creature list (`bestiary.js`) — lives in `public/js/shared/`. Live AI turns run in `server/ai.js`, the optional Claude brain is `server/brain.js`, solo dungeons come from `server/solo.js`, the Rules Sage is `server/sage.js`, and zone NPCs live in `server/zones.js`. Fog of war (`vision.js`), spell areas (`areas.js`), sheets (`sheet.js`), rules notes (`rules.js`) and zone shapes (`zones.js`) are shared; voice is `public/js/voice.js` and weather and sound are `public/js/ambience.js`.
