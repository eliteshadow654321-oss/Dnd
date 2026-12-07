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
- **Measuring and pings.** Ruler shows distance in feet. Ping a spot for everyone (GM can shift-click to pull everyone's view there).

## Running it

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm start
```

Then open http://localhost:3000. Create a table, click **Invite players**, and send them the link. For friends outside your home network, host it on any Node-friendly service (Render, Railway, Fly.io, a small VPS) — tables are saved to the `data/` folder.

Settings (optional): `PORT` (default 3000) and `DATA_DIR` (default `./data`).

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

## Developing

```bash
npm run dev   # restarts the server when files change
npm test      # dice, map generators, and server permission tests
```

The server is Node + Express + Socket.IO (`server/`). The client is plain JavaScript modules with an HTML canvas, no build step (`public/`). Code shared by both — dice, map model, generators — lives in `public/js/shared/`.
