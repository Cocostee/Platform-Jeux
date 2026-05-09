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
