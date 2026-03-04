import { useState, useEffect, useCallback } from 'react';
import { makeDemoGames } from './utils/makeDemoGames';
import { getLiveGames } from './utils/fetchLiveGames';
import { PlayerInput } from './utils/PlayerInput';

// components
import { RegionView } from './components/RegionView';
import { StandingsPanel } from './components/StandingsPanel';

// constants & helpers
import { PLAYER_COLORS, ROUND_LABELS, REGION_COLORS } from './utils/constants.js';
import { didCover, getColor as getColorHelper } from './utils/helpers';

// Load Inter from Google Fonts
const interLink = document.createElement('link');
interLink.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';
interLink.rel = 'stylesheet';
document.head.appendChild(interLink);

// ── Main App ─────────────────────────────────────────────────────────────────
export default function MarchMadness() {
  const [tab, setTab]             = useState("full");
  const [games, setGames]         = useState([]);
  const [loading, setLoading]     = useState(true);

  // const [players, setPlayers]           = useState([]);
  // const [assignments, setAssignments]   = useState({});  // teamId -> playerName
  // const [spreads, setSpreads]           = useState({});  // gameId -> number
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [inputValue, setInputValue]     = useState("");

  const [activeRegion, setActiveRegion] = useState("All");
  const [filterPlayer, setFilterPlayer] = useState("All");
  const [focusGame, setFocusGame]       = useState(null);
  const [spreadInput, setSpreadInput]   = useState("");

  const [players, setPlayers] = useState(() => {
    const saved = localStorage.getItem('mm_players');
    return saved ? JSON.parse(saved) : [];
  });

  const [assignments, setAssignments] = useState(() => {
    const saved = localStorage.getItem('mm_assignments');
    return saved ? JSON.parse(saved) : {};
  });

  const [spreads, setSpreads] = useState(() => {
    const saved = localStorage.getItem('mm_spreads');
    return saved ? JSON.parse(saved) : {};
  });

  // 2. ADDED: Persistence Effects
  useEffect(() => {
    localStorage.setItem('mm_players', JSON.stringify(players));
  }, [players]);

  useEffect(() => {
    localStorage.setItem('mm_assignments', JSON.stringify(assignments));
  }, [assignments]);

  useEffect(() => {
    localStorage.setItem('mm_spreads', JSON.stringify(spreads));
  }, [spreads]);

  // ── Admin auth ────────────────────────────────────────────────────────────
  const ADMIN_PASSWORD = "madness2026";
  const [isAdmin, setIsAdmin]           = useState(false);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [adminInput, setAdminInput]     = useState("");
  const [adminError, setAdminError]     = useState(false);
  // ── Load demo data on mount ───────────────────────────────────────────────
  // useEffect(() => {
  //   setGames(makeDemoGames());
  //   setLoading(false);
  // }, []);

  useEffect(() => {
    async function load() {
      try {
        const liveGames = await getLiveGames();
        if (liveGames && liveGames.length > 0) {
          setGames(liveGames);
          console.log(`Loaded ${liveGames.length} live games from ESPN`);
        } else {
          // Fallback to demo data if no live games available
          console.warn('No live games found, using demo data');
          setGames(makeDemoGames());
        }
      } catch (error) {
        console.error('Failed to load live games, falling back to demo:', error);
        setGames(makeDemoGames());
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // ── Ownership computation ─────────────────────────────────────────────────
  // Processes games in round order. Each team has a stable ID (team_ABBR).
  // Assignments map teamId -> player. Ownership updates as rounds complete.
  const ownership = (() => {
    const own = {};
    // Seed from assignments
    Object.entries(assignments).forEach(([tid, player]) => {
      own[tid] = { owner:player, capturedFrom:null };
    });
    // Process each completed game in round order
    [...games].sort((a,b) => a.round - b.round).forEach(game => {
      if (!game.completed) return;
      const winner = game.away.winner ? game.away : game.home.winner ? game.home : null;
      const loser  = winner ? (winner===game.away ? game.home : game.away) : null;
      if (!winner || !loser) return;
      const wOwner = own[winner.id]?.owner;
      const lOwner = own[loser.id]?.owner;
      if (!wOwner && !lOwner) return;
      const spread  = spreads[game.id] ?? game.spread;
      const covered = didCover(winner.score, loser.score, spread);
      if (covered === false && lOwner) {
        // Loser's owner steals the winner
        own[winner.id] = { owner:lOwner, capturedFrom:wOwner||null };
      } else if (wOwner) {
        own[winner.id] = { owner:wOwner, capturedFrom:own[winner.id]?.capturedFrom ?? null };
      }
    });
    return own;
  })();

  const getOwner = id => ownership[id]?.owner || null;
  // wrapper around imported helper so components can calculate player color
  const getColor = p => getColorHelper(players, p);

  // ── Scores: how many live teams each player currently owns ────────────────
  const scores = (() => {
    const s = {};
    players.forEach(p => s[p] = 0);
    Object.values(ownership).forEach(v => { if (v.owner && s[v.owner]!==undefined) s[v.owner]++; });
    return s;
  })();

  // ── Elimination tracking ──────────────────────────────────────────────────
  // Replay ownership game-by-game in round order. A player is eliminated the
  // moment their active team count drops to zero. We record which round that
  // happens in so we can rank who went out first.
  const eliminationInfo = (() => {
    const anyDone = games.some(g => g.completed);
    if (!anyDone) return { eliminated:[], eliminatedInRound:{} };

    // Live snapshot of ownership as we replay games
    const live = {};
    Object.entries(assignments).forEach(([tid, player]) => {
      live[tid] = player;
    });

    // Count how many active teams each player currently has
    const activeCounts = {};
    players.forEach(p => activeCounts[p] = 0);
    Object.entries(live).forEach(([, player]) => {
      if (activeCounts[player] !== undefined) activeCounts[player]++;
    });

    const eliminatedInRound = {};  // player -> round they were eliminated in

    [...games].sort((a, b) => a.round - b.round).forEach(game => {
      if (!game.completed) return;

      const winner = game.away.winner ? game.away : game.home.winner ? game.home : null;
      const loser  = winner ? (winner === game.away ? game.home : game.away) : null;
      if (!winner || !loser) return;

      const wOwner = live[winner.id];
      const lOwner = live[loser.id];
      const spread  = spreads[game.id] ?? game.spread;
      const covered = didCover(winner.score, loser.score, spread);

      // Determine if ownership of winner transfers
      if (covered === false && lOwner) {
        // Loser's owner steals the winner
        if (wOwner && activeCounts[wOwner] !== undefined) {
          // Winner's original owner loses this team
          activeCounts[wOwner]--;
          if (activeCounts[wOwner] === 0 && !eliminatedInRound[wOwner]) {
            eliminatedInRound[wOwner] = game.round;
          }
        }
        // Loser's owner gains winner, but also loses the loser
        live[winner.id] = lOwner;
        if (activeCounts[lOwner] !== undefined) {
          // They still had the loser (now lost) but gain the winner — net 0
          // Actually loser is eliminated from bracket so we just update the owner on winner
          // The loser team is gone, but lOwner's count stays same (lost loser, gained winner)
        }
      } else if (wOwner) {
        // Winner's owner keeps the team — no count change for winner's owner
      }

      // The loser team is always eliminated from the bracket
      if (lOwner && activeCounts[lOwner] !== undefined) {
        // If the capture happened above, lOwner gained winner so net = -1 + 1 = 0 change
        // If no capture, lOwner just loses the loser
        if (covered === false && lOwner) {
          // Net 0 — already handled above, don't decrement again
        } else {
          activeCounts[lOwner]--;
          if (activeCounts[lOwner] === 0 && !eliminatedInRound[lOwner]) {
            eliminatedInRound[lOwner] = game.round;
          }
        }
      }

      // Update live ownership for loser (mark as gone)
      delete live[loser.id];
    });

    const hasAssignment = p => Object.values(assignments).some(a => a === p);
    const eliminated = players.filter(p => hasAssignment(p) && eliminatedInRound[p] !== undefined);
    eliminated.sort((a, b) => eliminatedInRound[a] - eliminatedInRound[b]);

    return { eliminated, eliminatedInRound };
  })();

  const firstEliminated = eliminationInfo.eliminated[0] || null;

  // ── Player actions ────────────────────────────────────────────────────────
  const addPlayer = useCallback(() => {
    const name = inputValue.trim();
    if (!name || players.includes(name)) return;
    setPlayers(prev => [...prev, name]);
    setInputValue("");
  }, [inputValue, players]);

  const removePlayer = useCallback((name) => {
    setPlayers(prev => prev.filter(p => p!==name));
    setAssignments(prev => { const n={...prev}; Object.keys(n).forEach(k=>{if(n[k]===name)delete n[k];}); return n; });
    setSelectedPlayer(prev => prev===name ? null : prev);
  }, []);

  const assignTeam = useCallback((teamId) => {
    if (!selectedPlayer || !teamId) return;
    setAssignments(prev => ({...prev, [teamId]: selectedPlayer}));
  }, [selectedPlayer]);

  // ── Derived helpers ───────────────────────────────────────────────────────
  const allRegions = [...new Set(games.map(g => g.region))].filter(region => region && region.toLowerCase() !== "tournament").sort();
   
  const teamsByRegion = (() => {
    const map = {};
    games.filter(g=>g.round===1||g.round===0).forEach(game => {
      const reg = game.region;
      if (reg && reg.toLowerCase() === "tournament") return; // Skip tournament region
      if (!map[reg]) map[reg] = [];
      [game.away, game.home].forEach(t => {
        if (t.id && t.name!=="TBD" && !map[reg].find(x=>x.id===t.id)) map[reg].push(t);
      });
    });
    return map;
  })();

  const ownershipAtRound = (() => {
    const snap = {};
    // Round 1: use original assignments
    snap[1] = {};
    Object.entries(assignments).forEach(([tid, player]) => { snap[1][tid] = player; });

    // Replay games in order, building a snapshot before each new round starts
    const live = { ...snap[1] };
    let currentRound = 1;

    [...games].sort((a,b) => a.round - b.round).forEach(game => {
      if (!game.completed) return;
      // When we move to a new round, snapshot current ownership
      if (game.round > currentRound) {
        for (let r = currentRound + 1; r <= game.round; r++) {
          snap[r] = { ...live };
        }
        currentRound = game.round;
      }
      const winner = game.away.winner ? game.away : game.home.winner ? game.home : null;
      const loser  = winner ? (winner===game.away ? game.home : game.away) : null;
      if (!winner || !loser) return;
      const lOwner = live[loser.id];
      const spread  = spreads[game.id] ?? game.spread;
      const covered = didCover(winner.score, loser.score, spread);
      if (covered === false && lOwner) {
        live[winner.id] = lOwner;
      }
      delete live[loser.id];
    });

    // Fill in any remaining rounds not yet seen
    for (let r = currentRound + 1; r <= 6; r++) {
      if (!snap[r]) snap[r] = { ...live };
    }
    return snap;
  })();

  function ownerAtRound(teamId, round) {
    return ownershipAtRound[round]?.[teamId] ?? ownershipAtRound[1]?.[teamId] ?? null;
  }


  // ── Standings panel (used in both bracket and setup tabs) ─────────────────

  // ── Render ────────────────────────────────────────────────────────────────
  const displayRegions = activeRegion==="All"
    ? (allRegions.length>0 ? allRegions : ["South","East","West","Midwest"])
    : [activeRegion];

  return (
    <div style={{minHeight:"100vh",background:"#f0f2f5",fontFamily:"'Inter', -apple-system, BlinkMacSystemFont, sans-serif",color:"#0d1b2a"}}>

      {/* Header */}
      <div style={{background:"#0d1b2a",borderBottom:"2px solid #1a3a6b",padding:"12px 16px",position:"sticky",top:0,zIndex:100,display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}>
        <div>
          <div style={{fontSize:17,fontWeight:"700",letterSpacing:1,color:"#fff"}}>🏀 MARCH MADNESS 2026</div>
          <div style={{fontSize:11,letterSpacing:0.5,color:"#4a90d9",marginTop:2}}>SPREAD BRACKET · 2025 DEMO</div>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:6}}>
          <span style={{fontSize:10,color:"#5a6a82"}}>⚠ DEMO MODE — 2025 Tournament</span>
        </div>
        <div style={{display:"flex",gap:5,marginLeft:"auto",alignItems:"center"}}>
          {[["setup","SETUP"],["bracket","BRACKET"],["full","FULL"],["rules","RULES"]].filter(([k])=>k!=="setup"||isAdmin).map(([k,l])=>(
            <button key={k} onClick={()=>setTab(k)} style={{background:tab===k?"#4a9eff22":"none",border:`1px solid ${tab===k?"#4a90d9":"#1a3a6b"}`,color:tab===k?"#4a90d9":"#7a9cc0",padding:"4px 10px",borderRadius:4,cursor:"pointer",fontSize:10,letterSpacing:1,fontFamily:"inherit"}}>{l}</button>
          ))}
          {/* Admin lock/unlock button */}
          <button
            onClick={()=>{ if(isAdmin){setIsAdmin(false);setShowAdminLogin(false);setAdminInput("");setAdminError(false);setTab("full");} else setShowAdminLogin(v=>!v); }}
            title={isAdmin?"Lock (exit admin mode)":"Unlock admin mode"}
            style={{background:isAdmin?"#00cc6622":"none",border:`1px solid ${isAdmin?"#16a34a":"#5a6a82"}`,color:isAdmin?"#16a34a":"#7a9cc0",padding:"4px 8px",borderRadius:4,cursor:"pointer",fontSize:13,lineHeight:1,marginLeft:4}}
          >{isAdmin?"🔓":"🔒"}</button>
        </div>

        {/* Inline admin login panel */}
        {showAdminLogin && !isAdmin && (
          <div style={{width:"100%",display:"flex",alignItems:"center",gap:8,paddingTop:8,borderTop:"1px solid #1a3a6b",marginTop:4}}>
            <span style={{fontSize:11,color:"#7a9cc0",letterSpacing:0.5,whiteSpace:"nowrap"}}>ADMIN PASSWORD:</span>
            <input
              type="password"
              value={adminInput}
              autoFocus
              onChange={e=>{setAdminInput(e.target.value);setAdminError(false);}}
              onKeyDown={e=>{
                if(e.key==="Enter"){
                  if(adminInput===ADMIN_PASSWORD){setIsAdmin(true);setShowAdminLogin(false);setAdminInput("");setAdminError(false);}
                  else{setAdminError(true);setAdminInput("");}
                }
                if(e.key==="Escape"){setShowAdminLogin(false);setAdminInput("");setAdminError(false);}
              }}
              placeholder="Enter password…"
              style={{padding:"4px 8px",background:"#0d1828",border:`1px solid ${adminError?"#b91c1c":"#2a4060"}`,borderRadius:4,color:"#fff",fontSize:11,fontFamily:"'Inter', -apple-system, BlinkMacSystemFont, sans-serif",outline:"none",width:180}}
            />
            <button
              onClick={()=>{
                if(adminInput===ADMIN_PASSWORD){setIsAdmin(true);setShowAdminLogin(false);setAdminInput("");setAdminError(false);}
                else{setAdminError(true);setAdminInput("");}
              }}
              style={{background:"#1a3a6b",border:"none",borderRadius:4,color:"#fff",padding:"4px 12px",cursor:"pointer",fontSize:11,fontWeight:"bold",fontFamily:"inherit"}}
            >Unlock</button>
            {adminError && <span style={{fontSize:11,color:"#b91c1c"}}>Incorrect password</span>}
            <button onClick={()=>{setShowAdminLogin(false);setAdminInput("");setAdminError(false);}} style={{background:"none",border:"none",color:"#5a6a82",cursor:"pointer",fontSize:13,padding:"0 4px"}}>✕</button>
          </div>
        )}
      </div>

      {/* ── SETUP TAB ── */}
      {tab==="setup" && (
        <div style={{padding:24,maxWidth:1060,margin:"0 auto"}}>
          {!isAdmin && (
            <div style={{marginBottom:16,padding:"10px 14px",background:"#fef9ec",border:"1px solid #f0d060",borderRadius:6,fontSize:11,color:"#854d0e",display:"flex",alignItems:"center",gap:8}}>
              🔒 <span>View-only mode. Click the 🔒 in the header to unlock admin editing.</span>
            </div>
          )}
          <div style={{display:"grid",gridTemplateColumns:"240px 1fr 180px",gap:24}}>

            {/* Col 1: player management */}
            <div>
              <div style={{fontSize:13,letterSpacing:2,color:"#1a3a6b",marginBottom:14,fontWeight:"bold"}}>PLAYERS</div>
              {isAdmin && <PlayerInput value={inputValue} onChange={setInputValue} onAdd={addPlayer}/>}
              {players.length===0 && <div style={{fontSize:11,color:"#5a6a82",lineHeight:1.7}}>No players yet.<br/>{isAdmin?"Type a name and press Enter or +":"Ask the admin to add players."}</div>}
              {players.map((p,i) => {
                const color = PLAYER_COLORS[i%PLAYER_COLORS.length];
                const count = Object.values(assignments).filter(a=>a===p).length;
                return (
                  <div key={p} onClick={()=>isAdmin&&setSelectedPlayer(selectedPlayer===p?null:p)}
                    style={{display:"flex",alignItems:"center",gap:8,padding:"8px 10px",background:selectedPlayer===p?color+"22":"#ffffff",border:`1px solid ${selectedPlayer===p?color:"#dde3ed"}`,borderRadius:5,cursor:isAdmin?"pointer":"default",marginBottom:6,transition:"all 0.15s"}}>
                    <span style={{width:8,height:8,borderRadius:"50%",background:color,flexShrink:0}}/>
                    <span style={{flex:1,fontSize:12,color:"#0d1b2a"}}>{p}</span>
                    <span style={{fontSize:11,color:"#5a6a82"}}>{count} teams</span>
                    {isAdmin && <button onClick={e=>{e.stopPropagation();removePlayer(p);}} style={{background:"none",border:"none",color:"#5a6a82",cursor:"pointer",fontSize:12,padding:"0 2px"}}>✕</button>}
                  </div>
                );
              })}
              {isAdmin && selectedPlayer && (
                <div style={{marginTop:10,padding:10,background:"#05080f",border:`1px solid ${getColor(selectedPlayer)}55`,borderRadius:5,fontSize:11,color:"#778",lineHeight:1.5}}>
                  Click a team → assign to <strong style={{color:getColor(selectedPlayer)}}>{selectedPlayer}</strong>
                </div>
              )}
              {isAdmin && Object.keys(assignments).length>0 && (
                <button onClick={()=>setAssignments({})} style={{marginTop:14,background:"none",border:"1px solid #441111",color:"#aa4444",padding:"5px 12px",borderRadius:4,cursor:"pointer",fontSize:10,fontFamily:"inherit"}}>Clear All</button>
              )}
            </div>

            {/* Col 2: team grid */}
            <div>
              <div style={{fontSize:13,letterSpacing:2,color:"#1a3a6b",marginBottom:4,fontWeight:"bold"}}>ASSIGN TEAMS</div>
              <div style={{fontSize:11,color:"#5a6a82",marginBottom:14}}>One team per region per player.</div>
              {Object.keys(teamsByRegion).sort().map(region => {
                const regionIds = teamsByRegion[region].map(t=>t.id);
                // console.log(region, regionIds, assignments, selectedPlayer);
                const alreadyHere = selectedPlayer ? regionIds.some(tid=>assignments[tid]===selectedPlayer) : false;
                return (
                  <div key={region} style={{marginBottom:16}}>
                    <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:6}}>
                      <div style={{fontSize:11,letterSpacing:2,color:REGION_COLORS[region]||"#5a6a82"}}>{region.toUpperCase()}</div>
                      {alreadyHere && selectedPlayer && (
                        <div style={{fontSize:11,color:"#ff8c00",background:"#1a1000",border:"1px solid #ff8c0044",borderRadius:3,padding:"1px 5px"}}>{selectedPlayer} already picked here</div>
                      )}
                    </div>
                    <div style={{display:"flex",flexWrap:"wrap",gap:5}}>
                      {teamsByRegion[region].sort((a,b)=>(a.seed||99)-(b.seed||99)).map(team => {
                        const owner = assignments[team.id];
                        const color = owner ? getColor(owner) : "#0d1b2a";
                        const blocked = !!selectedPlayer && !owner && alreadyHere;
                        return (
                          <div key={team.id} onClick={()=>isAdmin&&!blocked&&!owner&&assignTeam(team.id)}
                            title={owner?`${team.name} → ${owner}`:blocked?`${selectedPlayer} already has a team in ${region}`:isAdmin&&selectedPlayer?`Assign to ${selectedPlayer}`:team.name}
                            style={{padding:"4px 8px",borderRadius:3,background:owner?color+"22":"transparent",border:`1px solid ${blocked?"#222":color}`,fontSize:11,color:owner?color:blocked?"#2a2a2a":"#5a6a82",cursor:isAdmin&&selectedPlayer&&!blocked&&!owner?"pointer":"default",opacity:blocked?0.3:1,transition:"all 0.12s"}}>
                            {team.seed} {team.abbr}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Col 3: inline standings */}
            <div>
              <div style={{fontSize:13,letterSpacing:2,color:"#1a3a6b",marginBottom:14,fontWeight:"bold"}}>LIVE STANDINGS</div>
              <StandingsPanel
                players={players}
                eliminationInfo={eliminationInfo}
                scores={scores}
                firstEliminated={firstEliminated}
                getColor={getColor}
              />
            </div>

          </div>
        </div>
      )}

      {/* ── RULES TAB ── */}
      {tab==="rules" && (
        <div style={{padding:24,maxWidth:560,margin:"0 auto"}}>
          <div style={{fontSize:12,letterSpacing:2,color:"#1a3a6b",marginBottom:14}}>HOW THE SPREAD BRACKET WORKS</div>
          {[
            ["✓ COVERS","#16a34a","Favorite wins AND covers the spread. Their owner advances normally."],
            ["✗ NO COVER","#b91c1c","Favorite wins but DOESN'T cover. The losing team's owner steals the winning team and moves on with it — look for ⚡."],
            ["UPSET","#FFD93D","Underdog wins outright = automatic cover. Winner's owner keeps them."],
            ["⚡ CAPTURED","#c2410c","A team was stolen mid-tournament due to a no-cover. The current owner may differ from the original picker."],
            ["💀 FIRST ELIMINATED","#b91c1c","The first player to lose all of their teams across all regions."],
            ["LIVE DATA","#1a3a6b","Updates every 45s from data.ncaa.com. Hit ⟳ to force refresh."],
            ["SPREADS","#A8E6CF","Pulled automatically when available. Click any game card to enter manually."],
          ].map(([t,c,d])=>(
            <div key={t} style={{marginBottom:10,padding:12,background:"#ffffff",border:`1px solid ${c}44`,borderLeft:`3px solid ${c}`,borderRadius:5,boxShadow:"0 1px 4px #00000011"}}>
              <div style={{fontSize:10,fontWeight:"bold",color:c,marginBottom:3}}>{t}</div>
              <div style={{fontSize:10,color:"#5a6a82",lineHeight:1.6}}>{d}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── BRACKET TAB ── */}
      {tab==="bracket" && (
        <div style={{display:"flex",alignItems:"flex-start"}}>

          {/* Scrollable bracket area */}
          <div style={{flex:1,padding:"12px 14px",minWidth:0,overflowX:"auto"}} onClick={()=>{if(focusGame){setFocusGame(null);setSpreadInput("");}}}>
            
            <div style={{display:"flex",gap:8,marginBottom:14,flexWrap:"wrap",alignItems:"center"}}>
              {/* Region filters */}
              <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
                {["All","South","East","West","Midwest","Final Four","Championship"].map(r=>{
                  const has=r==="All"||games.some(g=>g.region===r);
                  if(!has&&r!=="All") return null;
                  return <button key={r} onClick={e=>{e.stopPropagation();setActiveRegion(r);}} style={{background:activeRegion===r?(REGION_COLORS[r]||"#1a3a6b")+"22":"#ffffff",border:`1px solid ${activeRegion===r?(REGION_COLORS[r]||"#1a3a6b"):"#dde3ed"}`,color:activeRegion===r?(REGION_COLORS[r]||"#1a3a6b"):"#5a6a82",padding:"4px 12px",borderRadius:4,cursor:"pointer",fontSize:11,letterSpacing:1,fontFamily:"inherit",fontWeight:activeRegion===r?"bold":"normal"}}>{r.toUpperCase()}</button>;
                })}
              </div>
              {/* Player filter dropdown */}
              {players.length > 0 && (
                <div style={{display:"flex",alignItems:"center",gap:6,marginLeft:"auto"}}>
                  <span style={{fontSize:11,color:"#5a6a82",letterSpacing:1,whiteSpace:"nowrap"}}>SHOW:</span>
                  <select
                    value={filterPlayer}
                    onChange={e=>setFilterPlayer(e.target.value)}
                    style={{padding:"4px 8px",background:"#ffffff",border:"1px solid #c0d0e8",borderRadius:4,color:"#0d1b2a",fontSize:11,fontFamily:"'Inter', -apple-system, BlinkMacSystemFont, sans-serif",cursor:"pointer",outline:"none"}}
                  >
                    <option value="All">All Players</option>
                    {players.map(p=>(
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            {/* Player summary — round-by-round, shown when a specific player is selected */}
            {filterPlayer !== "All" && (() => {
              const playerColor = getColor(filterPlayer);

              // Build round-by-round team states for this player.
              // For each round, determine what happened to every team they owned entering that round.
              const allRounds = [...new Set(games.map(g => g.round))].sort((a,b) => a-b);

              // Collect every team this player owned at the start of any round
              // teamHistory: { teamId -> { team, firstRound, status, statusRound } }
              // status: "active" | "lost" | "stolen"
              const teamHistory = {};

              allRounds.forEach(round => {
                games.filter(g => g.round === round).forEach(g => {
                  [g.away, g.home].forEach(t => {
                    if (ownerAtRound(t.id, round) === filterPlayer && !teamHistory[t.id]) {
                      teamHistory[t.id] = { team: t, region: g.region, firstRound: round, status: "active", statusRound: null };
                    }
                  });
                });
              });

              // Now determine final status of each team
              Object.values(teamHistory).forEach(entry => {
                const { team } = entry;
                // Find the last completed game this team played
                const teamGames = games
                  .filter(g => g.completed && (g.away.id === team.id || g.home.id === team.id))
                  .sort((a,b) => b.round - a.round);

                const lastGame = teamGames[0];
                if (!lastGame) return; // no completed games yet

                const isWinner = lastGame.away.id === team.id ? lastGame.away.winner : lastGame.home.winner;

                if (isWinner) {
                  // Team won — check if it was stolen in the NEXT round
                  const nextRound = lastGame.round + 1;
                  const ownerNext = ownerAtRound(team.id, nextRound);
                  const ownerCurrent = ownerAtRound(team.id, lastGame.round);
                  if (ownerNext && ownerNext !== filterPlayer) {
                    // Stolen between this round and next
                    entry.status = "stolen";
                    entry.statusRound = lastGame.round; // stolen after winning round X
                  } else if (!ownerNext && ownerCurrent === filterPlayer) {
                    // Won their last game and no next round entry — still active or tournament over
                    entry.status = "active";
                    entry.statusRound = lastGame.round;
                  }
                } else {
                  // Lost outright
                  if (ownerAtRound(team.id, lastGame.round) === filterPlayer) {
                    entry.status = "lost";
                    entry.statusRound = lastGame.round;
                  }
                }
              });

              // Group by round — most recent first
              const roundEntries = allRounds.map(round => {
                const entries = Object.values(teamHistory).filter(e => {
                  return ownerAtRound(e.team.id, round) === filterPlayer;
                }).map(e => {
                  const game = games.find(g =>
                    g.round === round && (g.away.id === e.team.id || g.home.id === e.team.id)
                  );
                  let roundStatus = "scheduled";
                  let stolenBy = null;
                  if (game?.completed) {
                    const teamSide = game.away.id === e.team.id ? game.away : game.home;
                    const otherSide = game.away.id === e.team.id ? game.home : game.away;
                    if (teamSide.winner) {
                      const nextOwner = ownerAtRound(e.team.id, round + 1);
                      if (nextOwner && nextOwner !== filterPlayer) {
                        roundStatus = "stolen";
                        stolenBy = nextOwner;
                      } else {
                        roundStatus = "won";
                      }
                    } else if (otherSide.winner) {
                      roundStatus = "lost";
                    }
                  }
                  return { ...e, game, roundStatus, stolenBy };
                });
                return { round, entries };
              }).filter(r => r.entries.length > 0).reverse(); // most recent first

              const totalAlive = Object.values(teamHistory).filter(e => e.status === "active").length;
              const isEliminated = eliminationInfo.eliminatedInRound[filterPlayer] !== undefined;
              const isFirstOut = isEliminated && eliminationInfo.eliminated[0] === filterPlayer;

              const statusStyle = (s) => ({
                won:       { bg: playerColor,  text: "#fff",    label: "Won"       },
                stolen:    { bg: "#c2410c",    text: "#fff",    label: "Stolen ⚡" },
                lost:      { bg: "#b91c1c",    text: "#fff",    label: "Lost"      },
                scheduled: { bg: "#e8ecf4",    text: "#5a6a82", label: "Upcoming"  },
              }[s] || { bg: "#e8ecf4", text: "#5a6a82", label: s });

              // When eliminated: remove any rounds where ALL entries are "scheduled"
              // (they have no games to play — they're already out)
              const filteredRoundEntries = roundEntries.map(({ round, entries }) => ({
                round,
                entries: isEliminated
                  ? entries.filter(e => e.roundStatus !== "scheduled")
                  : entries,
              })).filter(({ entries }) => entries.length > 0);

              return (
                <div style={{marginBottom:20,padding:"14px 16px",background:"#ffffff",border:`2px solid ${playerColor}`,borderRadius:8,boxShadow:"0 2px 12px #00000011"}}>
                  {/* Header */}
                  <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:14,flexWrap:"wrap"}}>
                    <span style={{background:playerColor,color:"#fff",fontWeight:"bold",fontSize:13,padding:"4px 12px",borderRadius:4}}>{filterPlayer}</span>
                    {isEliminated
                      ? <span style={{fontSize:11,color:"#b91c1c",fontWeight:"bold"}}>💀 Eliminated — {ROUND_LABELS[eliminationInfo.eliminatedInRound[filterPlayer]]||"Round ?"}</span>
                      : <span style={{fontSize:11,color:"#1d6534",fontWeight:"bold"}}>✓ {totalAlive} team{totalAlive!==1?"s":""} still active</span>
                    }
                  </div>

                  {/* Season-ended message for fully eliminated players */}
                  {isEliminated && (
                    <div style={{marginBottom:14,padding:"12px 14px",borderRadius:6,background:isFirstOut?"#fef9ec":"#fff5f5",border:`1px solid ${isFirstOut?"#d4a017":"#ffcccc"}`,textAlign:"center"}}>
                      <div style={{fontSize:18,marginBottom:4}}>{isFirstOut?"🏆":"😬"}</div>
                      <div style={{fontSize:13,fontWeight:"bold",color:isFirstOut?"#854d0e":"#b91c1c",marginBottom:2}}>
                        {isFirstOut
                          ? "Congrats, you won first out!"
                          : "Your season has ended."}
                      </div>
                      <div style={{fontSize:11,color:"#5a6a82"}}>
                        {isFirstOut
                          ? "Start prepping for March Madness 2027 🎉"
                          : "Start prepping for March Madness 2027."}
                      </div>
                    </div>
                  )}

                  {/* Round-by-round rows */}
                  {filteredRoundEntries.map(({ round, entries }) => (
                    <div key={round} style={{marginBottom:12}}>
                      {/* Round label */}
                      <div style={{fontSize:10,fontWeight:"bold",letterSpacing:1,color:"#5a6a82",marginBottom:6,paddingBottom:4,borderBottom:"1px solid #e8ecf4"}}>
                        {ROUND_LABELS[round]?.toUpperCase() || `ROUND ${round}`}
                      </div>
                      {/* Team rows */}
                      <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                        {entries.map(({ team, region, roundStatus, game, stolenBy }) => {
                          const s = statusStyle(roundStatus);
                          const opp = game ? (game.away.id === team.id ? game.home : game.away) : null;
                          const borderColor = roundStatus==="won" ? playerColor+"66" : roundStatus==="stolen" ? "#c9440044" : roundStatus==="lost" ? "#cc222222" : "#e8ecf4";
                          return (
                            <div key={team.id} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 10px",background:"#f0f2f5",borderRadius:5,border:`1px solid ${borderColor}`,minWidth:200,flex:"1 1 200px",maxWidth:380}}>
                              {/* Region dot */}
                              <span style={{width:8,height:8,borderRadius:"50%",background:REGION_COLORS[region]||"#1a3a6b",flexShrink:0}} title={region}/>
                              {/* Seed + name */}
                              <span style={{fontSize:10,color:"#5a6a82",flexShrink:0,width:16,textAlign:"right"}}>{team.seed}</span>
                              <span style={{fontSize:11,fontWeight:"bold",color:"#0d1b2a",flex:1,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis"}}>
                                {team.name?.split(" ").slice(0,2).join(" ")||team.abbr}
                              </span>
                              {/* Opponent if played */}
                              {opp && game.completed && (
                                <span style={{fontSize:11,color:"#5a6a82",flexShrink:0,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis",maxWidth:80}}>
                                  vs {opp.name?.split(" ").slice(0,2).join(" ")||opp.abbr}
                                </span>
                              )}
                              {/* Status badge */}
                              <span style={{fontSize:11,padding:"2px 6px",borderRadius:3,background:s.bg,color:s.text,fontWeight:"bold",flexShrink:0,whiteSpace:"nowrap"}}>
                                {roundStatus === "stolen" && stolenBy ? `⚡ by ${stolenBy.slice(0,8)}` : s.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {filteredRoundEntries.length === 0 && !isEliminated && (
                    <div style={{fontSize:11,color:"#5a6a82",fontStyle:"italic"}}>No games found for this player yet.</div>
                  )}
                </div>
              );
            })()}
            {loading ? (
              <div style={{padding:60,textAlign:"center",color:"#5a6a82",fontSize:11,letterSpacing:3}}>
                <div style={{fontSize:28,marginBottom:14}}>🏀</div>LOADING NCAA DATA...
              </div>
            ) : (
              <div>
                {displayRegions.map(region=>{
                  // When filtering by player, only show games where they have a team
                  const regionGames = filterPlayer==="All" ? null : games.filter(g=>{
                    if(g.region!==region) return false;
                    return [g.away,g.home].some(t => ownerAtRound(t.id, g.round) === filterPlayer);
                  });
                  if(filterPlayer!=="All" && regionGames.length===0) return null;
                  return (
                    <div key={region} style={{marginBottom:28}}>
                      <div style={{fontSize:16,letterSpacing:0.5,marginBottom:12,color:REGION_COLORS[region]||"#1a3a6b",borderBottom:`2px solid ${(REGION_COLORS[region]||"#1a3a6b")}55`,paddingBottom:6,fontWeight:"bold"}}>{region.toUpperCase()} REGION</div>
                      <RegionView
                        region={region}
                        filterPlayer={filterPlayer}
                        games={games}
                        ownerAtRound={ownerAtRound}
                        getOwner={getOwner}
                        assignments={assignments}
                        isAdmin={isAdmin}
                        tab={tab}
                        selectedPlayer={selectedPlayer}
                        assignTeam={assignTeam}
                        spreads={spreads}
                        setSpreads={setSpreads}
                        focusGame={focusGame}
                        setFocusGame={setFocusGame}
                        spreadInput={spreadInput}
                        setSpreadInput={setSpreadInput}
                        players={players}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sticky standings sidebar */}
          <div style={{width:200,flexShrink:0,padding:"12px 12px 12px 0",position:"sticky",top:60,alignSelf:"flex-start"}}>
            <StandingsPanel
              players={players}
              eliminationInfo={eliminationInfo}
              scores={scores}
              firstEliminated={firstEliminated}
              getColor={getColor}
            />
          </div>

        </div>
      )}
      {/* ── FULL BRACKET TAB ── */}
      {tab==="full" && (() => {
        function MiniCard({ game }) {
          if (!game) return <div style={{width:160,height:52,background:"#f7f9fc",borderRadius:4,border:"1px solid #d0d8e8"}}/>;
          const spread  = spreads[game.id] ?? game.spread;
          const winner  = game.away.winner ? game.away : game.home.winner ? game.home : null;
          const loser   = winner ? (winner===game.away ? game.home : game.away) : null;
          const covered = winner && loser && spread!=null ? didCover(winner.score,loser.score,spread) : null;

          function MiniSlot({ team, isWinner, isLoser, round }) {
            if (!team) return null;
            const owner    = round ? ownerAtRound(team.id, round) : getOwner(team.id);
            const color    = owner ? getColor(owner) : "#0d1b2a";
            const origOwner = assignments[team.id];
            const captured  = round && owner && origOwner && owner !== origOwner;
            return (
              <div style={{display:"flex",alignItems:"center",gap:4,padding:"4px 6px",
                background:isWinner?"#f0f7f0":isLoser?"#fdf2f2":"#ffffff",
                borderLeft:`3px solid ${color}`,opacity:isLoser?0.7:1,minWidth:0}}>
                <span style={{fontSize:12,color:"#5a6a82",width:13,textAlign:"right",flexShrink:0,fontWeight:"bold"}}>{team.seed||"?"}</span>
                <span style={{fontSize:11,flex:1,fontWeight:isWinner?"bold":"normal",color:isWinner?"#0d1b2a":isLoser?"#5a6a82":"#0d1b2a",overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis"}}>
                  {team.name?.split(" ").slice(0,2).join(" ")||team.abbr||"TBD"}
                </span>
                {captured && <span style={{fontSize:10,color:"#c2410c",flexShrink:0}}>⚡</span>}
                {owner && <span style={{fontSize:11,padding:"1px 4px",borderRadius:3,background:color,color:"#ffffff",fontWeight:"bold",maxWidth:48,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis",flexShrink:0}}>{owner.slice(0,6)}</span>}
                {team.score!=null && <span style={{fontSize:11,fontWeight:"bold",minWidth:20,textAlign:"right",flexShrink:0,color:isWinner?"#1d6534":"#5a6a82"}}>{team.score}</span>}
              </div>
            );
          }

          return (
            <div onClick={e=>{e.stopPropagation();setFocusGame(focusGame===game.id?null:game.id);setSpreadInput(spread!=null?String(spread):"");}}
              style={{width:160,border:`1px solid ${game.inProgress?"#16a34a":"#dde3ed"}`,borderRadius:4,overflow:"hidden",background:"#ffffff",cursor:"pointer",flexShrink:0,boxShadow:"0 1px 3px #00000011"}}>
              <MiniSlot team={game.away} isWinner={game.away.winner} isLoser={game.home.winner} round={game.round}/>
              <div style={{height:1,background:"#e8ecf4"}}/>
              <MiniSlot team={game.home} isWinner={game.home.winner} isLoser={game.away.winner} round={game.round}/>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"2px 6px",background:"#f7f9fc",borderTop:"1px solid #e0e8f0"}}>
                <span style={{fontSize:10,color:game.inProgress?"#1d6534":game.completed?"#5a6a82":"#5a6a82"}}>
                  {game.inProgress?`● ${game.statusDetail||"LIVE"}`:game.completed?"FINAL":"SCHED"}
                </span>
                {spread!=null ? (
                  <span style={{fontSize:11,fontWeight:"bold",color:covered===true?"#1d6534":covered===false?"#b91c1c":"#5a6a82"}}>
                    {spread>0?`+${spread}`:spread}{covered===true?" ✓":covered===false?" ✗":""}
                  </span>
                ) : (
                  <span style={{fontSize:10,color:"#5a6a82"}}>+ sprd</span>
                )}
              </div>
            </div>
          );
        }

        const rg = (region, round) => games.filter(g=>g.region===region&&g.round===round);
        const ff   = games.filter(g=>g.round===5);
        const champ= games.filter(g=>g.round===6);

        // Vertical spacings to approximate traditional bracket alignment
        // R1: 8 games, R2: 4 games (double spacing), R3: 2, R4: 1
        // (removed unused helper 'col')

        const rlabel = (label, color, align="left") => (
          <div style={{fontSize:13,letterSpacing:2,color,textAlign:align,marginBottom:6,fontWeight:"bold",borderBottom:`2px solid ${color}44`,paddingBottom:4}}>{label}</div>
        );

        // Popup for full bracket
        const popup = focusGame && (() => {
          const game = games.find(g=>g.id===focusGame);
          if (!game) return null;
          const spread = spreads[game.id] ?? game.spread;
          const winner = game.away.winner?game.away:game.home.winner?game.home:null;
          const loser  = winner?(winner===game.away?game.home:game.away):null;
          const covered= winner&&loser&&spread!=null?didCover(winner.score,loser.score,spread):null;
          const lOwner = loser?getOwner(loser.id):null;
          const captureMsg = covered===false&&lOwner?`⚡ ${lOwner} captures ${winner?.name}!`:null;
          const saveS = ()=>{const v=parseFloat(spreadInput);if(!isNaN(v))setSpreads(p=>({...p,[game.id]:v}));setFocusGame(null);setSpreadInput("");};
          return (
            <div onClick={e=>e.stopPropagation()} style={{position:"fixed",top:"50%",left:"50%",transform:"translate(-50%,-50%)",zIndex:999,background:"#ffffff",border:"1px solid #c0d0e8",borderRadius:8,padding:16,width:260,boxShadow:"0 16px 64px #00000033"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                <span style={{fontSize:11,color:REGION_COLORS[game.region]||"#1a3a6b",letterSpacing:1}}>{game.region?.toUpperCase()} · R{game.round}</span>
                <button onClick={()=>{setFocusGame(null);setSpreadInput("");}} style={{background:"#f7f9fc",border:"1px solid #c0d0e8",color:"#5a6a82",width:22,height:22,borderRadius:3,cursor:"pointer",fontSize:13,lineHeight:1,padding:0}}>✕</button>
              </div>
              <div style={{fontSize:12,color:"#5a6a82",marginBottom:8}}>{game.away.name} vs {game.home.name}</div>
              {(game.away.score!=null||game.home.score!=null)&&<div style={{fontSize:20,fontWeight:"bold",color:"#0d1b2a",marginBottom:10}}>{game.away.score} – {game.home.score}</div>}
              {spread!=null&&<div style={{fontSize:11,color:"#5a6a82",marginBottom:8}}>Spread: <span style={{color:"#0d1b2a"}}>{spread>0?`+${spread}`:spread}</span>{covered!=null&&<span style={{marginLeft:8,color:covered?"#1d6534":"#b91c1c"}}>{covered?"✓ Covered":"✗ Not covered"}</span>}</div>}
              {captureMsg&&<div style={{fontSize:10,color:"#c2410c",background:"#fff5ee",border:"1px solid #ffcc9944",borderRadius:3,padding:"5px 8px",marginBottom:10}}>{captureMsg}</div>}
              <div style={{borderTop:"1px solid #e0e8f0",paddingTop:10}}>
                {isAdmin ? (<>
                  <div style={{fontSize:10,color:"#5a6a82",marginBottom:6,letterSpacing:1}}>SET SPREAD · neg = home favored</div>
                  <div style={{display:"flex",gap:6}}>
                    <input type="number" value={spreadInput} onChange={e=>setSpreadInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")saveS();if(e.key==="Escape"){setFocusGame(null);setSpreadInput("");}}} placeholder="e.g. -7" style={{flex:1,padding:"6px 8px",background:"#f7f9fc",border:"1px solid #c0d0e8",borderRadius:4,color:"#0d1b2a",fontSize:12,fontFamily:"'Inter', -apple-system, BlinkMacSystemFont, sans-serif",outline:"none"}}/>
                    <button onClick={saveS} style={{background:"#1a3a6b",border:"none",borderRadius:4,color:"#fff",padding:"6px 12px",cursor:"pointer",fontSize:13,fontWeight:"bold"}}>✓</button>
                    {spreads[game.id]!==undefined&&<button onClick={()=>{setSpreads(p=>{const n={...p};delete n[game.id];return n;});setFocusGame(null);setSpreadInput("");}} style={{background:"#fff0f0",border:"1px solid #ffcccc",color:"#b91c1c",padding:"6px 8px",borderRadius:4,cursor:"pointer"}}>✕</button>}
                  </div>
                </>) : (
                  <div style={{fontSize:11,color:"#5a6a82",textAlign:"center"}}>🔒 Spread editing requires admin access</div>
                )}
              </div>
            </div>
          );
        })();

        // ── Bracket geometry ─────────────────────────────────────────────
        // Each card is CARD_H tall with CARD_GAP between R1 cards.
        // Every subsequent round is centered between the two games it connects.
        const CARD_H = 72;   // card height (2 team rows + footer)
        const CARD_GAP = 8;  // gap between R1 cards
        const SLOT = CARD_H + CARD_GAP; // 80px per R1 slot
        const TOTAL_H = 8 * SLOT - CARD_GAP; // 632px

        // Center y of the nth card in round r (0-indexed)
        function cy(r, i) {
          if (r === 1) return i * SLOT + CARD_H / 2;
          return (cy(r-1, 2*i) + cy(r-1, 2*i+1)) / 2;
        }
        // Top y of card
        function top(r, i) { return cy(r, i) - CARD_H / 2; }

        // Render one region as an absolute-positioned bracket half
        // dir="ltr": R1 on left, R4 on right (South, West)
        // dir="rtl": R1 on right, R4 on left (East, Midwest)
        const COL_W = 168; // card width + column gap
        const NUM_ROUNDS = 4;

        function RegionHalf({ region, dir, filterPlayer="All" }) {
          const cols = [];
          for (let r = 1; r <= NUM_ROUNDS; r++) {
            const games = rg(region, r);
            const colIndex = dir === "ltr" ? r - 1 : NUM_ROUNDS - r;
            const x = colIndex * COL_W;
            games.forEach((g, i) => {
              const involved = filterPlayer === "All" ||
                [g.away, g.home].some(t => ownerAtRound(t.id, r) === filterPlayer);
              cols.push(
                <div key={`${r}-${i}`} style={{
                  position:"absolute",
                  left: x,
                  top: top(r, i),
                  width: 160,
                  opacity: involved ? 1 : 0.2,
                  transition: "opacity 0.15s",
                }}>
                  <MiniCard game={g}/>
                </div>
              );
            });
          }
          return (
            <div style={{position:"relative", width: NUM_ROUNDS * COL_W, height: TOTAL_H, flexShrink:0}}>
              {cols}
            </div>
          );
        }

        // FF/Champ vertical center (not currently used)
        // const ffTop0  = top(4, 0) - SLOT * 4 - CARD_H - 16; // south elite 8 top within full layout
        // We'll just position FF/champ by centering in the total height
        // const ffCenter = TOTAL_H / 2;

        return (
          <div style={{padding:"16px 12px", overflowX:"auto"}} onClick={()=>{if(focusGame){setFocusGame(null);setSpreadInput("");}}}>

            {/* Title row with player filter */}
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12,minWidth: NUM_ROUNDS*COL_W*2 + 220}}>
              <span style={{fontSize:15,fontWeight:"bold",letterSpacing:2,color:"#0d1b2a"}}>🏀 FULL BRACKET 2026</span>
              {players.length > 0 && (
                <div style={{display:"flex",alignItems:"center",gap:6}}>
                  <span style={{fontSize:11,color:"#5a6a82",letterSpacing:1}}>SHOW:</span>
                  <select
                    value={filterPlayer}
                    onChange={e=>setFilterPlayer(e.target.value)}
                    onClick={e=>e.stopPropagation()}
                    style={{padding:"4px 8px",background:"#ffffff",border:"1px solid #c0d0e8",borderRadius:4,color:"#0d1b2a",fontSize:11,fontFamily:"'Inter', -apple-system, BlinkMacSystemFont, sans-serif",cursor:"pointer",outline:"none"}}
                  >
                    <option value="All">All Players</option>
                    {players.map(p=><option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              )}
            </div>

            {/* Main bracket row */}
            <div style={{display:"flex", alignItems:"flex-start", gap:0, minWidth:"max-content"}}>

              {/* LEFT HALF: South (top) + West (bottom) stacked */}
              <div style={{display:"flex",flexDirection:"column",gap:24,flexShrink:0}}>
                <div>
                  {rlabel("SOUTH", REGION_COLORS.South)}
                  <RegionHalf region="South" dir="ltr" filterPlayer={filterPlayer}/>
                </div>
                <div>
                  {rlabel("WEST", REGION_COLORS.West)}
                  <RegionHalf region="West" dir="ltr" filterPlayer={filterPlayer}/>
                </div>
              </div>

              {/* CENTER: Final Four + Championship */}
              <div style={{
                display:"flex", flexDirection:"column", alignItems:"center",
                justifyContent:"center", gap:10, flexShrink:0, width:220,
                height: TOTAL_H * 2 + 24 + 22 + 22,
                paddingTop: 22,
              }}>
                <div style={{fontSize:11,fontWeight:"bold",letterSpacing:2,color:"#854d0e",marginBottom:4}}>FINAL FOUR</div>
                {ff[0] && (
                  <div style={{opacity: filterPlayer==="All" || [ff[0].away,ff[0].home].some(t=>ownerAtRound(t.id,5)===filterPlayer) ? 1 : 0.2, transition:"opacity 0.15s"}}>
                    <MiniCard game={ff[0]}/>
                  </div>
                )}
                <div style={{height:8}}/>
                <div style={{fontSize:11,fontWeight:"bold",letterSpacing:2,color:"#7c5cbf",margin:"4px 0"}}>🏆 CHAMPIONSHIP</div>
                {champ[0] && (
                  <div style={{opacity: filterPlayer==="All" || [champ[0].away,champ[0].home].some(t=>ownerAtRound(t.id,6)===filterPlayer) ? 1 : 0.2, transition:"opacity 0.15s"}}>
                    <MiniCard game={champ[0]}/>
                  </div>
                )}
                <div style={{height:8}}/>
                {ff[1] && (
                  <div style={{opacity: filterPlayer==="All" || [ff[1].away,ff[1].home].some(t=>ownerAtRound(t.id,5)===filterPlayer) ? 1 : 0.2, transition:"opacity 0.15s"}}>
                    <MiniCard game={ff[1]}/>
                  </div>
                )}
              </div>

              {/* RIGHT HALF: East (top) + Midwest (bottom) stacked, RTL */}
              <div style={{display:"flex",flexDirection:"column",gap:24,flexShrink:0}}>
                <div>
                  {rlabel("EAST", REGION_COLORS.East, "right")}
                  <RegionHalf region="East" dir="rtl" filterPlayer={filterPlayer}/>
                </div>
                <div>
                  {rlabel("MIDWEST", REGION_COLORS.Midwest, "right")}
                  <RegionHalf region="Midwest" dir="rtl" filterPlayer={filterPlayer}/>
                </div>
              </div>

            </div>
            {popup}
          </div>
        );
      })()}
    </div>
  );
}
