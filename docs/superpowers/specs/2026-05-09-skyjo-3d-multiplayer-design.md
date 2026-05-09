# Skyjo 3D Multijoueur — Design

**Date :** 2026-05-09
**Statut :** Validé
**Auteur :** Clément (clementld76@gmail.com)

## Contexte & objectif

Application web full-stack permettant de jouer au Skyjo en 3D, de 2 à 8 joueurs en ligne, avec authentification, persistance des stats, et bot prenant le relais sur déconnexion.

## Stack technique

| Couche | Technologie |
|---|---|
| Frontend | React 18 + Vite |
| Rendu 3D | React Three Fiber + Drei + Framer Motion 3D |
| Styling 2D / HUD | Tailwind CSS |
| State client | Zustand |
| Backend | Node.js + Express + Socket.io |
| ORM | Drizzle ORM + drizzle-kit |
| Driver Postgres | postgres (postgres.js) |
| Auth | Clerk (@clerk/clerk-react côté front, @clerk/backend côté serveur) |
| DB | PostgreSQL (RDS ou local sur EC2) |
| Déploiement | AWS EC2 (t3.small) + Nginx + PM2 + Certbot |
| Tests | Vitest (unit/integration), Playwright (E2E) |

## Architecture & structure du repo

Monorepo avec npm workspaces :

```
SKYJO/
├── client/                         # Frontend Vite + React + R3F
│   ├── src/
│   │   ├── components/3d/          # Card.jsx, Table.jsx, Hand.jsx, Deck.jsx, DiscardPile.jsx, PlayerSeat.jsx
│   │   ├── components/ui/          # HUD Tailwind (Lobby, GameHUD, Toast, Scoreboard)
│   │   ├── store/GameAtom.js       # Zustand store synchronisé
│   │   ├── socket/                 # Wrapper client Socket.io
│   │   ├── auth/                   # Intégration Clerk
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── tailwind.config.js
│   └── vite.config.js
│
├── server/                         # Backend Node + Express + Socket.io
│   ├── src/
│   │   ├── server.js               # Entry point
│   │   ├── rooms/                  # RoomManager, lobby
│   │   ├── game/                   # Engine (deck, règles, tour, scoring)
│   │   ├── bot/                    # IA simple pour reprise sur déco
│   │   ├── auth/                   # Vérification JWT Clerk
│   │   └── db/
│   │       ├── client.js           # Drizzle client
│   │       └── schema.js           # Schémas tables
│   ├── drizzle.config.js
│   ├── drizzle/                    # Migrations générées
│   └── package.json
│
├── shared/                         # Logique partagée (ESM, JS pur)
│   ├── rules.js                    # Validation tours, colonnes identiques, scoring
│   └── constants.js                # Distribution deck, mapping couleurs, layout grille
│
├── docs/superpowers/specs/         # Specs & plans
└── package.json                    # Workspaces
```

## Conventions de code

- Composants fonctionnels React uniquement
- Commentaires uniquement sous forme `/* commentaire */`
- Pas de commentaires à l'intérieur du corps des fonctions ; uniquement en entête de fonction pour expliquer son rôle
- Modules ES (`type: "module"`)
- Fichiers de moteur de jeu (`shared/`) testables en isolation, sans dépendance Socket.io ni React

## Modèle de données

Schéma Drizzle (`server/src/db/schema.js`) :

```js
import { pgTable, text, integer, boolean, timestamp, jsonb, pgEnum, uniqueIndex } from 'drizzle-orm/pg-core';

export const gameStatusEnum = pgEnum('game_status', ['WAITING', 'PLAYING', 'FINISHED', 'ABANDONED']);

export const users = pgTable('users', {
  id: text('id').primaryKey(),                        /* Clerk user ID */
  username: text('username').notNull().unique(),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userStats = pgTable('user_stats', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  gamesPlayed: integer('games_played').default(0).notNull(),
  gamesWon: integer('games_won').default(0).notNull(),
  totalScore: integer('total_score').default(0).notNull(),
  bestScore: integer('best_score'),
  worstScore: integer('worst_score'),
});

export const games = pgTable('games', {
  id: text('id').primaryKey(),                        /* cuid généré côté app */
  roomCode: text('room_code').notNull().unique(),
  status: gameStatusEnum('status').notNull(),
  startedAt: timestamp('started_at'),
  endedAt: timestamp('ended_at'),
  finalState: jsonb('final_state'),                   /* snapshot pour replay */
});

export const gamePlayers = pgTable('game_players', {
  id: text('id').primaryKey(),
  gameId: text('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id),
  seatIndex: integer('seat_index').notNull(),        /* 0-7 */
  finalScore: integer('final_score'),
  isWinner: boolean('is_winner').default(false).notNull(),
}, (table) => ({
  uniqSeat: uniqueIndex('uniq_game_seat').on(table.gameId, table.seatIndex),
}));
```

