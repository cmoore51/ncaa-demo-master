import { ROUND_LABELS } from './constants';

export async function getLiveGames() {
  // 2025 data
  const url = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?dates=20250318-20250408&groups=50&limit=500";
  
  //2026 data
  //const url = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?dates=20260318-20260408&groups=50&limit=500";

  try {
    const response = await fetch(url);
    const data = await response.json();

    return data.events.filter(event => {
      // Only include games from NCAA National Championship tournament
      const note = event.competitions[0].notes?.[0]?.headline || "";
      return note.includes("Men's Basketball Championship");
    }).map(event => {
      const competition = event.competitions[0];
      const status = event.status.type.state; // 'pre', 'in', or 'post'
      const completed = event.status.type.completed;
      
      // ESPN competitors: index 0 is usually home, index 1 away (but check homeAway)
      const homeTeam = competition.competitors.find(c => c.homeAway === 'home');
      const awayTeam = competition.competitors.find(c => c.homeAway === 'away');

      // Helper to format team according to your structure
      const mapTeam = (comp, score) => ({
        id: `team_${comp.team.abbreviation}`,
        name: comp.team.shortDisplayName || comp.team.name,
        abbr: comp.team.abbreviation,
        seed: parseInt(comp.curatedRank?.current) || 0, // ESPN seeds are often in curatedRank
        score: completed ? parseInt(score) : null,
        winner: comp.winner || false
      });

      // Tournament Logic: Extracting Round and Region
      // Note: ESPN doesn't always provide "Round 1" in a simple integer. 
      // We often have to infer it from the 'note' or the date.
      const note = competition.notes?.[0]?.headline || "";
      const round = inferRound(note, event.date);
      console.log(round);
      
      return {
        id: event.id,
        source: "espn",
        region: inferRegion(note), 
        round: round,
        roundLabel: round === 6 ? "National Championship" : ROUND_LABELS[round] || note,
        date: event.date.split('T')[0],
        status: status,
        statusDetail: event.status.type.detail,
        away: mapTeam(awayTeam, awayTeam.score),
        home: mapTeam(homeTeam, homeTeam.score),
        completed: completed,
        inProgress: status === 'in',
        spread: competition.odds?.[0]?.details || null
      };
    });
  } catch (error) {
    console.error("Failed to fetch ESPN data:", error);
    return [];
  }
}

// Helper to map ESPN headlines (e.g., "South Region - 1st Round") to your 1-6 round integers
function inferRound(note, date) {
  const n = note.toLowerCase();
  if (n.includes("first round") || n.includes("1st round")) return 1;
  if (n.includes("second round") || n.includes("2nd round")) return 2;
  if (n.includes("sweet 16") || n.includes("regional semifinal")) return 3;
  if (n.includes("elite 8") || n.includes("regional final")) return 4;
  if (n.includes("final four")) return 5;
  // if (n.includes("championship")) return 6;
    // Only treat as championship when it's explicitly the final game
  if (n.includes("national championship") || /\bchampionship\s*$/.test(n)) return 6;
  return 1; // Default
}

// Helper to extract Region from the headline
function inferRegion(note) {
  const regions = ["South", "East", "West", "Midwest"];
  for (const r of regions) {
    if (note.includes(r)) return r;
  }
  return "Tournament"; 
}