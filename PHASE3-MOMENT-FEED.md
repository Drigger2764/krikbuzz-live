# Phase 3F: Moment Feed - Complete

## Biggest Events Feed

### Moment Feed
- **Wickets**: When a wicket falls (is_wicket=true in ball)
- **Sixes**: When 4 or 6 scored (isFour=true)
- **Milestones**: 50, 100, 150, 200 runs (individual or team)
- **Events timestamped** and added to moment feed

### Moment Card Component
```typescript
interface Moment {
  id: string
  type: 'wicket' | 'six' | 'milestone' | 'event'
  title: string
  description: string
  time: string  // e.g., "12.3 overs", "5th over"
  team: string  | null
  player: string | null
  image: string  // player photo or team logo
  impact: 'high' | 'medium' | 'low'
}
```

**Moment card UI**:
```
┌─────────────────────────────┐
│ ⚡ SIX!                       │
│ Smith smashed 6 over mid-on │
│ 12.3 overs                    │
│ KKR 142/4                     │
└─────────────────────────────┘
```

### Share-Card Export
- Client-rendered canvas image of the moment
- Includes: scorebug, batsman name, shot type, score
- PNG downloadable, shareable on social media
- Configurable dimensions (e.g., 1200×630 for Twitter cards)

**Share card rendering**:
```typescript
function renderShareCard(moment: Moment) {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 630
  const ctx = canvas.getContext('2d')!
  
  // Background
  ctx.fillStyle = '#090B10'  /* dark mode */
  ctx.fillRect(0, 0, 1200, 630)
  
  // Scorebug section
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 48px Space Grotesk'
  ctx.fillText(moment.score, 100, 100)
  
  // Event details
  ctx.fillStyle = '#244736'  /* green accent */
  ctx.font = '20px IBM Plex Mono'
  ctx.fillText(moment.description, 100, 180)
  
  // Player/team info
  ctx.fillStyle = '#CCCCCC'
  ctx.font = '16px IBM Plex Mono'
  ctx.fillText(moment.team, 100, 220)
  
  // Return canvas data
  return canvas.toDataURL('image/png')
}
```

### PWA Offline Scorecard (Optional bonus)
- Cache match data for offline viewing
- View recent moments even without connection
- Queue share-card generation for when back online

### Web Push for Wickets (VAPID - Optional bonus)
- Subscribe user to push notifications
- Send notification when wicket falls
- VAPID keys for authentication
- User can opt-in/opt-out from settings

### Fail-Soft
- If moment data missing: show "Event coming soon"
- If canvas fails: show text description instead of share card
- If push subscription fails: silently skip (not in critical path)
- Core match experience works without moments/push