**Principe de persistance :**
- L'état en cours d'une partie (positions, tour, deck) vit en mémoire serveur dans `RoomManager`
- Le snapshot final n'est écrit en DB qu'à la fin de partie pour stats et replay
- Justification : une partie dure 5–15 min, écrire chaque action est inutile

## Moteur de jeu

### Constantes (`shared/constants.js`)

Distribution officielle Skyjo : 150 cartes au total.

```js
export const CARD_DISTRIBUTION = {
  '-2': 5,
  '-1': 10,
  '0': 15,
  '1': 10, '2': 10, '3': 10, '4': 10,
  '5': 10, '6': 10, '7': 10, '8': 10,
  '9': 10, '10': 10, '11': 10, '12': 10,
};

export const COLOR_BY_VALUE = (v) => {
  if (v < 0) return 'green';
  if (v <= 4) return 'blue';
  if (v <= 8) return 'yellow';
  return 'red';
};

export const GRID_ROWS = 3;
export const GRID_COLS = 4;
export const INITIAL_REVEALED = 2;
```

### Forme de l'état d'une partie (mémoire serveur)

```js
{
  roomCode: 'ABC123',
  status: 'PLAYING',
  players: [
    {
      userId, username, seatIndex,
      grid: [[{value:5,revealed:true}, ...], ...],   /* 3x4 */
      isBot: false,
      connected: true,
    }, ...
  ],
  deck: [7, -1, 12, ...],
  discard: [3],
  currentTurn: 0,
  turnPhase: 'DRAW',
  drawnCard: null,
  lastRoundTriggeredBy: null,
  turnsRemainingInLastRound: null,
}
```

### Phases & actions

Phases : `DRAW` → `DRAWN` → `EXCHANGE_OR_REVEAL` ou `REVEAL_REQUIRED` → tour suivant.

| Action | Phase requise | Effet |
|---|---|---|
| `drawFromDeck` | `DRAW` | pioche → `drawnCard`, phase → `DRAWN` |
| `drawFromDiscard` | `DRAW` | top défausse → `drawnCard`, phase → `EXCHANGE_OR_REVEAL` |
| `exchange(row,col)` | `DRAWN` ou `EXCHANGE_OR_REVEAL` | échange `drawnCard` ↔ carte grille (révélée), ancienne → défausse |
| `discardDrawn` | `DRAWN` | `drawnCard` → défausse, phase → `REVEAL_REQUIRED` |
| `revealCard(row,col)` | `REVEAL_REQUIRED` | retourne une carte cachée, fin de tour |

### Vérifications post-action

1. **Colonne identique** — si 3 cartes de même valeur révélées dans une colonne, suppression de la colonne et placement en défausse, broadcast `game:column-completed` pour anim
2. **Fin de tour** — `currentTurn = (currentTurn + 1) % players.length`, phase → `DRAW`
3. **Déclenchement dernier tour** — si toutes les cartes d'un joueur sont révélées et `lastRoundTriggeredBy === null`, `turnsRemainingInLastRound = players.length - 1`, broadcast `game:last-round`
4. **Fin de partie** — `turnsRemainingInLastRound === 0`, calcul scores, malus ×2 sur le score de l'initiateur s'il n'a pas le score le plus bas

### Bot (reprise sur déconnexion)

IA simple, déterministe, pure (~50 lignes) :
- En phase `DRAW` : compare top défausse à somme estimée des cartes non révélées (prend défausse si valeur < 5)
- En phase `DRAWN` ou `EXCHANGE_OR_REVEAL` : échange avec la carte révélée la plus haute si `drawnCard < celle-ci - 2`, sinon défausse + révèle aléatoirement une carte cachée

Le moteur est **pur** (pas de Socket.io, pas de DB) et entièrement testable.

