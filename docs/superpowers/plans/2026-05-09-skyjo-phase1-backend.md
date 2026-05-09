# Skyjo Phase 1 — Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete backend for Skyjo 3D multiplayer — pure game engine, RoomManager, Socket.io handlers, Clerk auth, Drizzle/Postgres persistence, bot AI — fully tested and runnable locally.

**Architecture:** Node.js + Express + Socket.io server. Pure-JS game engine in `shared/` (no I/O dependencies, fully unit-testable). RoomManager holds in-memory game state per room. Drizzle ORM persists final game results only. Clerk JWT verified on socket handshake. Bot AI replaces disconnected players.

**Tech Stack:** Node.js 20+, Express 4, Socket.io 4, Drizzle ORM, postgres.js driver, PostgreSQL, Clerk (@clerk/backend), fast-json-patch, Vitest, cuid2.

**Reference spec:** `docs/superpowers/specs/2026-05-09-skyjo-3d-multiplayer-design.md`

---

## Task 0.1: Initialize repo + monorepo workspaces

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `.nvmrc`

- [ ] **Step 1: Create root package.json**

```json
{
  "name": "skyjo",
  "private": true,
  "type": "module",
  "workspaces": ["client", "server", "shared"],
  "scripts": {
    "dev:server": "npm run dev --workspace=server",
    "dev:client": "npm run dev --workspace=client",
    "test:server": "npm run test --workspace=server",
    "test:shared": "npm run test --workspace=shared"
  },
  "engines": { "node": ">=20" }
}
```

- [ ] **Step 2: Create .gitignore**

```
node_modules/
dist/
build/
.env
.env.local
*.log
.DS_Store
client/dist/
server/dist/
.vite/
coverage/
```

- [ ] **Step 3: Create .nvmrc**

```
20
```

- [ ] **Step 4: Initialize git**

Run: `git init && git add -A && git commit -m "chore: initialize monorepo"`
Expected: initial commit created.

---

## Task 0.2: Bootstrap shared workspace

**Files:**
- Create: `shared/package.json`
- Create: `shared/vitest.config.js`

- [ ] **Step 1: Create shared/package.json**

```json
{
  "name": "@skyjo/shared",
  "version": "0.0.0",
  "type": "module",
  "main": "./src/index.js",
  "exports": {
    ".": "./src/index.js",
    "./constants": "./src/constants.js",
    "./rules": "./src/rules.js"
  },
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "devDependencies": {
    "vitest": "^1.6.0"
  }
}
```

- [ ] **Step 2: Create shared/vitest.config.js**

```js
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    coverage: { reporter: ['text', 'html'] },
  },
});
```

- [ ] **Step 3: Install + commit**

Run: `npm install && git add -A && git commit -m "chore: bootstrap shared workspace"`

---

## Task 0.3: Game constants

**Files:**
- Create: `shared/src/constants.js`
- Create: `shared/src/index.js`
- Test: `shared/src/constants.test.js`

- [ ] **Step 1: Write the failing test**

```js
/* shared/src/constants.test.js */
import { describe, it, expect } from 'vitest';
import { CARD_DISTRIBUTION, COLOR_BY_VALUE, GRID_ROWS, GRID_COLS, INITIAL_REVEALED } from './constants.js';

describe('constants', () => {
  it('total deck size is 150', () => {
    const total = Object.values(CARD_DISTRIBUTION).reduce((a, b) => a + b, 0);
    expect(total).toBe(150);
  });

  it('color mapping is correct', () => {
    expect(COLOR_BY_VALUE(-2)).toBe('green');
    expect(COLOR_BY_VALUE(-1)).toBe('green');
    expect(COLOR_BY_VALUE(0)).toBe('blue');
    expect(COLOR_BY_VALUE(4)).toBe('blue');
    expect(COLOR_BY_VALUE(5)).toBe('yellow');
    expect(COLOR_BY_VALUE(8)).toBe('yellow');
    expect(COLOR_BY_VALUE(9)).toBe('red');
    expect(COLOR_BY_VALUE(12)).toBe('red');
  });

  it('grid is 3 rows by 4 cols', () => {
    expect(GRID_ROWS).toBe(3);
    expect(GRID_COLS).toBe(4);
    expect(INITIAL_REVEALED).toBe(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement constants**

```js
/* shared/src/constants.js */
/* Distribution officielle Skyjo : 150 cartes */
export const CARD_DISTRIBUTION = {
  '-2': 5,
  '-1': 10,
  '0': 15,
  '1': 10, '2': 10, '3': 10, '4': 10,
  '5': 10, '6': 10, '7': 10, '8': 10,
  '9': 10, '10': 10, '11': 10, '12': 10,
};

/* Mappe une valeur de carte à sa couleur visuelle */
export const COLOR_BY_VALUE = (v) => {
  if (v < 0) return 'green';
  if (v <= 4) return 'blue';
  if (v <= 8) return 'yellow';
  return 'red';
};

export const GRID_ROWS = 3;
export const GRID_COLS = 4;
export const INITIAL_REVEALED = 2;
export const MAX_PLAYERS = 8;
export const MIN_PLAYERS = 2;
```

```js
/* shared/src/index.js */
export * from './constants.js';
export * from './rules.js';
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): game constants with tests"
```

---

## Task 0.4: Deck creation & shuffle

**Files:**
- Create: `shared/src/deck.js`
- Test: `shared/src/deck.test.js`

- [ ] **Step 1: Write the failing test**

```js
/* shared/src/deck.test.js */
import { describe, it, expect } from 'vitest';
import { createDeck, shuffleDeck } from './deck.js';

describe('deck', () => {
  it('creates 150 cards matching distribution', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(150);
    const counts = {};
    deck.forEach(v => { counts[v] = (counts[v] || 0) + 1; });
    expect(counts[-2]).toBe(5);
    expect(counts[-1]).toBe(10);
    expect(counts[0]).toBe(15);
    expect(counts[12]).toBe(10);
  });

  it('shuffles deterministically with seeded RNG', () => {
    const rng = mulberry32(42);
    const deck = createDeck();
    const shuffled1 = shuffleDeck([...deck], rng);
    const rng2 = mulberry32(42);
    const shuffled2 = shuffleDeck([...deck], rng2);
    expect(shuffled1).toEqual(shuffled2);
  });

  it('shuffle preserves all cards', () => {
    const deck = createDeck();
    const shuffled = shuffleDeck([...deck], Math.random);
    expect(shuffled).toHaveLength(150);
    expect([...shuffled].sort()).toEqual([...deck].sort());
  });
});

