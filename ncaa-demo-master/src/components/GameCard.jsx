import React from 'react';
import { TeamSlot } from './TeamSlot';
import { REGION_COLORS } from '../utils/constants';
import { didCover } from '../utils/helpers';

export function GameCard({
  game,
  spreads,
  setSpreads,
  focusGame,
  setFocusGame,
  ownerAtRound,
  getOwner,
  assignments,
  isAdmin,
  tab,
  spreadInput,
  setSpreadInput,
  selectedPlayer,
  assignTeam,
  players,
}) {
  const hasScores = game.away.score != null || game.home.score != null;
  const spread = spreads[game.id] ?? game.spread;
  const winner = game.away.winner ? game.away : game.home.winner ? game.home : null;
  const loser = winner ? (winner === game.away ? game.home : game.away) : null;
  const covered =
    winner && loser && spread != null
      ? didCover(winner.score, loser.score, spread)
      : null;
  const isLive = game.inProgress;
  const isFocused = focusGame === game.id;
  const lOwner = loser ? ownerAtRound(loser.id, game.round) : null;
  const captureMsg =
    covered === false && lOwner ? `⚡ ${lOwner} captures ${winner?.name}!` : null;

  function openCard() {
    if (isFocused) {
      setFocusGame(null);
      setSpreadInput('');
    } else {
      setFocusGame(game.id);
      setSpreadInput(spread != null ? String(spread) : '');
    }
  }
  function saveSpread() {
    const v = parseFloat(spreadInput);
    if (!isNaN(v)) {
      setSpreads(p => ({ ...p, [game.id]: v }));
    }
    setFocusGame(null);
    setSpreadInput('');
  }
  function clearSpread() {
    setSpreads(p => {
      const n = { ...p };
      delete n[game.id];
      return n;
    });
    setSpreadInput('');
    setFocusGame(null);
  }

  return (
    <div style={{ position: 'relative' }}>
      {/* Card */}
      <div
        onClick={openCard}
        style={{
          width: 190,
          border: `1px solid ${isLive ? '#16a34a' : '#dde3ed'}`,
          borderLeft: `4px solid ${
            isLive ? '#16a34a' : REGION_COLORS[game.region] || '#2a3a5a'
          }`,
          borderRadius: 5,
          overflow: 'hidden',
          background: '#ffffff',
          cursor: 'pointer',
          boxShadow: '0 1px 4px #00000011',
        }}
      >
        <TeamSlot
          team={game.away}
          isWinner={game.away.winner}
          isLoser={game.home.winner}
          showScore={hasScores}
          round={game.round}
          ownerAtRound={ownerAtRound}
          getOwner={getOwner}
          assignments={assignments}
          isAdmin={isAdmin}
          tab={tab}
          selectedPlayer={selectedPlayer}
          assignTeam={assignTeam}
          players={players}
        />
        <div style={{ height: 1, background: '#e8ecf4' }} />
        <TeamSlot
          team={game.home}
          isWinner={game.home.winner}
          isLoser={game.away.winner}
          showScore={hasScores}
          round={game.round}
          ownerAtRound={ownerAtRound}
          getOwner={getOwner}
          assignments={assignments}
          isAdmin={isAdmin}
          tab={tab}
          selectedPlayer={selectedPlayer}
          assignTeam={assignTeam}
          players={players}
        />
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '3px 8px',
            background: '#f7f9fc',
            borderTop: '1px solid #e0e8f0',
          }}
        >
          <span
            style={{
              fontSize: 11,
              color: isLive ? '#1d6534' : game.completed ? '#5a6a82' : '#5a6a82',
            }}
          >
            {isLive
              ? `● ${game.statusDetail || 'LIVE'}`
              : game.completed
              ? 'FINAL'
              : game.statusDetail || 'SCHED'}
          </span>
          {spread != null ? (
            <span
              style={{
                fontSize: 10,
                color:
                  covered === true
                    ? '#1d6534'
                    : covered === false
                    ? '#b91c1c'
                    : '#5a6a82',
                fontWeight: 'bold',
              }}
            >
              {spread > 0 ? `+${spread}` : spread}
              {covered === true ? ' ✓' : covered === false ? ' ✗' : ''}
            </span>
          ) : (
            <span
              style={{
                fontSize: 11,
                color: '#5a6a82',
                cursor: 'pointer',
                textDecoration: 'underline dotted',
              }}
            >
              + spread
            </span>
          )}
        </div>
      </div>

      {/* Expanded popup */}
      {isFocused && (
        <div
          onClick={e => e.stopPropagation()}
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            zIndex: 999,
            background: '#ffffff',
            border: '1px solid #c0d0e8',
            borderRadius: 6,
            padding: 14,
            width: 260,
            boxShadow: '0 8px 32px #00000022',
            marginTop: 4,
          }}
        >
          {/* Header with close button */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <span
              style={{
                fontSize: 11,
                color: REGION_COLORS[game.region] || '#1a3a6b',
                letterSpacing: 1,
              }}
            >
              {game.region?.toUpperCase()} ·{' '}
              {game.roundLabel?.toUpperCase() || `R${game.round}`}
            </span>
            <button
              onClick={() => {
                setFocusGame(null);
                setSpreadInput('');
              }}
              style={{
                background: '#f7f9fc',
                border: '1px solid #c0d0e8',
                color: '#5a6a82',
                width: 20,
                height: 20,
                borderRadius: 3,
                cursor: 'pointer',
                fontSize: 12,
                lineHeight: 1,
                padding: 0,
                fontFamily: 'inherit',
              }}
            >
              ✕
            </button>
          </div>

          <div style={{ fontSize: 11, color: '#5a6a82', marginBottom: 6 }}>
            {game.away.name} <span style={{ color: '#5a6a82' }}>vs</span>{' '}
            {game.home.name}
          </div>

          {hasScores && (
            <div
              style={{
                fontSize: 18,
                fontWeight: 'bold',
                color: '#0d1b2a',
                marginBottom: 8,
                letterSpacing: 1,
              }}
            >
              {game.away.score} – {game.home.score}
            </div>
          )}

          {spread != null && (
            <div style={{ fontSize: 10, color: '#5a6a82', marginBottom: 8 }}>
              Spread:{' '}
              <span style={{ color: '#0d1b2a' }}>
                {spread > 0 ? `+${spread}` : spread}
              </span>
              {covered != null && (
                <span
                  style={{
                    marginLeft: 8,
                    color: covered ? '#1d6534' : '#b91c1c',
                  }}
                >
                  {covered ? '✓ Covered' : '✗ Not covered'}
                </span>
              )}
            </div>
          )}

          {captureMsg && (
            <div
              style={{
                fontSize: 11,
                color: '#c2410c',
                background: '#fff5ee',
                border: '1px solid #ffcc9944',
                borderRadius: 3,
                padding: '4px 6px',
                marginBottom: 8,
              }}
            >
              {captureMsg}
            </div>
          )}

          {/* Inline spread input — admin only */}
          {isAdmin && (
            <div
              style={{
                borderTop: '1px solid #e0e8f0',
                paddingTop: 10,
                marginTop: 4,
              }}
            >
              <div
                style={{
                  fontSize: 10,
                  color: '#5a6a82',
                  marginBottom: 5,
                  letterSpacing: 1,
                }}
              >
                SET SPREAD · negative = home favored
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="number"
                  value={spreadInput}
                  onChange={e => setSpreadInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') saveSpread();
                    if (e.key === 'Escape') {
                      setFocusGame(null);
                      setSpreadInput('');
                    }
                  }}
                  placeholder="e.g. -7 or +5"
                  style={{
                    flex: 1,
                    padding: '6px 8px',
                    background: '#f7f9fc',
                    border: '1px solid #c0d0e8',
                    borderRadius: 4,
                    color: '#0d1b2a',
                    fontSize: 11,
                    fontFamily:
                      "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
                    outline: 'none',
                  }}
                />
                <button
                  onClick={saveSpread}
                  style={{
                    background: '#1a3a6b',
                    border: 'none',
                    borderRadius: 4,
                    color: '#fff',
                    padding: '6px 10px',
                    cursor: 'pointer',
                    fontSize: 11,
                    fontWeight: 'bold',
                    fontFamily: 'inherit',
                  }}
                >
                  ✓
                </button>
                {spreads[game.id] !== undefined && (
                  <button
                    onClick={clearSpread}
                    style={{
                      background: '#fff0f0',
                      border: '1px solid #ffcccc',
                      color: '#b91c1c',
                      padding: '6px 8px',
                      borderRadius: 4,
                      cursor: 'pointer',
                      fontSize: 11,
                      fontFamily: 'inherit',
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          )}
          {!isAdmin && (
            <div
              style={{
                borderTop: '1px solid #e0e8f0',
                paddingTop: 8,
                marginTop: 4,
                fontSize: 11,
                color: '#5a6a82',
                textAlign: 'center',
              }}
            >
              🔒 Spread editing requires admin access
            </div>
          )}
        </div>
      )}
    </div>
  );
}
