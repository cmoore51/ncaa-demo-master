import React from 'react';
import { getColor } from '../utils/helpers';

export function TeamSlot({
  team,
  isWinner,
  isLoser,
  showScore,
  round,
  ownerAtRound,
  getOwner,
  assignments,
  isAdmin,
  tab,
  selectedPlayer,
  assignTeam,
  players,
}) {
  if (!team) return null;

  // determine owner based on current round or final ownership
  const owner = round ? ownerAtRound(team.id, round) : getOwner(team.id);
  const color = owner ? getColor(players, owner) : '#1e2d42';
  const origOwner = assignments[team.id];
  const captured = round && owner && origOwner && owner !== origOwner;
  const canAssign =
    isAdmin && tab === 'setup' && selectedPlayer && team.id && team.name !== 'TBD';

  return (
    <div
      onClick={e => {
        if (canAssign) {
          e.stopPropagation();
          assignTeam(team.id);
        }
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '6px 9px',
        background: isWinner ? '#f0f7f0' : isLoser ? '#fdf2f2' : '#ffffff',
        borderLeft: `4px solid ${color}`,
        opacity: isLoser ? 0.75 : 1,
        cursor: canAssign ? 'pointer' : 'default',
        minWidth: 0,
      }}
    >
      <span
        style={{
          fontSize: 12,
          color: '#5a6a82',
          width: 16,
          textAlign: 'right',
          flexShrink: 0,
          fontWeight: 'bold',
        }}
      >
        {team.seed || '?'}
      </span>
      <span
        style={{
          fontSize: 13,
          flex: 1,
          fontWeight: isWinner ? 'bold' : 'normal',
          color: isWinner ? '#0d1b2a' : isLoser ? '#5a6a82' : '#0d1b2a',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis',
        }}
      >
        {team.name?.split(' ').slice(0, 2).join(' ') || team.abbr || 'TBD'}
      </span>
      {captured && (
        <span
          style={{ fontSize: 11, color: '#c2410c', flexShrink: 0 }}
          title={`Captured from ${captured}`}
        >
          ⚡
        </span>
      )}
      {owner && (
        <span
          style={{
            fontSize: 10,
            padding: '1px 5px',
            borderRadius: 3,
            background: color,
            color: '#ffffff',
            fontWeight: 'bold',
            maxWidth: 60,
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
            flexShrink: 0,
          }}
        >
          {owner.slice(0, 7)}
        </span>
      )}
      {showScore && team.score != null && (
        <span
          style={{
            fontSize: 13,
            fontWeight: 'bold',
            minWidth: 22,
            textAlign: 'right',
            flexShrink: 0,
            color: isWinner ? '#1d6534' : '#5a6a82',
          }}
        >
          {team.score}
        </span>
      )}
      {isWinner && (
        <span style={{ fontSize: 11, color: '#22c55e', flexShrink: 0 }}>▶</span>
      )}
    </div>
  );
}
