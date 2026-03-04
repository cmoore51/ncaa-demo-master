import React from 'react';
import { GameCard } from './GameCard';
import { ROUND_LABELS } from '../utils/constants';

// region-specific view of bracket
export function RegionView({
  region,
  filterPlayer = 'All',
  games,
  ownerAtRound,
  getOwner,
  assignments,
  isAdmin,
  tab,
  selectedPlayer,
  assignTeam,
  spreads,
  setSpreads,
  focusGame,
  setFocusGame,
  spreadInput,
  setSpreadInput,
  players,
}) {
  const rounds = [...new Set(games.filter(g => g.region === region).map(g => g.round))].sort((a, b) => a - b);

  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      {rounds.map(round => {
        const rGames = games.filter(g => g.region === region && g.round === round);
        return (
          <div key={round} style={{ flexShrink: 0 }}>
            <div
              style={{
                fontSize: 13,
                letterSpacing: 0,
                color: '#5a6a82',
                textAlign: 'center',
                marginBottom: 8,
                fontWeight: '600',
              }}
            >
              {ROUND_LABELS[round] || `R${round}`}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {rGames.map(g => {
                const involved =
                  filterPlayer === 'All' ||
                  [g.away, g.home].some(t => ownerAtRound(t.id, round) === filterPlayer);
                return (
                  <div key={g.id} style={{ opacity: involved ? 1 : 0.2, transition: 'opacity 0.15s' }}>
                    <GameCard
                      game={g}
                      spreads={spreads}
                      setSpreads={setSpreads}
                      focusGame={focusGame}
                      setFocusGame={setFocusGame}
                      ownerAtRound={ownerAtRound}
                      getOwner={getOwner}
                      assignments={assignments}
                      isAdmin={isAdmin}
                      tab={tab}
                      spreadInput={spreadInput}
                      setSpreadInput={setSpreadInput}
                      selectedPlayer={selectedPlayer}
                      assignTeam={assignTeam}
                      players={players}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
