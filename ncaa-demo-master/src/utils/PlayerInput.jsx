import { memo } from 'react';

// ── Stable PlayerInput outside App so it never remounts ──────────────────────
export const PlayerInput = memo(({ value, onChange, onAdd }) => (
  <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
    <input
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
      onKeyDown={e => { if (e.key === "Enter") onAdd(); }}
      placeholder="Enter player name..."
      style={{
        flex: 1, padding: "10px 12px",
        background: "#ffffff", border: "2px solid #c0d0e8",
        borderRadius: 6,
        fontSize: 13, fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif", outline: "none", color: "#0d1b2a",
      }} />
    <button onClick={onAdd} style={{
      padding: "10px 18px", background: "#4a90d9",
      border: "none", borderRadius: 6, color: "#000",
      fontSize: 18, fontWeight: "bold", cursor: "pointer", flexShrink: 0,
    }}>+</button>
  </div>
));