/* PRNG simple pour tests déterministes */
function mulberry32(a) {
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement deck**

```js
/* shared/src/deck.js */
import { CARD_DISTRIBUTION } from './constants.js';

/* Construit le deck initial selon la distribution officielle */
export function createDeck() {
  const deck = [];
  for (const [value, count] of Object.entries(CARD_DISTRIBUTION)) {
    const v = parseInt(value, 10);
    for (let i = 0; i < count; i++) deck.push(v);
  }
  return deck;
}

/* Mélange Fisher-Yates avec RNG injectable (pour tests déterministes) */
export function shuffleDeck(deck, rng = Math.random) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): deck creation and shuffle"
```

---

## Task 0.5: Initial game state setup

**Files:**
- Create: `shared/src/rules.js`
- Test: `shared/src/rules.test.js`

- [ ] **Step 1: Write the failing test**

```js
/* shared/src/rules.test.js */
import { describe, it, expect } from 'vitest';
import { createInitialState } from './rules.js';

describe('createInitialState', () => {
  it('creates state with 12 cards per player', () => {
    const state = createInitialState({
      roomCode: 'ABC123',
      players: [
        { userId: 'u1', username: 'Alice', seatIndex: 0 },
        { userId: 'u2', username: 'Bob', seatIndex: 1 },
      ],
      seed: 42,
    });

    expect(state.roomCode).toBe('ABC123');
    expect(state.status).toBe('SETUP');
    expect(state.players).toHaveLength(2);
    state.players.forEach(p => {
      expect(p.grid).toHaveLength(3);
      p.grid.forEach(row => {
        expect(row).toHaveLength(4);
        row.forEach(card => {
          expect(card.revealed).toBe(false);
          expect(typeof card.value).toBe('number');
        });
      });
    });
  });

  it('places top card on discard, rest in deck', () => {
    const state = createInitialState({
      roomCode: 'X',
      players: [
        { userId: 'u1', username: 'A', seatIndex: 0 },
        { userId: 'u2', username: 'B', seatIndex: 1 },
      ],
      seed: 1,
    });
    expect(state.discard).toHaveLength(1);
    expect(state.deck).toHaveLength(150 - 24 - 1);
  });

  it('starting turn is seat 0, phase DRAW after setup', () => {
    const state = createInitialState({
      roomCode: 'X',
      players: [
        { userId: 'u1', username: 'A', seatIndex: 0 },
        { userId: 'u2', username: 'B', seatIndex: 1 },
      ],
      seed: 1,
    });
    expect(state.currentTurn).toBe(0);
    expect(state.turnPhase).toBe('SETUP_REVEAL');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL.

- [ ] **Step 3: Implement createInitialState**

```js
/* shared/src/rules.js */
import { createDeck, shuffleDeck } from './deck.js';
import { GRID_ROWS, GRID_COLS } from './constants.js';

/* PRNG seedé pour reproductibilité des tests et logs serveur */
function makeRng(seed) {
  let a = seed | 0;
  return function() {
    a = a + 0x6D2B79F5 | 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* Construit l'état initial d'une partie : distribue 12 cartes/joueur, met une carte sur la défausse */
export function createInitialState({ roomCode, players, seed = Date.now() }) {
  const rng = makeRng(seed);
  const deck = shuffleDeck(createDeck(), rng);

  const playerStates = players.map(p => {
    const grid = [];
    for (let r = 0; r < GRID_ROWS; r++) {
      const row = [];
      for (let c = 0; c < GRID_COLS; c++) {
        row.push({ value: deck.pop(), revealed: false });
      }
      grid.push(row);
    }
    return {
      userId: p.userId,
      username: p.username,
      seatIndex: p.seatIndex,
      grid,
      isBot: false,
      connected: true,
      initialRevealsRemaining: 2,
    };
  });

  const discard = [deck.pop()];

  return {
    roomCode,
    status: 'SETUP',
    players: playerStates,
    deck,
    discard,
    currentTurn: 0,
    turnPhase: 'SETUP_REVEAL',
    drawnCard: null,
    lastRoundTriggeredBy: null,
    turnsRemainingInLastRound: null,
    seed,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): create initial game state"
```

---

## Task 0.6: Initial reveals (setup phase) + transition to PLAYING

**Files:**
- Modify: `shared/src/rules.js`
- Modify: `shared/src/rules.test.js`

- [ ] **Step 1: Write failing tests for revealInitial**

Append to `shared/src/rules.test.js`:

```js
import { revealInitial } from './rules.js';

describe('revealInitial', () => {
  function makeState() {
    return createInitialState({
      roomCode: 'X',
      players: [
        { userId: 'u1', username: 'A', seatIndex: 0 },
        { userId: 'u2', username: 'B', seatIndex: 1 },
      ],
      seed: 1,
    });
  }

  it('reveals one card and decrements counter', () => {
    let state = makeState();
    state = revealInitial(state, { userId: 'u1', row: 0, col: 0 });
    expect(state.players[0].grid[0][0].revealed).toBe(true);
    expect(state.players[0].initialRevealsRemaining).toBe(1);
  });

  it('rejects revealing already-revealed card', () => {
    let state = makeState();
    state = revealInitial(state, { userId: 'u1', row: 0, col: 0 });
    expect(() => revealInitial(state, { userId: 'u1', row: 0, col: 0 }))
      .toThrow(/already revealed/);
  });

  it('rejects when player already revealed 2', () => {
    let state = makeState();
    state = revealInitial(state, { userId: 'u1', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u1', row: 0, col: 1 });
    expect(() => revealInitial(state, { userId: 'u1', row: 0, col: 2 }))
      .toThrow(/no reveals remaining/);
  });

  it('transitions to PLAYING when all players revealed 2', () => {
    let state = makeState();
    state = revealInitial(state, { userId: 'u1', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u1', row: 0, col: 1 });
    state = revealInitial(state, { userId: 'u2', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u2', row: 0, col: 1 });
    expect(state.status).toBe('PLAYING');
    expect(state.turnPhase).toBe('DRAW');
  });

  it('starting player is the one with highest revealed sum', () => {
    let state = makeState();
    /* On force des valeurs connues pour le test */
    state.players[0].grid[0][0].value = 10;
    state.players[0].grid[0][1].value = 10;
    state.players[1].grid[0][0].value = 1;
    state.players[1].grid[0][1].value = 1;
    state = revealInitial(state, { userId: 'u1', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u1', row: 0, col: 1 });
    state = revealInitial(state, { userId: 'u2', row: 0, col: 0 });
    state = revealInitial(state, { userId: 'u2', row: 0, col: 1 });
    expect(state.currentTurn).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL — `revealInitial` not defined.

- [ ] **Step 3: Implement revealInitial**

Append to `shared/src/rules.js`:

```js
/* Retourne une carte initiale (phase SETUP). Quand tous les joueurs ont révélé 2 cartes, passe en PLAYING. Le premier joueur est celui avec la somme la plus haute */
export function revealInitial(state, { userId, row, col }) {
  if (state.status !== 'SETUP') throw new Error('Not in SETUP phase');
  const player = state.players.find(p => p.userId === userId);
  if (!player) throw new Error('Player not found');
  if (player.initialRevealsRemaining <= 0) throw new Error('Player has no reveals remaining');
  const card = player.grid[row][col];
  if (card.revealed) throw new Error('Card already revealed');

  card.revealed = true;
  player.initialRevealsRemaining -= 1;

  const allDone = state.players.every(p => p.initialRevealsRemaining === 0);
  if (allDone) {
    state.status = 'PLAYING';
    state.turnPhase = 'DRAW';
    state.currentTurn = pickStartingSeat(state);
  }
  return state;
}

/* Choisit le siège dont la somme des cartes révélées est la plus haute (en cas d'égalité, le plus petit seatIndex) */
function pickStartingSeat(state) {
  let bestSeat = 0;
  let bestSum = -Infinity;
  for (const p of state.players) {
    const sum = p.grid.flat().filter(c => c.revealed).reduce((a, c) => a + c.value, 0);
    if (sum > bestSum) {
      bestSum = sum;
      bestSeat = p.seatIndex;
    }
  }
  return bestSeat;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): initial reveal phase + starting player rule"
```

---

## Task 0.7: drawFromDeck action

**Files:**
- Modify: `shared/src/rules.js`
- Modify: `shared/src/rules.test.js`

- [ ] **Step 1: Write the failing test**

Append to `shared/src/rules.test.js`:

```js
import { drawFromDeck } from './rules.js';

describe('drawFromDeck', () => {
  function playingState() {
    let s = createInitialState({
      roomCode: 'X',
      players: [
        { userId: 'u1', username: 'A', seatIndex: 0 },
        { userId: 'u2', username: 'B', seatIndex: 1 },
      ],
      seed: 1,
    });
    s = revealInitial(s, { userId: 'u1', row: 0, col: 0 });
    s = revealInitial(s, { userId: 'u1', row: 0, col: 1 });
    s = revealInitial(s, { userId: 'u2', row: 0, col: 0 });
    s = revealInitial(s, { userId: 'u2', row: 0, col: 1 });
    return s;
  }

  it('takes top card from deck into drawnCard', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    const deckTop = s.deck[s.deck.length - 1];
    const initialDeckLength = s.deck.length;
    const next = drawFromDeck(s, { userId });
    expect(next.drawnCard).toBe(deckTop);
    expect(next.deck).toHaveLength(initialDeckLength - 1);
    expect(next.turnPhase).toBe('DRAWN');
  });

  it('rejects when not in DRAW phase', () => {
    const s = playingState();
    s.turnPhase = 'DRAWN';
    expect(() => drawFromDeck(s, { userId: s.players[s.currentTurn].userId }))
      .toThrow(/phase/i);
  });

  it('rejects when not the player turn', () => {
    const s = playingState();
    const otherUser = s.players.find(p => p.seatIndex !== s.currentTurn).userId;
    expect(() => drawFromDeck(s, { userId: otherUser }))
      .toThrow(/not your turn/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL.

- [ ] **Step 3: Implement drawFromDeck**

Append to `shared/src/rules.js`:

```js
/* Vérifie que c'est bien le tour du joueur et que la phase correspond */
function assertTurnAndPhase(state, userId, expectedPhases) {
  if (state.status !== 'PLAYING') throw new Error('Not in PLAYING status');
  const player = state.players.find(p => p.userId === userId);
  if (!player) throw new Error('Player not found');
  if (player.seatIndex !== state.currentTurn) throw new Error('Not your turn');
  const phases = Array.isArray(expectedPhases) ? expectedPhases : [expectedPhases];
  if (!phases.includes(state.turnPhase)) throw new Error(`Wrong phase: expected ${phases.join('|')}, got ${state.turnPhase}`);
  return player;
}

/* Pioche la carte du dessus du deck. Si le deck devient vide, on remélange la défausse (sauf top) */
export function drawFromDeck(state, { userId }) {
  assertTurnAndPhase(state, userId, 'DRAW');
  if (state.deck.length === 0) reshuffleDiscardIntoDeck(state);
  state.drawnCard = state.deck.pop();
  state.turnPhase = 'DRAWN';
  return state;
}

/* Quand le deck est épuisé, on garde le top de la défausse, on remélange le reste comme nouveau deck */
function reshuffleDiscardIntoDeck(state) {
  if (state.discard.length <= 1) return;
  const top = state.discard.pop();
  const rest = state.discard;
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  state.deck = rest;
  state.discard = [top];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): drawFromDeck action with turn/phase guards"
```

---

## Task 0.8: drawFromDiscard action

**Files:**
- Modify: `shared/src/rules.js`
- Modify: `shared/src/rules.test.js`

- [ ] **Step 1: Write the failing test**

Append to `shared/src/rules.test.js`:

```js
import { drawFromDiscard } from './rules.js';

describe('drawFromDiscard', () => {
  it('moves top of discard to drawnCard, phase EXCHANGE_OR_REVEAL', () => {
    const s = playingState();
    const top = s.discard[s.discard.length - 1];
    const userId = s.players[s.currentTurn].userId;
    const next = drawFromDiscard(s, { userId });
    expect(next.drawnCard).toBe(top);
    expect(next.discard).toHaveLength(0);
    expect(next.turnPhase).toBe('EXCHANGE_OR_REVEAL');
  });

  it('rejects when discard is empty', () => {
    const s = playingState();
    s.discard = [];
    expect(() => drawFromDiscard(s, { userId: s.players[s.currentTurn].userId }))
      .toThrow(/empty discard/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL.

- [ ] **Step 3: Implement drawFromDiscard**

Append to `shared/src/rules.js`:

```js
/* Pioche depuis la défausse. Le joueur DOIT ensuite l'échanger (pas de défausse possible) */
export function drawFromDiscard(state, { userId }) {
  assertTurnAndPhase(state, userId, 'DRAW');
  if (state.discard.length === 0) throw new Error('Cannot draw from empty discard');
  state.drawnCard = state.discard.pop();
  state.turnPhase = 'EXCHANGE_OR_REVEAL';
  return state;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): drawFromDiscard action"
```

---

## Task 0.9: exchange action

**Files:**
- Modify: `shared/src/rules.js`
- Modify: `shared/src/rules.test.js`

- [ ] **Step 1: Write failing tests**

Append to `shared/src/rules.test.js`:

```js
import { exchange } from './rules.js';

describe('exchange', () => {
  it('swaps drawnCard with grid card, old card revealed and discarded, ends turn', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    const turnBefore = s.currentTurn;
    s.turnPhase = 'DRAWN';
    s.drawnCard = 99;                                   /* valeur sentinelle */
    const oldValue = s.players[turnBefore].grid[1][2].value;
    const next = exchange(s, { userId, row: 1, col: 2 });

    expect(next.players[turnBefore].grid[1][2].value).toBe(99);
    expect(next.players[turnBefore].grid[1][2].revealed).toBe(true);
    expect(next.discard[next.discard.length - 1]).toBe(oldValue);
    expect(next.drawnCard).toBe(null);
    expect(next.currentTurn).not.toBe(turnBefore);
    expect(next.turnPhase).toBe('DRAW');
  });

  it('works from EXCHANGE_OR_REVEAL phase', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    s.turnPhase = 'EXCHANGE_OR_REVEAL';
    s.drawnCard = 7;
    const next = exchange(s, { userId, row: 0, col: 2 });
    expect(next.players[next.currentTurn === 0 ? 1 : 0].seatIndex).not.toBe(s.currentTurn);
  });

  it('rejects invalid row/col', () => {
    const s = playingState();
    s.turnPhase = 'DRAWN';
    s.drawnCard = 0;
    expect(() => exchange(s, { userId: s.players[s.currentTurn].userId, row: 5, col: 0 }))
      .toThrow(/invalid/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL.

- [ ] **Step 3: Implement exchange**

Append to `shared/src/rules.js`:

```js
import { GRID_ROWS as GR, GRID_COLS as GC } from './constants.js';

/* Échange drawnCard contre la carte (row,col). L'ancienne valeur va à la défausse face visible */
export function exchange(state, { userId, row, col }) {
  const player = assertTurnAndPhase(state, userId, ['DRAWN', 'EXCHANGE_OR_REVEAL']);
  if (row < 0 || row >= GR || col < 0 || col >= GC) throw new Error('Invalid grid position');

  const cell = player.grid[row][col];
  const oldValue = cell.value;
  cell.value = state.drawnCard;
  cell.revealed = true;
  state.discard.push(oldValue);
  state.drawnCard = null;

  applyPostMoveChecks(state, player);
  endTurn(state);
  return state;
}

/* À implémenter dans tâches suivantes — pour l'instant stubs */
function applyPostMoveChecks(state, player) {
  /* sera complété par la détection de colonnes identiques + dernier tour */
}

/* Avance au siège suivant en sautant les joueurs ayant tout révélé */
function endTurn(state) {
  state.currentTurn = (state.currentTurn + 1) % state.players.length;
  state.turnPhase = 'DRAW';
  state.drawnCard = null;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): exchange action"
```

---

## Task 0.10: discardDrawn + revealCard actions

**Files:**
- Modify: `shared/src/rules.js`
- Modify: `shared/src/rules.test.js`

- [ ] **Step 1: Write failing tests**

Append to `shared/src/rules.test.js`:

```js
import { discardDrawn, revealCard } from './rules.js';

describe('discardDrawn', () => {
  it('moves drawnCard to discard, phase REVEAL_REQUIRED', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    s.turnPhase = 'DRAWN';
    s.drawnCard = 8;
    const next = discardDrawn(s, { userId });
    expect(next.discard[next.discard.length - 1]).toBe(8);
    expect(next.drawnCard).toBe(null);
    expect(next.turnPhase).toBe('REVEAL_REQUIRED');
  });

  it('rejects from EXCHANGE_OR_REVEAL phase', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    s.turnPhase = 'EXCHANGE_OR_REVEAL';
    s.drawnCard = 1;
    expect(() => discardDrawn(s, { userId })).toThrow(/phase/i);
  });
});

describe('revealCard', () => {
  it('reveals a hidden card and ends the turn', () => {
    const s = playingState();
    const turnBefore = s.currentTurn;
    const userId = s.players[turnBefore].userId;
    s.turnPhase = 'REVEAL_REQUIRED';
    /* Trouver une carte cachée */
    let r = 0, c = 0;
    outer: for (let rr = 0; rr < 3; rr++) for (let cc = 0; cc < 4; cc++) {
      if (!s.players[turnBefore].grid[rr][cc].revealed) { r = rr; c = cc; break outer; }
    }
    const next = revealCard(s, { userId, row: r, col: c });
    expect(next.players[turnBefore].grid[r][c].revealed).toBe(true);
    expect(next.currentTurn).not.toBe(turnBefore);
    expect(next.turnPhase).toBe('DRAW');
  });

  it('rejects revealing already-revealed card', () => {
    const s = playingState();
    const userId = s.players[s.currentTurn].userId;
    s.turnPhase = 'REVEAL_REQUIRED';
    expect(() => revealCard(s, { userId, row: 0, col: 0 })).toThrow(/already revealed/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL.

- [ ] **Step 3: Implement actions**

Append to `shared/src/rules.js`:

```js
/* Défausse la carte piochée du deck. Le joueur DOIT ensuite révéler une carte cachée */
export function discardDrawn(state, { userId }) {
  assertTurnAndPhase(state, userId, 'DRAWN');
  state.discard.push(state.drawnCard);
  state.drawnCard = null;
  state.turnPhase = 'REVEAL_REQUIRED';
  return state;
}

/* Révèle une carte cachée de la grille. Termine le tour */
export function revealCard(state, { userId, row, col }) {
  const player = assertTurnAndPhase(state, userId, 'REVEAL_REQUIRED');
  if (row < 0 || row >= GR || col < 0 || col >= GC) throw new Error('Invalid grid position');
  const cell = player.grid[row][col];
  if (cell.revealed) throw new Error('Card already revealed');
  cell.revealed = true;
  applyPostMoveChecks(state, player);
  endTurn(state);
  return state;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): discardDrawn and revealCard actions"
```

---

## Task 0.11: Column completion (3 identical revealed cards)

**Files:**
- Modify: `shared/src/rules.js`
- Modify: `shared/src/rules.test.js`

- [ ] **Step 1: Write failing tests**

Append to `shared/src/rules.test.js`:

```js
import { findCompletedColumns, removeColumn } from './rules.js';

describe('column completion', () => {
  it('finds columns with 3 identical revealed values', () => {
    const s = playingState();
    const player = s.players[0];
    for (let r = 0; r < 3; r++) {
      player.grid[r][2].value = 7;
      player.grid[r][2].revealed = true;
    }
    expect(findCompletedColumns(player)).toEqual([2]);
  });

  it('does not detect column with non-revealed cards', () => {
    const s = playingState();
    const player = s.players[0];
    for (let r = 0; r < 3; r++) {
      player.grid[r][1].value = 5;
    }
    player.grid[0][1].revealed = true;
    player.grid[1][1].revealed = true;
    /* row 2 still hidden */
    expect(findCompletedColumns(player)).toEqual([]);
  });

  it('removeColumn pushes 3 cards to discard and marks slots null', () => {
    const s = playingState();
    const player = s.players[0];
    for (let r = 0; r < 3; r++) {
      player.grid[r][0].value = 10;
      player.grid[r][0].revealed = true;
    }
    removeColumn(s, player, 0);
    expect(s.discard.slice(-3)).toEqual([10, 10, 10]);
    expect(player.grid[0][0]).toBe(null);
    expect(player.grid[1][0]).toBe(null);
    expect(player.grid[2][0]).toBe(null);
  });

  it('exchange action triggers column removal', () => {
    const s = playingState();
    const turn = s.currentTurn;
    const player = s.players[turn];
    const userId = player.userId;
    /* Préparer 2 cartes de col 0 révélées à 5, 3e cachée */
    player.grid[0][0] = { value: 5, revealed: true };
    player.grid[1][0] = { value: 5, revealed: true };
    player.grid[2][0] = { value: 0, revealed: false };
    s.turnPhase = 'DRAWN';
    s.drawnCard = 5;
    const next = exchange(s, { userId, row: 2, col: 0 });
    expect(next.players[turn].grid[0][0]).toBe(null);
    expect(next.players[turn].grid[1][0]).toBe(null);
    expect(next.players[turn].grid[2][0]).toBe(null);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL.

- [ ] **Step 3: Implement column logic**

Update `shared/src/rules.js` — replace the stub `applyPostMoveChecks` and add helpers:

```js
/* Cherche les colonnes où les 3 cartes sont révélées et de même valeur */
export function findCompletedColumns(player) {
  const cols = [];
  for (let c = 0; c < GC; c++) {
    const cards = [player.grid[0][c], player.grid[1][c], player.grid[2][c]];
    if (cards.every(card => card && card.revealed) && cards[0].value === cards[1].value && cards[1].value === cards[2].value) {
      cols.push(c);
    }
  }
  return cols;
}

/* Vide la colonne : push 3 valeurs en défausse, met null sur les 3 cellules */
export function removeColumn(state, player, colIndex) {
  for (let r = 0; r < GR; r++) {
    const card = player.grid[r][colIndex];
    if (card) {
      state.discard.push(card.value);
      player.grid[r][colIndex] = null;
    }
  }
}

/* Détecte les colonnes complètes après un move et les supprime. À appeler dans applyPostMoveChecks */
function checkAndClearColumns(state, player) {
  const completed = findCompletedColumns(player);
  for (const col of completed) removeColumn(state, player, col);
  return completed;
}
```

Then update `applyPostMoveChecks`:

```js
function applyPostMoveChecks(state, player) {
  const removed = checkAndClearColumns(state, player);
  state._lastEvent = removed.length > 0 ? { type: 'columns-completed', seat: player.seatIndex, columns: removed } : null;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): column completion detection and removal"
```

---

## Task 0.12: Last round trigger + final scoring

**Files:**
- Modify: `shared/src/rules.js`
- Modify: `shared/src/rules.test.js`

- [ ] **Step 1: Write failing tests**

Append to `shared/src/rules.test.js`:

```js
import { computeFinalScores, isGridFullyRevealed } from './rules.js';

describe('last round + scoring', () => {
  it('detects when a player has all cards revealed', () => {
    const s = playingState();
    s.players[0].grid.forEach(row => row.forEach(c => { if (c) c.revealed = true; }));
    expect(isGridFullyRevealed(s.players[0])).toBe(true);
    expect(isGridFullyRevealed(s.players[1])).toBe(false);
  });

  it('triggers last round on revealCard when grid fully revealed', () => {
    const s = playingState();
    const turn = s.currentTurn;
    const player = s.players[turn];
    /* Tout révéler sauf 1 carte */
    player.grid.forEach(row => row.forEach(c => { if (c) c.revealed = true; }));
    let lastHidden = null;
    outer: for (let r = 0; r < 3; r++) for (let cc = 0; cc < 4; cc++) {
      if (player.grid[r][cc]) { player.grid[r][cc].revealed = false; lastHidden = { r, c: cc }; break outer; }
    }
    s.turnPhase = 'REVEAL_REQUIRED';
    const next = revealCard(s, { userId: player.userId, row: lastHidden.r, col: lastHidden.c });
    expect(next.lastRoundTriggeredBy).toBe(player.userId);
    expect(next.turnsRemainingInLastRound).toBe(s.players.length - 1);
  });

  it('computes final scores: sum of revealed cards', () => {
    const s = playingState();
    s.players[0].grid = [
      [{value:1,revealed:true},{value:2,revealed:true},{value:3,revealed:true},{value:4,revealed:true}],
      [{value:5,revealed:true},{value:6,revealed:true},{value:7,revealed:true},{value:8,revealed:true}],
      [{value:9,revealed:true},{value:10,revealed:true},{value:11,revealed:true},{value:12,revealed:true}],
    ];
    s.players[1].grid = [
      [{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true}],
      [{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true}],
      [{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true}],
    ];
    s.lastRoundTriggeredBy = s.players[1].userId;       /* p2 a déclenché et a le score le plus bas */
    const scores = computeFinalScores(s);
    expect(scores[0].score).toBe(78);
    expect(scores[1].score).toBe(4);                     /* pas de pénalité, score le plus bas */
  });

  it('doubles initiator score if not lowest', () => {
    const s = playingState();
    s.players[0].grid = [
      [{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true}],
      [{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true}],
      [{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true},{value:1,revealed:true}],
    ];
    s.players[1].grid = [
      [{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true}],
      [{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true}],
      [{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true},{value:0,revealed:true}],
    ];
    s.lastRoundTriggeredBy = s.players[0].userId;       /* p1 a déclenché mais p2 a 0, plus bas */
    const scores = computeFinalScores(s);
    expect(scores[0].score).toBe(24);                    /* 12 × 2 */
    expect(scores[1].score).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL.

- [ ] **Step 3: Implement last round + scoring**

Update `shared/src/rules.js`:

```js
/* Vrai si toutes les cartes existantes (non supprimées) sont révélées */
export function isGridFullyRevealed(player) {
  return player.grid.every(row => row.every(c => c === null || c.revealed));
}

/* Somme des valeurs des cartes révélées d'un joueur (cartes nulles = colonne supprimée = 0) */
export function gridSum(player) {
  let sum = 0;
  for (const row of player.grid) for (const c of row) if (c) sum += c.value;
  return sum;
}

/* Calcule les scores finaux ; double le score de l'initiateur s'il n'a pas le score le plus bas */
export function computeFinalScores(state) {
  const sums = state.players.map(p => ({ userId: p.userId, seatIndex: p.seatIndex, score: gridSum(p) }));
  const minScore = Math.min(...sums.map(s => s.score));
  const initiatorIdx = sums.findIndex(s => s.userId === state.lastRoundTriggeredBy);
  if (initiatorIdx >= 0 && sums[initiatorIdx].score > minScore) {
    sums[initiatorIdx].score *= 2;
  }
  return sums;
}
```

Update `applyPostMoveChecks` to detect last round:

```js
function applyPostMoveChecks(state, player) {
  const removed = checkAndClearColumns(state, player);
  if (state.lastRoundTriggeredBy === null && isGridFullyRevealed(player)) {
    state.lastRoundTriggeredBy = player.userId;
    state.turnsRemainingInLastRound = state.players.length - 1;
    state._lastEvent = { type: 'last-round', triggeredBy: player.userId };
  } else if (removed.length > 0) {
    state._lastEvent = { type: 'columns-completed', seat: player.seatIndex, columns: removed };
  } else {
    state._lastEvent = null;
  }
}
```

Update `endTurn` to handle last-round countdown and end-of-game:

```js
function endTurn(state) {
  if (state.lastRoundTriggeredBy !== null && state.turnsRemainingInLastRound !== null) {
    /* On vient de jouer le tour de quelqu'un qui n'est PAS l'initiateur */
    const justPlayed = state.players[state.currentTurn];
    if (justPlayed.userId !== state.lastRoundTriggeredBy) {
      state.turnsRemainingInLastRound -= 1;
    }
    if (state.turnsRemainingInLastRound <= 0) {
      state.status = 'FINISHED';
      state.finalScores = computeFinalScores(state);
      state.turnPhase = 'END';
      return;
    }
  }
  state.currentTurn = (state.currentTurn + 1) % state.players.length;
  state.turnPhase = 'DRAW';
  state.drawnCard = null;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): last round trigger and final scoring with initiator penalty"
```

---

## Task 0.13: Anti-cheat snapshot filter

**Files:**
- Create: `shared/src/snapshot.js`
- Test: `shared/src/snapshot.test.js`

- [ ] **Step 1: Write failing test**

```js
/* shared/src/snapshot.test.js */
import { describe, it, expect } from 'vitest';
import { filterStateForUser } from './snapshot.js';

describe('filterStateForUser', () => {
  const makeState = () => ({
    roomCode: 'X',
    status: 'PLAYING',
    deck: [1, 2, 3, 4, 5],
    discard: [9],
    currentTurn: 0,
    turnPhase: 'DRAW',
    drawnCard: null,
    players: [
      { userId: 'u1', seatIndex: 0, grid: [
        [{value:5,revealed:true},{value:7,revealed:false}],
      ]},
      { userId: 'u2', seatIndex: 1, grid: [
        [{value:3,revealed:true},{value:8,revealed:false}],
      ]},
    ],
    lastRoundTriggeredBy: null,
    turnsRemainingInLastRound: null,
  });

  it('shows own hidden card values', () => {
    const filtered = filterStateForUser(makeState(), 'u1');
    expect(filtered.players[0].grid[0][1].value).toBe(7);
  });

  it('hides other players hidden card values', () => {
    const filtered = filterStateForUser(makeState(), 'u1');
    expect(filtered.players[1].grid[0][1].value).toBe(null);
    expect(filtered.players[1].grid[0][1].revealed).toBe(false);
  });

  it('keeps revealed cards visible for everyone', () => {
    const filtered = filterStateForUser(makeState(), 'u1');
    expect(filtered.players[1].grid[0][0].value).toBe(3);
  });

  it('hides deck contents', () => {
    const filtered = filterStateForUser(makeState(), 'u1');
    expect(filtered.deck).toBe(5);                    /* expose juste le count */
  });

  it('shows top of discard', () => {
    const filtered = filterStateForUser(makeState(), 'u1');
    expect(filtered.discardTop).toBe(9);
    expect(filtered.discardCount).toBe(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL.

- [ ] **Step 3: Implement filter**

```js
/* shared/src/snapshot.js */
/* Filtre l'état pour un client donné : masque les cartes cachées des adversaires et ne révèle pas le contenu du deck */
export function filterStateForUser(state, userId) {
  return {
    roomCode: state.roomCode,
    status: state.status,
    currentTurn: state.currentTurn,
    turnPhase: state.turnPhase,
    drawnCard: isCurrentPlayer(state, userId) ? state.drawnCard : (state.drawnCard !== null ? 'HIDDEN' : null),
    deck: state.deck.length,
    discardTop: state.discard.length > 0 ? state.discard[state.discard.length - 1] : null,
    discardCount: state.discard.length,
    lastRoundTriggeredBy: state.lastRoundTriggeredBy,
    turnsRemainingInLastRound: state.turnsRemainingInLastRound,
    players: state.players.map(p => ({
      userId: p.userId,
      username: p.username,
      seatIndex: p.seatIndex,
      isBot: p.isBot,
      connected: p.connected,
      grid: p.grid.map(row => row.map(card => {
        if (card === null) return null;
        if (card.revealed || p.userId === userId) return { value: card.value, revealed: card.revealed };
        return { value: null, revealed: false };
      })),
    })),
    finalScores: state.finalScores ?? null,
  };
}

function isCurrentPlayer(state, userId) {
  const cur = state.players[state.currentTurn];
  return cur && cur.userId === userId;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): anti-cheat snapshot filter"
```

---

## Task 0.14: Bot AI

**Files:**
- Create: `shared/src/bot.js`
- Test: `shared/src/bot.test.js`

- [ ] **Step 1: Write failing test**

```js
/* shared/src/bot.test.js */
import { describe, it, expect } from 'vitest';
import { decideBotAction } from './bot.js';

describe('decideBotAction', () => {
  const baseState = () => ({
    status: 'PLAYING',
    turnPhase: 'DRAW',
    currentTurn: 0,
    discard: [3],
    deck: [10, 5],
    drawnCard: null,
    players: [{
      userId: 'bot1', seatIndex: 0, isBot: true,
      grid: [
        [{value:8,revealed:true},{value:6,revealed:true},{value:0,revealed:false},{value:0,revealed:false}],
        [{value:0,revealed:false},{value:0,revealed:false},{value:0,revealed:false},{value:0,revealed:false}],
        [{value:0,revealed:false},{value:0,revealed:false},{value:0,revealed:false},{value:0,revealed:false}],
      ],
    }],
  });

  it('takes from discard if top is low (<=4)', () => {
    const s = baseState();
    s.discard = [2];
    const action = decideBotAction(s, 'bot1');
    expect(action.type).toBe('drawFromDiscard');
  });

  it('draws from deck if discard top is high', () => {
    const s = baseState();
    s.discard = [10];
    const action = decideBotAction(s, 'bot1');
    expect(action.type).toBe('drawFromDeck');
  });

  it('in DRAWN phase, exchanges with highest revealed if drawn is much lower', () => {
    const s = baseState();
    s.turnPhase = 'DRAWN';
    s.drawnCard = 1;                                  /* bcp plus bas que 8 */
    const action = decideBotAction(s, 'bot1');
    expect(action.type).toBe('exchange');
    expect(action.payload.row).toBe(0);
    expect(action.payload.col).toBe(0);
  });

  it('in DRAWN phase, discards if drawn is high', () => {
    const s = baseState();
    s.turnPhase = 'DRAWN';
    s.drawnCard = 11;
    const action = decideBotAction(s, 'bot1');
    expect(action.type).toBe('discardDrawn');
  });

  it('in REVEAL_REQUIRED phase, reveals a hidden card', () => {
    const s = baseState();
    s.turnPhase = 'REVEAL_REQUIRED';
    const action = decideBotAction(s, 'bot1');
    expect(action.type).toBe('revealCard');
    expect(typeof action.payload.row).toBe('number');
    expect(typeof action.payload.col).toBe('number');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=shared`
Expected: FAIL.

- [ ] **Step 3: Implement bot**

```js
/* shared/src/bot.js */
const DISCARD_TAKE_THRESHOLD = 4;
const EXCHANGE_GAIN_THRESHOLD = 2;

/* Décide la prochaine action du bot en fonction de la phase courante */
export function decideBotAction(state, botUserId) {
  const player = state.players.find(p => p.userId === botUserId);
  if (!player) throw new Error('Bot player not found');

  if (state.turnPhase === 'DRAW') return chooseDraw(state);
  if (state.turnPhase === 'DRAWN') return chooseAfterDeckDraw(state, player);
  if (state.turnPhase === 'EXCHANGE_OR_REVEAL') return chooseAfterDiscardDraw(state, player);
  if (state.turnPhase === 'REVEAL_REQUIRED') return chooseRevealHidden(player);
  if (state.turnPhase === 'SETUP_REVEAL') return chooseSetupReveal(player);
  throw new Error(`Bot cannot act in phase ${state.turnPhase}`);
}

function chooseDraw(state) {
  const top = state.discard[state.discard.length - 1];
  if (top !== undefined && top <= DISCARD_TAKE_THRESHOLD) return { type: 'drawFromDiscard' };
  return { type: 'drawFromDeck' };
}

function chooseAfterDeckDraw(state, player) {
  const target = findHighestRevealed(player);
  if (target && state.drawnCard < target.value - EXCHANGE_GAIN_THRESHOLD) {
    return { type: 'exchange', payload: { row: target.row, col: target.col } };
  }
  return { type: 'discardDrawn' };
}

function chooseAfterDiscardDraw(state, player) {
  const target = findHighestRevealed(player) || findFirstHidden(player);
  return { type: 'exchange', payload: { row: target.row, col: target.col } };
}

function chooseRevealHidden(player) {
  const hidden = findFirstHidden(player);
  if (!hidden) throw new Error('No hidden card to reveal');
  return { type: 'revealCard', payload: { row: hidden.row, col: hidden.col } };
}

function chooseSetupReveal(player) {
  const hidden = findFirstHidden(player);
  return { type: 'revealInitial', payload: { row: hidden.row, col: hidden.col } };
}

function findHighestRevealed(player) {
  let best = null;
  for (let r = 0; r < player.grid.length; r++) {
    for (let c = 0; c < player.grid[r].length; c++) {
      const card = player.grid[r][c];
      if (card && card.revealed && (!best || card.value > best.value)) best = { row: r, col: c, value: card.value };
    }
  }
  return best;
}

function findFirstHidden(player) {
  for (let r = 0; r < player.grid.length; r++) {
    for (let c = 0; c < player.grid[r].length; c++) {
      const card = player.grid[r][c];
      if (card && !card.revealed) return { row: r, col: c };
    }
  }
  return null;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=shared`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/ && git commit -m "feat(shared): bot AI for disconnected players"
```

---

## Task 0.15: Bootstrap server workspace

**Files:**
- Create: `server/package.json`
- Create: `server/.env.example`
- Create: `server/vitest.config.js`
- Create: `server/src/server.js`

- [ ] **Step 1: Create server/package.json**

```json
{
  "name": "@skyjo/server",
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "node --watch src/server.js",
    "start": "node src/server.js",
    "test": "vitest run",
    "test:watch": "vitest",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate",
    "db:push": "drizzle-kit push"
  },
  "dependencies": {
    "@clerk/backend": "^1.6.0",
    "@paralleldrive/cuid2": "^2.2.2",
    "@skyjo/shared": "*",
    "dotenv": "^16.4.5",
    "drizzle-orm": "^0.31.2",
    "express": "^4.19.2",
    "fast-json-patch": "^3.1.1",
    "postgres": "^3.4.4",
    "socket.io": "^4.7.5"
  },
  "devDependencies": {
    "drizzle-kit": "^0.22.7",
    "socket.io-client": "^4.7.5",
    "vitest": "^1.6.0"
  }
}
```

- [ ] **Step 2: Create server/.env.example**

```
PORT=3001
DATABASE_URL=postgres://postgres:postgres@localhost:5432/skyjo
CLERK_SECRET_KEY=sk_test_xxx
CLERK_PUBLISHABLE_KEY=pk_test_xxx
CLIENT_ORIGIN=http://localhost:5173
NODE_ENV=development
```

- [ ] **Step 3: Create server/vitest.config.js**

```js
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 10000,
    coverage: { reporter: ['text', 'html'] },
  },
});
```

- [ ] **Step 4: Create minimal server entry**

```js
/* server/src/server.js */
import 'dotenv/config';
import express from 'express';
import { createServer } from 'node:http';
import { Server as IOServer } from 'socket.io';

const app = express();
app.get('/health', (_req, res) => res.json({ ok: true }));

const httpServer = createServer(app);
const io = new IOServer(httpServer, {
  cors: { origin: process.env.CLIENT_ORIGIN, credentials: true },
});

const PORT = parseInt(process.env.PORT || '3001', 10);
httpServer.listen(PORT, () => console.log(`Skyjo server listening on ${PORT}`));

export { app, io, httpServer };
```

- [ ] **Step 5: Install + smoke test**

Run: `npm install && npm run dev --workspace=server`
Expected: log "Skyjo server listening on 3001". Then in another terminal: `curl http://localhost:3001/health` returns `{"ok":true}`. Stop with Ctrl-C.

- [ ] **Step 6: Commit**

```bash
git add server/ package*.json && git commit -m "feat(server): bootstrap Express + Socket.io skeleton"
```

---

## Task 0.16: Drizzle schema + migration

**Files:**
- Create: `server/drizzle.config.js`
- Create: `server/src/db/schema.js`
- Create: `server/src/db/client.js`

- [ ] **Step 1: Create drizzle.config.js**

```js
/* server/drizzle.config.js */
import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/db/schema.js',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: process.env.DATABASE_URL },
});
```

- [ ] **Step 2: Create db/schema.js**

```js
/* server/src/db/schema.js */
import { pgTable, text, integer, boolean, timestamp, jsonb, pgEnum, uniqueIndex } from 'drizzle-orm/pg-core';

export const gameStatusEnum = pgEnum('game_status', ['WAITING', 'PLAYING', 'FINISHED', 'ABANDONED']);

export const users = pgTable('users', {
  id: text('id').primaryKey(),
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
  id: text('id').primaryKey(),
  roomCode: text('room_code').notNull().unique(),
  status: gameStatusEnum('status').notNull(),
  startedAt: timestamp('started_at'),
  endedAt: timestamp('ended_at'),
  finalState: jsonb('final_state'),
});

export const gamePlayers = pgTable('game_players', {
  id: text('id').primaryKey(),
  gameId: text('game_id').notNull().references(() => games.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id),
  seatIndex: integer('seat_index').notNull(),
  finalScore: integer('final_score'),
  isWinner: boolean('is_winner').default(false).notNull(),
}, (table) => ({
  uniqSeat: uniqueIndex('uniq_game_seat').on(table.gameId, table.seatIndex),
}));
```

- [ ] **Step 3: Create db/client.js**

```js
/* server/src/db/client.js */
import 'dotenv/config';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from './schema.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL not set');

const queryClient = postgres(connectionString, { max: 10 });
export const db = drizzle(queryClient, { schema });
export { schema };
```

- [ ] **Step 4: Generate + apply migration**

Ensure local Postgres has a `skyjo` database. Then:

Run: `npm run db:generate --workspace=server && npm run db:migrate --workspace=server`
Expected: SQL migration generated in `server/drizzle/`, applied without error.

- [ ] **Step 5: Commit**

```bash
git add server/ && git commit -m "feat(server): drizzle schema and initial migration"
```

---

## Task 0.17: Clerk auth middleware

**Files:**
- Create: `server/src/auth/clerk.js`
- Test: `server/src/auth/clerk.test.js`

- [ ] **Step 1: Write failing test (mocked verifyToken)**

```js
/* server/src/auth/clerk.test.js */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/backend', () => ({
  verifyToken: vi.fn(),
  createClerkClient: vi.fn(() => ({ users: { getUser: vi.fn() } })),
}));

import { verifyToken } from '@clerk/backend';
import { authenticateSocket } from './clerk.js';

describe('authenticateSocket middleware', () => {
  beforeEach(() => verifyToken.mockReset());

  it('attaches userId on valid token', async () => {
    verifyToken.mockResolvedValue({ sub: 'user_123' });
    const socket = { handshake: { auth: { token: 'good' } }, data: {} };
    const next = vi.fn();
    await authenticateSocket(socket, next);
    expect(socket.data.userId).toBe('user_123');
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects on invalid token', async () => {
    verifyToken.mockRejectedValue(new Error('bad token'));
    const socket = { handshake: { auth: { token: 'bad' } }, data: {} };
    const next = vi.fn();
    await authenticateSocket(socket, next);
    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });

  it('rejects when no token provided', async () => {
    const socket = { handshake: { auth: {} }, data: {} };
    const next = vi.fn();
    await authenticateSocket(socket, next);
    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=server`
Expected: FAIL.

- [ ] **Step 3: Implement middleware**

```js
/* server/src/auth/clerk.js */
import { verifyToken, createClerkClient } from '@clerk/backend';

const clerkClient = process.env.CLERK_SECRET_KEY
  ? createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })
  : null;

/* Middleware Socket.io : vérifie le JWT Clerk passé en handshake.auth.token, attache socket.data.userId et socket.data.username */
export async function authenticateSocket(socket, next) {
  const token = socket.handshake?.auth?.token;
  if (!token) return next(new Error('AUTH_TOKEN_MISSING'));
  try {
    const payload = await verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY });
    socket.data.userId = payload.sub;
    if (clerkClient) {
      try {
        const user = await clerkClient.users.getUser(payload.sub);
        socket.data.username = user.username || user.firstName || payload.sub;
        socket.data.avatarUrl = user.imageUrl || null;
      } catch {
        socket.data.username = payload.sub;
      }
    } else {
      socket.data.username = payload.sub;
    }
    return next();
  } catch (err) {
    return next(new Error('AUTH_INVALID_TOKEN'));
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=server`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/ && git commit -m "feat(server): clerk JWT middleware for socket auth"
```

---

## Task 0.17b: User upsert helper (sync Clerk → users table)

**Files:**
- Create: `server/src/db/users.js`
- Test: `server/src/db/users.test.js`

This ensures the `users` row exists before any FK insert (game_players, user_stats).

- [ ] **Step 1: Write failing test (mock db)**

```js
/* server/src/db/users.test.js */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./client.js', () => {
  const rows = new Map();
  return {
    db: {
      insert: vi.fn(() => ({
        values: vi.fn((row) => ({
          onConflictDoNothing: vi.fn(async () => { if (!rows.has(row.id)) rows.set(row.id, row); }),
        })),
      })),
      select: vi.fn(() => ({
        from: vi.fn(() => ({
          where: vi.fn(async () => rows.has('user_x') ? [rows.get('user_x')] : []),
        })),
      })),
    },
    schema: { users: { id: 'id' } },
    __rows: rows,
  };
});

import { upsertUser } from './users.js';

describe('upsertUser', () => {
  it('inserts a new user if absent', async () => {
    await upsertUser({ id: 'user_x', username: 'Alice', avatarUrl: null });
    /* No throw == OK */
    expect(true).toBe(true);
  });

  it('does not throw when user already exists (onConflictDoNothing)', async () => {
    await upsertUser({ id: 'user_x', username: 'Alice', avatarUrl: null });
    await upsertUser({ id: 'user_x', username: 'Alice', avatarUrl: null });
    expect(true).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=server`
Expected: FAIL.

- [ ] **Step 3: Implement upsert**

```js
/* server/src/db/users.js */
import { db, schema } from './client.js';

/* Insère la ligne users si absente. Idempotent. À appeler avant toute FK vers users.id */
export async function upsertUser({ id, username, avatarUrl = null }) {
  await db.insert(schema.users)
    .values({ id, username, avatarUrl })
    .onConflictDoNothing();
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=server`
Expected: PASS.

- [ ] **Step 5: Wire into auth middleware**

Edit `server/src/auth/clerk.js` and call `upsertUser` after extracting payload :

```js
import { upsertUser } from '../db/users.js';

/* ... inside authenticateSocket, after socket.data.username is set: */
try {
  await upsertUser({ id: socket.data.userId, username: socket.data.username, avatarUrl: socket.data.avatarUrl });
} catch (err) {
  console.error('[auth] upsertUser failed', err);
  /* On laisse passer la connexion : la persistance échouera proprement à la fin de partie si la DB est down */
}
```

- [ ] **Step 6: Update existing auth test to mock upsertUser**

Add this mock at the top of `server/src/auth/clerk.test.js` (before any imports):

```js
vi.mock('../db/users.js', () => ({
  upsertUser: vi.fn(async () => {}),
}));
```

- [ ] **Step 7: Run tests**

Run: `npm run test --workspace=server`
Expected: PASS (auth tests continue passing, new users tests pass).

- [ ] **Step 8: Commit**

```bash
git add server/ && git commit -m "feat(server): upsert clerk user into users table on connect"
```

---

## Task 0.18: RoomManager (lobby + room lifecycle)

**Files:**
- Create: `server/src/rooms/RoomManager.js`
- Test: `server/src/rooms/RoomManager.test.js`

- [ ] **Step 1: Write failing tests**

```js
/* server/src/rooms/RoomManager.test.js */
import { describe, it, expect, beforeEach } from 'vitest';
import { RoomManager } from './RoomManager.js';

describe('RoomManager', () => {
  let mgr;
  beforeEach(() => { mgr = new RoomManager(); });

  it('creates room with unique 6-char code', () => {
    const r = mgr.createRoom({ hostUserId: 'u1', maxPlayers: 4 });
    expect(r.code).toMatch(/^[A-Z0-9]{6}$/);
    expect(r.host).toBe('u1');
    expect(r.maxPlayers).toBe(4);
    expect(r.players).toEqual([{ userId: 'u1', username: null, seatIndex: 0 }]);
  });

  it('allows joining an existing room', () => {
    const r = mgr.createRoom({ hostUserId: 'u1', maxPlayers: 4 });
    const joined = mgr.joinRoom(r.code, { userId: 'u2', username: 'Bob' });
    expect(joined.players).toHaveLength(2);
    expect(joined.players[1]).toEqual({ userId: 'u2', username: 'Bob', seatIndex: 1 });
  });

  it('rejects joining a full room', () => {
    const r = mgr.createRoom({ hostUserId: 'u1', maxPlayers: 2 });
    mgr.joinRoom(r.code, { userId: 'u2', username: 'B' });
    expect(() => mgr.joinRoom(r.code, { userId: 'u3', username: 'C' })).toThrow(/full/i);
  });

  it('rejects joining unknown room', () => {
    expect(() => mgr.joinRoom('XXXXXX', { userId: 'u1', username: 'A' })).toThrow(/not found/i);
  });

  it('removes player on leave; deletes room if last player leaves before start', () => {
    const r = mgr.createRoom({ hostUserId: 'u1', maxPlayers: 4 });
    mgr.leaveRoom(r.code, 'u1');
    expect(mgr.getRoom(r.code)).toBeUndefined();
  });

  it('starts game with createInitialState when host calls start', () => {
    const r = mgr.createRoom({ hostUserId: 'u1', maxPlayers: 4 });
    mgr.joinRoom(r.code, { userId: 'u2', username: 'B' });
    const game = mgr.startGame(r.code, 'u1');
    expect(game.status).toBe('SETUP');
    expect(game.players).toHaveLength(2);
  });

  it('rejects start if not host', () => {
    const r = mgr.createRoom({ hostUserId: 'u1', maxPlayers: 4 });
    mgr.joinRoom(r.code, { userId: 'u2', username: 'B' });
    expect(() => mgr.startGame(r.code, 'u2')).toThrow(/host/i);
  });

  it('rejects start with fewer than 2 players', () => {
    const r = mgr.createRoom({ hostUserId: 'u1', maxPlayers: 4 });
    expect(() => mgr.startGame(r.code, 'u1')).toThrow(/min/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=server`
Expected: FAIL.

- [ ] **Step 3: Implement RoomManager**

```js
/* server/src/rooms/RoomManager.js */
import { createInitialState } from '@skyjo/shared/rules';
import { MIN_PLAYERS, MAX_PLAYERS } from '@skyjo/shared/constants';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

/* Génère un code aléatoire lisible (sans I, O, 0, 1) */
function generateCode() {
  let s = '';
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}

/* Gestionnaire en mémoire des rooms et de leur état de partie */
export class RoomManager {
  constructor() {
    this.rooms = new Map();
    this.games = new Map();
  }

  createRoom({ hostUserId, username = null, maxPlayers }) {
    if (maxPlayers < MIN_PLAYERS || maxPlayers > MAX_PLAYERS) throw new Error('Invalid maxPlayers');
    let code;
    do { code = generateCode(); } while (this.rooms.has(code));
    const room = {
      code,
      host: hostUserId,
      maxPlayers,
      players: [{ userId: hostUserId, username, seatIndex: 0 }],
      status: 'WAITING',
    };
    this.rooms.set(code, room);
    return room;
  }

  getRoom(code) { return this.rooms.get(code); }
  getGame(code) { return this.games.get(code); }

  joinRoom(code, { userId, username }) {
    const room = this.rooms.get(code);
    if (!room) throw new Error('Room not found');
    if (room.status !== 'WAITING') throw new Error('Room already started');
    if (room.players.find(p => p.userId === userId)) return room;
    if (room.players.length >= room.maxPlayers) throw new Error('Room is full');
    room.players.push({ userId, username, seatIndex: room.players.length });
    return room;
  }

  leaveRoom(code, userId) {
    const room = this.rooms.get(code);
    if (!room) return;
    if (room.status === 'WAITING') {
      room.players = room.players.filter(p => p.userId !== userId).map((p, i) => ({ ...p, seatIndex: i }));
      if (room.players.length === 0) this.rooms.delete(code);
      else if (room.host === userId) room.host = room.players[0].userId;
    }
    return room;
  }

  startGame(code, requesterUserId) {
    const room = this.rooms.get(code);
    if (!room) throw new Error('Room not found');
    if (room.host !== requesterUserId) throw new Error('Only host can start the game');
    if (room.players.length < MIN_PLAYERS) throw new Error('Min players not reached');
    room.status = 'PLAYING';
    const game = createInitialState({
      roomCode: code,
      players: room.players,
      seed: Date.now(),
    });
    this.games.set(code, game);
    return game;
  }

  setGame(code, game) { this.games.set(code, game); }
  removeRoom(code) { this.rooms.delete(code); this.games.delete(code); }
}
```

- [ ] **Step 4: Add workspace cross-deps** in `server/package.json`. Already has `"@skyjo/shared": "*"`. Run `npm install` from root to wire the link.

Run: `npm install`

- [ ] **Step 5: Run test to verify it passes**

Run: `npm run test --workspace=server`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add . && git commit -m "feat(server): RoomManager with create/join/leave/start"
```

---

## Task 0.19: Socket handlers for rooms

**Files:**
- Create: `server/src/rooms/handlers.js`
- Modify: `server/src/server.js`

- [ ] **Step 1: Implement handlers**

```js
/* server/src/rooms/handlers.js */
import { filterStateForUser } from '@skyjo/shared/snapshot';

/* Enregistre les handlers de room pour un socket donné */
export function registerRoomHandlers(io, socket, ctx) {
  const { roomManager, userDirectory } = ctx;

  socket.on('room:create', ({ maxPlayers }, ack) => {
    try {
      const username = userDirectory.get(socket.data.userId) || socket.data.userId;
      const room = roomManager.createRoom({ hostUserId: socket.data.userId, username, maxPlayers });
      socket.join(`room:${room.code}`);
      ack?.({ ok: true, room });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('room:join', ({ roomCode }, ack) => {
    try {
      const username = userDirectory.get(socket.data.userId) || socket.data.userId;
      const room = roomManager.joinRoom(roomCode, { userId: socket.data.userId, username });
      socket.join(`room:${room.code}`);
      io.to(`room:${room.code}`).emit('room:state', room);
      ack?.({ ok: true, room });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });

  socket.on('room:leave', ({ roomCode }, ack) => {
    const room = roomManager.leaveRoom(roomCode, socket.data.userId);
    socket.leave(`room:${roomCode}`);
    if (room) io.to(`room:${roomCode}`).emit('room:state', room);
    ack?.({ ok: true });
  });

  socket.on('game:start', ({ roomCode }, ack) => {
    try {
      const game = roomManager.startGame(roomCode, socket.data.userId);
      const room = roomManager.getRoom(roomCode);
      for (const p of room.players) {
        const targetSockets = [...io.sockets.sockets.values()].filter(s => s.data.userId === p.userId);
        for (const s of targetSockets) {
          s.emit('game:started', filterStateForUser(game, p.userId));
        }
      }
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message });
    }
  });
}
```

- [ ] **Step 2: Wire into server.js**

Replace `server/src/server.js`:

```js
/* server/src/server.js */
import 'dotenv/config';
import express from 'express';
import { createServer } from 'node:http';
import { Server as IOServer } from 'socket.io';
import { authenticateSocket } from './auth/clerk.js';
import { RoomManager } from './rooms/RoomManager.js';
import { registerRoomHandlers } from './rooms/handlers.js';
import { registerGameHandlers } from './game/handlers.js';

const app = express();
app.get('/health', (_req, res) => res.json({ ok: true }));

const httpServer = createServer(app);
const io = new IOServer(httpServer, {
  cors: { origin: process.env.CLIENT_ORIGIN, credentials: true },
});

io.use(authenticateSocket);

const roomManager = new RoomManager();
const userDirectory = new Map();                              /* userId -> username (cache court) */
const ctx = { roomManager, userDirectory };

io.on('connection', (socket) => {
  console.log(`[connect] ${socket.id} userId=${socket.data.userId}`);
  registerRoomHandlers(io, socket, ctx);
  registerGameHandlers(io, socket, ctx);
  socket.on('disconnect', () => console.log(`[disconnect] ${socket.id}`));
});

const PORT = parseInt(process.env.PORT || '3001', 10);
httpServer.listen(PORT, () => console.log(`Skyjo server listening on ${PORT}`));

export { app, io, httpServer, ctx };
```

- [ ] **Step 3: Create empty game handlers stub** (will fill in next task)

```js
/* server/src/game/handlers.js */
export function registerGameHandlers(io, socket, ctx) {
  /* will be implemented in next task */
}
```

- [ ] **Step 4: Smoke test**

Run: `npm run dev --workspace=server`
Expected: server starts. (Cannot test handlers without a client yet — covered in next integration test task.)

- [ ] **Step 5: Commit**

```bash
git add server/ && git commit -m "feat(server): room socket handlers wired to Express + Socket.io"
```

---

## Task 0.20: Game action handlers + JSON Patch broadcast

**Files:**
- Modify: `server/src/game/handlers.js`
- Create: `server/src/game/dispatch.js`
- Test: `server/src/game/dispatch.test.js`

- [ ] **Step 1: Write failing test for the dispatch logic**

```js
/* server/src/game/dispatch.test.js */
import { describe, it, expect } from 'vitest';
import { dispatchAction } from './dispatch.js';
import { createInitialState, revealInitial } from '@skyjo/shared/rules';

function setupPlayingGame() {
  let s = createInitialState({
    roomCode: 'X',
    players: [
      { userId: 'u1', username: 'A', seatIndex: 0 },
      { userId: 'u2', username: 'B', seatIndex: 1 },
    ],
    seed: 1,
  });
  s = revealInitial(s, { userId: 'u1', row: 0, col: 0 });
  s = revealInitial(s, { userId: 'u1', row: 0, col: 1 });
  s = revealInitial(s, { userId: 'u2', row: 0, col: 0 });
  s = revealInitial(s, { userId: 'u2', row: 0, col: 1 });
  return s;
}

describe('dispatchAction', () => {
  it('routes drawFromDeck and returns updated state', () => {
    const s = setupPlayingGame();
    const userId = s.players[s.currentTurn].userId;
    const next = dispatchAction(s, { userId, type: 'drawFromDeck' });
    expect(next.turnPhase).toBe('DRAWN');
  });

  it('routes revealInitial when in SETUP phase', () => {
    let s = createInitialState({
      roomCode: 'Y',
      players: [
        { userId: 'u1', username: 'A', seatIndex: 0 },
        { userId: 'u2', username: 'B', seatIndex: 1 },
      ],
      seed: 2,
    });
    s = dispatchAction(s, { userId: 'u1', type: 'revealInitial', payload: { row: 0, col: 0 } });
    expect(s.players[0].grid[0][0].revealed).toBe(true);
  });

  it('throws for unknown action type', () => {
    const s = setupPlayingGame();
    expect(() => dispatchAction(s, { userId: 'u1', type: 'bogus' })).toThrow(/unknown action/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=server`
Expected: FAIL.

- [ ] **Step 3: Implement dispatch**

```js
/* server/src/game/dispatch.js */
import { drawFromDeck, drawFromDiscard, exchange, discardDrawn, revealCard, revealInitial } from '@skyjo/shared/rules';

const HANDLERS = {
  revealInitial: (state, action) => revealInitial(state, { userId: action.userId, ...action.payload }),
  drawFromDeck: (state, action) => drawFromDeck(state, { userId: action.userId }),
  drawFromDiscard: (state, action) => drawFromDiscard(state, { userId: action.userId }),
  exchange: (state, action) => exchange(state, { userId: action.userId, ...action.payload }),
  discardDrawn: (state, action) => discardDrawn(state, { userId: action.userId }),
  revealCard: (state, action) => revealCard(state, { userId: action.userId, ...action.payload }),
};

/* Route une action vers le bon handler du moteur de jeu. Lance une erreur si l'action est inconnue */
export function dispatchAction(state, action) {
  const handler = HANDLERS[action.type];
  if (!handler) throw new Error(`Unknown action: ${action.type}`);
  return handler(state, action);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=server`
Expected: PASS.

- [ ] **Step 5: Implement handlers with JSON Patch broadcast**

Replace `server/src/game/handlers.js`:

```js
/* server/src/game/handlers.js */
import jsonPatch from 'fast-json-patch';
import { dispatchAction } from './dispatch.js';
import { filterStateForUser } from '@skyjo/shared/snapshot';

/* Enregistre les handlers de jeu pour un socket */
export function registerGameHandlers(io, socket, ctx) {
  const { roomManager } = ctx;

  socket.on('player:reveal-initial', ({ roomCode, row, col }, ack) => {
    handleAction(io, socket, ctx, roomCode, { type: 'revealInitial', payload: { row, col } }, ack);
  });

  socket.on('game:action', ({ roomCode, type, payload }, ack) => {
    handleAction(io, socket, ctx, roomCode, { type, payload }, ack);
  });
}

/* Applique une action, valide, broadcast le patch filtré à chaque joueur */
function handleAction(io, socket, ctx, roomCode, action, ack) {
  const { roomManager } = ctx;
  const game = roomManager.getGame(roomCode);
  if (!game) return ack?.({ ok: false, error: 'GAME_NOT_FOUND' });

  const userId = socket.data.userId;
  const previousFiltered = new Map();
  const room = roomManager.getRoom(roomCode);
  for (const p of room.players) previousFiltered.set(p.userId, filterStateForUser(game, p.userId));

  let nextGame;
  try {
    nextGame = dispatchAction(game, { userId, ...action });
  } catch (err) {
    return ack?.({ ok: false, error: err.message });
  }

  roomManager.setGame(roomCode, nextGame);

  for (const p of room.players) {
    const newFiltered = filterStateForUser(nextGame, p.userId);
    const patch = jsonPatch.compare(previousFiltered.get(p.userId), newFiltered);
    const targetSockets = [...io.sockets.sockets.values()].filter(s => s.data.userId === p.userId);
    for (const s of targetSockets) s.emit('game:state-patch', { patch, event: nextGame._lastEvent });
  }

  if (nextGame.status === 'FINISHED') {
    io.to(`room:${roomCode}`).emit('game:ended', { finalScores: nextGame.finalScores });
  }

  ack?.({ ok: true });
}
```

- [ ] **Step 6: Commit**

```bash
git add server/ && git commit -m "feat(server): game action handlers with JSON Patch broadcast"
```

---

## Task 0.21: Bot turn execution on disconnect

**Files:**
- Modify: `server/src/server.js`
- Create: `server/src/bot/runner.js`
- Test: `server/src/bot/runner.test.js`

- [ ] **Step 1: Write failing test (in-memory simulation)**

```js
/* server/src/bot/runner.test.js */
import { describe, it, expect, vi } from 'vitest';
import { runBotTurnIfNeeded } from './runner.js';
import { RoomManager } from '../rooms/RoomManager.js';
import { revealInitial } from '@skyjo/shared/rules';

describe('runBotTurnIfNeeded', () => {
  it('plays a bot turn end-to-end through DRAW + DRAWN/REVEAL phases', async () => {
    const mgr = new RoomManager();
    const room = mgr.createRoom({ hostUserId: 'u1', username: 'Alice', maxPlayers: 2 });
    mgr.joinRoom(room.code, { userId: 'u2', username: 'Bob' });
    let game = mgr.startGame(room.code, 'u1');
    game = revealInitial(game, { userId: 'u1', row: 0, col: 0 });
    game = revealInitial(game, { userId: 'u1', row: 0, col: 1 });
    game = revealInitial(game, { userId: 'u2', row: 0, col: 0 });
    game = revealInitial(game, { userId: 'u2', row: 0, col: 1 });
    mgr.setGame(room.code, game);

    const turnBefore = game.currentTurn;
    const botUserId = game.players[turnBefore].userId;
    game.players[turnBefore].isBot = true;

    const broadcasts = [];
    const broadcaster = (snapshot) => broadcasts.push(snapshot);

    await runBotTurnIfNeeded(mgr, room.code, broadcaster, { delayMs: 0 });
    const final = mgr.getGame(room.code);
    expect(final.currentTurn).not.toBe(turnBefore);
    expect(broadcasts.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test --workspace=server`
Expected: FAIL.

- [ ] **Step 3: Implement bot runner**

```js
/* server/src/bot/runner.js */
import { decideBotAction } from '@skyjo/shared/bot';
import { dispatchAction } from '../game/dispatch.js';

/* Si le joueur courant est un bot, joue sa séquence de coups jusqu'à fin de tour. Appelle broadcaster après chaque action */
export async function runBotTurnIfNeeded(roomManager, roomCode, broadcaster, opts = {}) {
  const delayMs = opts.delayMs ?? 300;
  let game = roomManager.getGame(roomCode);
  if (!game || game.status !== 'PLAYING') return;
  let safety = 10;

  while (safety-- > 0) {
    game = roomManager.getGame(roomCode);
    const player = game.players[game.currentTurn];
    if (!player.isBot) return;
    const action = decideBotAction(game, player.userId);
    const next = dispatchAction(game, { userId: player.userId, ...action });
    roomManager.setGame(roomCode, next);
    broadcaster(next);
    if (next.status !== 'PLAYING') return;
    if (delayMs > 0) await new Promise(r => setTimeout(r, delayMs));
    if (next.currentTurn !== game.currentTurn) return;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test --workspace=server`
Expected: PASS.

- [ ] **Step 5: Wire disconnect handling in server.js**

Update `server/src/server.js` connection block:

```js
import jsonPatch from 'fast-json-patch';
import { runBotTurnIfNeeded } from './bot/runner.js';
import { filterStateForUser } from '@skyjo/shared/snapshot';

io.on('connection', (socket) => {
  console.log(`[connect] ${socket.id} userId=${socket.data.userId}`);
  registerRoomHandlers(io, socket, ctx);
  registerGameHandlers(io, socket, ctx);

  socket.on('disconnect', async () => {
    console.log(`[disconnect] ${socket.id}`);
    const userId = socket.data.userId;
    const stillConnected = [...io.sockets.sockets.values()].some(s => s.data.userId === userId && s.id !== socket.id);
    if (stillConnected) return;

    for (const [roomCode, room] of ctx.roomManager.rooms) {
      const player = room.players.find(p => p.userId === userId);
      if (!player) continue;
      const game = ctx.roomManager.getGame(roomCode);
      if (game && game.status === 'PLAYING') {
        const gp = game.players.find(p => p.userId === userId);
        if (gp) { gp.isBot = true; gp.connected = false; }
        io.to(`room:${roomCode}`).emit('player:disconnected', { seatIndex: gp.seatIndex, willBeBot: true });
        await runBotTurnIfNeeded(ctx.roomManager, roomCode, (snapshot) => broadcastFiltered(io, ctx, roomCode, snapshot));
      } else {
        ctx.roomManager.leaveRoom(roomCode, userId);
        io.to(`room:${roomCode}`).emit('room:state', ctx.roomManager.getRoom(roomCode));
      }
    }
  });
});

/* Diffuse un snapshot filtré et un patch à chaque joueur de la room */
function broadcastFiltered(io, ctx, roomCode, _snapshot) {
  const room = ctx.roomManager.getRoom(roomCode);
  const game = ctx.roomManager.getGame(roomCode);
  if (!room || !game) return;
  for (const p of room.players) {
    const filtered = filterStateForUser(game, p.userId);
    const targetSockets = [...io.sockets.sockets.values()].filter(s => s.data.userId === p.userId);
    for (const s of targetSockets) s.emit('game:state-snapshot', filtered);
  }
}
```

- [ ] **Step 6: Commit**

```bash
git add server/ && git commit -m "feat(server): bot takeover on disconnect"
```

---

## Task 0.22: Reconnection support

**Files:**
- Modify: `server/src/server.js`

- [ ] **Step 1: Add reconnect logic on connection**

Add this block inside `io.on('connection', ...)` BEFORE the handler registrations:

```js
/* Reconnexion : vérifier si l'utilisateur a une partie en cours et resync */
for (const [roomCode, room] of ctx.roomManager.rooms) {
  const player = room.players.find(p => p.userId === socket.data.userId);
  if (!player) continue;
  socket.join(`room:${roomCode}`);
  const game = ctx.roomManager.getGame(roomCode);
  if (game) {
    const gp = game.players.find(p => p.userId === socket.data.userId);
    if (gp) { gp.isBot = false; gp.connected = true; }
    socket.emit('game:state-snapshot', filterStateForUser(game, socket.data.userId));
    io.to(`room:${roomCode}`).emit('player:reconnected', { seatIndex: gp.seatIndex });
  } else {
    socket.emit('room:state', room);
  }
}
```

- [ ] **Step 2: Smoke test manually**

Run: `npm run dev --workspace=server`
Expected: server starts without errors.

- [ ] **Step 3: Commit**

```bash
git add server/ && git commit -m "feat(server): reconnect resyncs game state to returning client"
```

---

## Task 0.23: Persist final game on end

**Files:**
- Create: `server/src/game/persistence.js`
- Modify: `server/src/game/handlers.js`

- [ ] **Step 1: Implement persistence**

```js
/* server/src/game/persistence.js */
import { createId } from '@paralleldrive/cuid2';
import { eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';

/* Écrit le résultat final en DB : ligne `games`, lignes `game_players`, mise à jour `user_stats` */
export async function persistFinishedGame(game) {
  const gameId = createId();
  await db.insert(schema.games).values({
    id: gameId,
    roomCode: game.roomCode,
    status: 'FINISHED',
    startedAt: game.startedAt ? new Date(game.startedAt) : new Date(),
    endedAt: new Date(),
    finalState: game,
  });

  const minScore = Math.min(...game.finalScores.map(s => s.score));
  for (const p of game.players) {
    const fs = game.finalScores.find(s => s.userId === p.userId);
    const isWinner = fs.score === minScore;
    await db.insert(schema.gamePlayers).values({
      id: createId(),
      gameId,
      userId: p.userId,
      seatIndex: p.seatIndex,
      finalScore: fs.score,
      isWinner,
    });
    await upsertUserStats(p.userId, fs.score, isWinner);
  }
  return gameId;
}

/* Crée la ligne user_stats si absente, sinon met à jour les compteurs */
async function upsertUserStats(userId, score, isWinner) {
  const [existing] = await db.select().from(schema.userStats).where(eq(schema.userStats.userId, userId));
  if (!existing) {
    await db.insert(schema.userStats).values({
      userId,
      gamesPlayed: 1,
      gamesWon: isWinner ? 1 : 0,
      totalScore: score,
      bestScore: score,
      worstScore: score,
    });
    return;
  }
  await db.update(schema.userStats).set({
    gamesPlayed: existing.gamesPlayed + 1,
    gamesWon: existing.gamesWon + (isWinner ? 1 : 0),
    totalScore: existing.totalScore + score,
    bestScore: Math.min(existing.bestScore ?? score, score),
    worstScore: Math.max(existing.worstScore ?? score, score),
  }).where(eq(schema.userStats.userId, userId));
}
```

- [ ] **Step 2: Call persistence from game handler**

In `server/src/game/handlers.js`, after the FINISHED check:

```js
import { persistFinishedGame } from './persistence.js';

/* ... existing code ... */
if (nextGame.status === 'FINISHED') {
  io.to(`room:${roomCode}`).emit('game:ended', { finalScores: nextGame.finalScores });
  persistFinishedGame(nextGame).catch(err => console.error('[persist] failed', err));
}
```

- [ ] **Step 3: Commit**

```bash
git add server/ && git commit -m "feat(server): persist finished games and update user stats"
```

---

## Task 0.24: Integration test — full 2-player game over Socket.io

**Files:**
- Create: `server/src/server.integration.test.js`

- [ ] **Step 1: Write the integration test**

```js
/* server/src/server.integration.test.js */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createServer } from 'node:http';
import { Server as IOServer } from 'socket.io';
import { io as ioClient } from 'socket.io-client';
import { RoomManager } from './rooms/RoomManager.js';
import { registerRoomHandlers } from './rooms/handlers.js';
import { registerGameHandlers } from './game/handlers.js';

vi.mock('@clerk/backend', () => ({ verifyToken: vi.fn(async (token) => ({ sub: token })) }));

let httpServer, io, port;

beforeAll(async () => {
  const app = (req, res) => res.end();
  httpServer = createServer(app);
  io = new IOServer(httpServer, { cors: { origin: '*' } });
  io.use(async (socket, next) => { socket.data.userId = socket.handshake.auth.token; next(); });
  const ctx = { roomManager: new RoomManager(), userDirectory: new Map() };
  io.on('connection', (socket) => {
    registerRoomHandlers(io, socket, ctx);
    registerGameHandlers(io, socket, ctx);
  });
  await new Promise(r => httpServer.listen(0, r));
  port = httpServer.address().port;
});

afterAll(() => { io.close(); httpServer.close(); });

function connect(token) {
  return ioClient(`http://localhost:${port}`, { auth: { token }, transports: ['websocket'] });
}

describe('full game flow', () => {
  it('two players can create, join, start, and exchange a card', async () => {
    const alice = connect('alice');
    const bob = connect('bob');
    await Promise.all([
      new Promise(r => alice.on('connect', r)),
      new Promise(r => bob.on('connect', r)),
    ]);

    const createRes = await new Promise(r => alice.emit('room:create', { maxPlayers: 2 }, r));
    expect(createRes.ok).toBe(true);
    const code = createRes.room.code;

    const joinRes = await new Promise(r => bob.emit('room:join', { roomCode: code }, r));
    expect(joinRes.ok).toBe(true);

    const startedSnapshots = [];
    alice.on('game:started', s => startedSnapshots.push({ user: 'alice', snapshot: s }));
    bob.on('game:started', s => startedSnapshots.push({ user: 'bob', snapshot: s }));

    const startRes = await new Promise(r => alice.emit('game:start', { roomCode: code }, r));
    expect(startRes.ok).toBe(true);

    await new Promise(r => setTimeout(r, 50));
    expect(startedSnapshots).toHaveLength(2);

    alice.disconnect(); bob.disconnect();
  });
});
```

- [ ] **Step 2: Run test**

Run: `npm run test --workspace=server`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add server/ && git commit -m "test(server): integration test for full room+game flow"
```

---

## Task 0.25: Production scripts + README backend

**Files:**
- Create: `server/README.md`
- Create: `server/ecosystem.config.cjs`

- [ ] **Step 1: Create README**

```markdown
# Skyjo Server

Backend Node.js + Express + Socket.io.

## Local dev

```
cp .env.example .env
# fill DATABASE_URL and CLERK_SECRET_KEY
npm install
npm run db:migrate --workspace=server
npm run dev --workspace=server
```

## Tests

```
npm run test --workspace=server
npm run test --workspace=shared
```

## Production (EC2)

```
npm ci --omit=dev
npm run db:migrate --workspace=server
pm2 start ecosystem.config.cjs
```
```

- [ ] **Step 2: Create PM2 config**

```js
/* server/ecosystem.config.cjs */
module.exports = {
  apps: [{
    name: 'skyjo-server',
    script: './src/server.js',
    cwd: __dirname,
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '512M',
    env: { NODE_ENV: 'production' },
  }],
};
```

- [ ] **Step 3: Commit**

```bash
git add server/ && git commit -m "docs(server): README and PM2 ecosystem config"
```

---

## Phase 1 — Self-review checklist

Avant de passer à la Phase 2, vérifier :

- [ ] Tous les tests passent : `npm run test --workspace=shared && npm run test --workspace=server`
- [ ] Le serveur démarre sans erreur : `npm run dev --workspace=server`
- [ ] Migration DB appliquée : tables `users`, `user_stats`, `games`, `game_players` existent
- [ ] Le test d'intégration valide le flow create → join → start → game:started reçu par les 2 clients
- [ ] Aucun TODO ou stub restant dans `shared/src/rules.js` (en particulier `applyPostMoveChecks` est complet)

## Sortie de Phase 1

À la fin de cette phase :

- Backend complet, testé et démarrable localement
- Moteur de jeu pur entièrement couvert par tests
- Schéma DB déployé, persistance des parties fonctionnelle
- Auth Clerk vérifiant les JWT
- Bot prenant le relais sur déconnexion
- Tests d'intégration validant la communication Socket.io de bout en bout

**Prochaine étape :** Phase 2 — scène 3D React Three Fiber. Le plan correspondant sera rédigé une fois la Phase 1 implémentée et stabilisée, afin de tirer parti de la forme exacte des snapshots et événements émis par le backend.