## Scène 3D & composants

### Hiérarchie

```
<Canvas shadows>
  <Lights />                              /* ambient + 2 point + spot ombres */
  <Environment preset="apartment" />
  <Table />
  <DiscardPile />
  <Deck />
  {players.map(p => <PlayerSeat ... />)}
  <DrawnCardOverlay />                    /* carte en main du joueur courant */
  <CameraRig localSeat={mySeat} />
  <OrbitControls enableZoom={false} maxPolarAngle={π/2.2} />
</Canvas>
```

### Layout dynamique 2–8 joueurs

Disposition circulaire :
```js
const angle = (seatIndex / totalSeats) * Math.PI * 2;
const radius = 1.2;
const position = [Math.sin(angle)*radius, 0, Math.cos(angle)*radius];
const rotation = [0, angle + Math.PI, 0];
```

La caméra du client local est positionnée derrière son siège, regard vers le centre.

### Composant `Card.jsx`

```jsx
<motion.mesh
  position={animatedPos}
  rotation-y={revealed ? Math.PI : 0}
  onClick={canInteract ? onClick : null}
  castShadow
>
  <RoundedBox args={[0.06, 0.001, 0.09]} radius={0.005} />
  <CardFaceFront />                        /* motif Skyjo */
  <CardFaceBack value={value} color={COLOR_BY_VALUE(value)} />
</motion.mesh>
```

Props : `value`, `revealed`, `state` (`'idle' | 'flying' | 'flipping' | 'vanishing'`).

### Animations

| Animation | Mécanisme |
|---|---|
| Flip | `useSpring` sur `rotation.y`, 0 → π, 400ms, `easeOut` |
| Parabolique pioche → grille | `useSpring` sur position avec offset Y intermédiaire (Bezier 3D), 600ms |
| Disparition colonne | scale 1 → 0 + opacity 1 → 0 + ascension Y, 500ms, stagger sur les 3 cartes |
| Carte en main | oscillation idle légère, follow cursor avec lerp |

### Sécurité visuelle d'interaction

- `canInteract = (currentTurn === mySeat) && (correct phase pour cette action)`
- Cartes interactives : outline glow (`<Outlines>`) + `cursor: pointer`
- Cartes non interactives : pas d'event handlers (perf + clarté)

### HUD 2D Tailwind (overlay)

- **Top** : tour actuel, timer 30s/tour, nb cartes restantes deck
- **Bottom-left** : scoreboard live (uniquement cartes révélées)
- **Bottom-right** : actions contextuelles ("Piocher", "Prendre défausse", "Échanger", "Défausser")
- **Toast haut** : événements ("Joueur X a complété une colonne !", "Dernier tour !")

## Synchronisation Socket.io

### Authentification

Client → handshake avec JWT Clerk :
```js
const socket = io(SERVER_URL, { auth: { token: await getToken() } });
```

Serveur vérifie via `@clerk/backend.verifyToken()` dans `io.use()`. `socket.data.userId` attaché pour les requêtes suivantes.

### Événements Client → Serveur

| Event | Payload | Effet |
|---|---|---|
| `room:create` | `{ maxPlayers }` | crée room, retourne `roomCode` |
| `room:join` | `{ roomCode }` | rejoint si non plein, broadcast `room:state` |
| `room:leave` | `{}` | quitte (avant partie) |
| `game:start` | `{}` | host uniquement, démarre si ≥2 joueurs |
| `game:action` | `{ type, payload }` | actions de jeu |
| `player:reveal-initial` | `{ row, col }` | retourne 1 des 2 cartes initiales |
| `chat:message` | `{ text }` | message in-game |

### Événements Serveur → Client

| Event | Payload | Quand |
|---|---|---|
| `room:state` | snapshot lobby | join/leave/ready |
| `game:started` | état initial complet | tous prêts |
| `game:state-patch` | diff JSON Patch (RFC 6902) | après chaque action validée |
| `game:turn-changed` | `{ currentTurn, phase }` | changement de tour |
| `game:column-completed` | `{ playerSeat, colIndex }` | déclenche anim disparition |
| `game:last-round` | `{ triggeredBy }` | un joueur a tout révélé |
| `game:ended` | scores finaux + winner | fin de partie |
| `player:disconnected` | `{ seatIndex, willBeBot }` | déconnexion |
| `player:reconnected` | `{ seatIndex }` | retour |
| `error` | `{ code, message }` | action invalide |

