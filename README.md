# Above Treeline server

Ski parties for [Above Treeline](https://games.marshellis.com/arcade/above-treeline/play): friends who type the same five-letter code see each other on the mountain (up to 8).

It passes on numbers only: where a skier is, their colours, the weather, and which ready-made line they said (`PARTY` in the game's `lines.js`). There is no typing, and nothing is stored.

**Friends** need the code only once. Two people in a party who both press Add friend each get one half of a random key, kept in their own game save (`friends.js` in the game). A page shows its keys when it connects (`here`); when the other half is connected too, each sees the other (`pal`), may join their party (`with`) or ask them along (`call`). `unpal` lets a key go. So the server never knows who is friends with whom.

Names come from the game pass; everybody else is "Skier 123".

```
npm install && npm test
npm start          # listens on PORT (default 8080); play with ?server=ws://localhost:8080
```

## Deploy
Merging to `main` tests, deploys to Fly when nobody is playing, and plays `flow.js` against the live server; if that fails the previous version comes back.
By hand: `node <room-kit>/bin/deploy.mjs <this checkout>`. Never a bare `flyctl deploy`. `kit/` comes from [marshellis/room-kit](https://github.com/marshellis/room-kit): change it there, not here.
