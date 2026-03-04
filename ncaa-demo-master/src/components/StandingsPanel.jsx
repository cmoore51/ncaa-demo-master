import React from 'react';
import { ROUND_LABELS } from '../utils/constants';

export function StandingsPanel({
  players,
  eliminationInfo,
  scores,
  firstEliminated,
  getColor,
}) {
  if (players.length === 0) return null;
  const elim = eliminationInfo.eliminated;
  const active = players.filter(p => !elim.includes(p)).sort((a, b) => (scores[b] || 0) - (scores[a] || 0));

  const box = {
    background: '#ffffff',
    border: '1px solid #d0dcea',
    borderRadius: 6,
    padding: 10,
    boxShadow: '0 2px 12px #00000011',
    width: '100%',
  };

  return (
    <div style={box}>
      <div
        style={{
          fontSize: 11,
          letterSpacing: 2,
          color: '#1a3a6b',
          marginBottom: 8,
          fontWeight: 'bold',
        }}
      >
        STANDINGS
      </div>

      {active.length === 0 && elim.length === 0 && (
        <div style={{ fontSize: 11, color: '#5a6a82' }}>No teams assigned yet.</div>
      )}

      {active.map((p, i) => (
        <div
          key={p}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            marginBottom: 5,
          }}
        >
          <span style={{ fontSize: 11, color: '#5a6a82', width: 12 }}>{i + 1}</span>
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: getColor(p),
              flexShrink: 0,
            }}
          />
          <span
            style={{
              flex: 1,
              fontSize: 12,
              color: '#0d1b2a',
              overflow: 'hidden',
              whiteSpace: 'nowrap',
              textOverflow: 'ellipsis',
            }}
          >
            {p}
          </span>
          <span
            style={{
              fontSize: 13,
              fontWeight: '700',
              color: getColor(p),
            }}
          >
            {scores[p] || 0}
          </span>
        </div>
      ))}

      {elim.length > 0 && (
        <>
          <div
            style={{
              borderTop: '1px solid #e0e8f0',
              margin: '8px 0 7px',
              paddingTop: 7,
              fontSize: 10,
              letterSpacing: 2,
              color: '#b91c1c',
              fontWeight: 'bold',
            }}
          >
            ELIMINATED
          </div>
          {elim.map((p, i) => (
            <div
              key={p}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                marginBottom: 5,
              }}
            >
              <span
                style={{
                  fontSize: 10,
                  width: 12,
                  flexShrink: 0,
                }}
              >
                {i === 0 ? '💀' : '✕'}
              </span>
              <span
                style={{
                  flex: 1,
                  fontSize: 10,
                  color: i === 0 ? '#b91c1c' : '#5a6a82',
                  textDecoration: 'line-through',
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  textOverflow: 'ellipsis',
                }}
              >
                {p}
              </span>
              <span
                style={{
                  fontSize: 11,
                  color: '#5a6a82',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                }}
              >
                {ROUND_LABELS[eliminationInfo.eliminatedInRound[p]] ||
                  `R${eliminationInfo.eliminatedInRound[p] || 0}`}
              </span>
            </div>
          ))}
        </>
      )}

      {firstEliminated && (
        <div
          style={{
            marginTop: 10,
            padding: '8px 10px',
            background: '#fff5f5',
            border: '1px solid #ffcccc',
            borderRadius: 5,
            textAlign: 'center',
          }}
        >
          <div
            style={{
              fontSize: 11,
              color: '#b91c1c',
              letterSpacing: 1,
              marginBottom: 3,
            }}
          >
            💀 FIRST ELIMINATED
          </div>
          <div
            style={{
              fontSize: 13,
              fontWeight: 'bold',
              color: '#cc1111',
            }}
          >
            {firstEliminated}
          </div>
          <div
            style={{
              fontSize: 10,
              color: '#aa6655',
              marginTop: 3,
            }}
          >
            last team out in{' '}
            {ROUND_LABELS[eliminationInfo.eliminatedInRound[firstEliminated]] ||
              'Round ?'}
          </div>
        </div>
      )}
    </div>
  );
}