### Stratégie : snapshot + patch

- Snapshot complet sur `game:started` et reconnexion
- Pour chaque action : serveur valide → mute l'état → calcule patch (`fast-json-patch`) → broadcast
- Client applique le patch sur son store Zustand → re-render
- Avantages : bande passante minimale, resync simple (snapshot complet en cas de fail)

### Store Zustand (`GameAtom.js`)

```js
{
  game: { /* mirror exact de l'état serveur */ },
  mySeat: 0,
  hoveredCard: null,
  pendingAnimation: null,                 /* bloque interactions pendant anims */

  drawFromDeck: () => socket.emit('game:action', { type: 'drawFromDeck' }),
  exchange: (row, col) => socket.emit('game:action', { type: 'exchange', payload: { row, col } }),

  applyPatch: (patch) => set(s => ({ game: applyPatch(s.game, patch) })),
  setSnapshot: (state) => set({ game: state }),
}
```

### Anti-triche serveur

- Avant envoi du snapshot/patch, **filtrage** des valeurs des cartes non révélées des autres joueurs (envoyées comme `null`)
- Seul le serveur connaît le deck complet
- Validation stricte côté serveur de chaque action : phase correcte, ownership (currentTurn === seat de l'auteur), indices valides
- Les actions invalides → `error` event (jamais d'application silencieuse)

### Bot sur déconnexion

- Socket disconnect → `RoomManager` marque `player.isBot = true`, broadcast `player:disconnected`
- Si c'était son tour → bot joue immédiatement avec délai 50–500ms pour fluidité visuelle
- Reconnexion (même `userId`, vérifié par JWT) → `isBot = false`, snapshot complet renvoyé

## Déploiement AWS EC2

- Instance : t3.small (2 vCPU, 2 GB RAM) — suffisant pour le tour-par-tour avec quelques rooms simultanées
- Reverse proxy : **Nginx**
  - `/` → static files dans `/var/www/skyjo` (build Vite)
  - `/socket.io/` + `/api/` → `http://localhost:3001` (Node)
  - WebSocket upgrade headers configurés
- Process manager : **PM2** avec `ecosystem.config.cjs` (auto-restart, logs, cluster mode 1 instance)
- DB : **RDS Postgres** (free tier 12 mois) — alternative : Postgres local sur l'EC2 pour réduire le coût initial
- SSL : **Certbot/Let's Encrypt** sur domaine custom
- Auth Clerk : domaine custom configuré dans le dashboard Clerk (production keys)
- Variables d'env : `.env` côté serveur (DB url, Clerk secret, JWT verification key)
- CI/CD : GitHub Actions → SSH deploy script (build client, rsync, `pm2 reload`)

## Tests

| Niveau | Outil | Couverture |
|---|---|---|
| Unit (server) | Vitest | `shared/rules.js` — distribution deck, validation actions, colonnes identiques, fin round, scoring, malus initiateur |
| Integration (server) | Vitest + socket.io-client | scénarios room (2–8 joueurs), déco/reco, prise de relais bot, anti-triche |
| E2E (client) | Playwright | création room, partie complète à 2 joueurs, vérifications HUD |

Cible : ≥80% de couverture sur `shared/` et `server/src/game/`.

## Plan de livraison itératif

L'utilisateur a demandé une livraison en 3 étapes :

1. **Étape 1 — Backend** : `server.js`, `RoomManager`, moteur de jeu (`shared/rules.js`), schémas Drizzle, auth Clerk
2. **Étape 2 — Scène 3D** : `App.jsx`, `Canvas`, `Card.jsx`, `Table.jsx`, `PlayerSeat.jsx`, `Deck.jsx`, `DiscardPile.jsx`, layout dynamique 2–8 joueurs
3. **Étape 3 — Synchronisation** : wrapper Socket.io client, store Zustand, application des patches, animations parabolique/flip/disparition

## Hors-scope (non implémenté)

- Mode spectateur
- Replay vidéo des parties
- Système de classement global / leaderboard public
- Notifications push
- Mobile / responsive 3D (desktop d'abord, mobile en V2)
- Internationalisation (FR uniquement pour le HUD V1)
- Système d'amis / invitations directes
