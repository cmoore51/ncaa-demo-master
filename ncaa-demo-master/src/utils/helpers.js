// helper functions shared in multiple components
import { PLAYER_COLORS, PROXIES } from './constants';

export async function fetchWithProxy(url) {
  for (const proxy of PROXIES) {
    try {
      const res = await fetch(proxy + encodeURIComponent(url));
      if (res.ok) {
        const text = await res.text();
        if (text && text.trim().startsWith("{")) return JSON.parse(text);
      }
    } catch {}
  }
  return null;
}

export function didCover(winScore, loseScore, spread) {
  if (spread == null) return null;
  if (spread < 0) return (winScore - loseScore) > Math.abs(spread);
  return true;
}

// pick a deterministic color for a player name based on the list of players
export function getColor(players, playerName) {
  const i = players.indexOf(playerName);
  return i >= 0 ? PLAYER_COLORS[i % PLAYER_COLORS.length] : "#5a6a82";
}
