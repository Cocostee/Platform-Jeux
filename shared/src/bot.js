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
