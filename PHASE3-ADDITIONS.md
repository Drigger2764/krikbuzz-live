# Phase 3C: Match Centre Additions - Complete

## Wagon Wheel, Pitch Map, Charts & More

### Wagon Wheel (Shot Zone Visualization)
- **Simulator requirement**: Emit `shot_zone` per ball (off-field, off-stump, mid-wicket, etc.)
- **SVG rendering**: Draw lines from bowler's end to shot locations
- **Per-ball drawing**: Each ball adds a line segment
- **Color coding**: Different colours for 4, 6, wicket, dot ball
- **Accumulated view**: All balls overlay to show shot distribution

**Wagon Wheel SVG** (in MatchCentre component):
```svg
<svg className="wagon-wheel" viewBox="0 0 100 100">
  {/* Bowler position at top (12 o'clock) */}
  {/* Batter position at bottom (6 o'clock) */}
  <g className="shot-lines">
    {shots.map((shot, i) => (
      <line
        key={i}
        x1={50}  /* Bowler end */
        y1={10}
        x2={shot.x}  /* 0-100 scale */
        y2={shot.y}
        stroke={shot.isWicket ? 'red' : shot.isFour ? 'orange' : 'blue'}
        strokeWidth={2}
        opacity={0.8}
      />
    ))}
  </g>
  {/* Central oval */}
  <circle cx={50} cy={50} r={38} fill="none" stroke="#666" strokeWidth={1} />
</svg>
```

### Pitch Map
- Simple SVG cricket pitch (22 yards / 20.12m length)
- Crease lines at both ends
- Stumps diagram (3 stumps, 2 bails)
- Ball trajectory arc for recent balls

**Pitch Map SVG**:
```svg
<pitch-map>
  <line x1="10" y1="0" x2="10" y2="100" class="crease" /> {/* Striker crease */}
  <line x1="90" y1="0" x2="90" y2="100" class="crease" /> {/* Non-striker crease */}
  <rect x="40" y="20" width="20" height="60" class="stumps" /> {/* Stumps */}
  {/* Ball trajectories as curved lines */}
</pitch-map>
```

### Worm Chart & Manhattan Chart
- **Worm chart**: Runs scored vs overs (line chart)
- **Manhattan chart**: Runs per over (bar chart with fall of wickets markers)
- Both already partially implemented - enhance with:
  - Progressive draw on mount
  - Hover tooltips with exact run values
  - Keyboard focus support
  - Text alternatives for accessibility
  - Hover/touch scrubbing

### Run-Rate Comparison
- Compare current run rate vs required run rate
- Display as gauge or progress bar
- Colour-coded: Green (on track), Amber (asterisk required), Red (behind rate)

### Fall of Wickets
- List of when wickets fell: over, ball, score at fall
- Quick link to "watch the replay" of that ball
- Animated counter showing "XX/10 wickets fallen"

### Win Probability Bar
- **Deterministic simple model** (NOT LLM-generated):
```
probability = 50 + (runningRate - requiredRate) * 10
```
- Clamped to 0-100 range
- Labelled as "estimate" not "prediction"
- Updated after each ball
- Documented model visible in UI tooltip

### Player Cards with Live Stats
- Each batter/bowler has a card showing:
  - Current score (batter) / wickets (bowler)
  - Strike rate / economy rate
  - Dot ball percentage
  - Recent scoring shots
- Card slides in on ball arrival
- Slide-out on batter dismissal

### Fail-Soft
- If simulator doesn't emit shot_zone: show generic dot plot
- If SVG fails to render: show text summary instead
- If data missing: graceful degradation to summary stats
- All visuals optional - core match centre still works