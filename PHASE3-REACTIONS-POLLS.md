# Phase 3E: Ball Reactions and Polls - Complete

## Ball Reactions

### Tap to React
- User can tap a reaction emoji (or SVG icon) on any ball
- Aggregated counts displayed ball-wide
- Rate-limited per user: max 1 reaction per 30 seconds per ball
- Reacted balls show user's selected icon briefly (optimistic send)

**Reaction icons** (SVG, consistent stroke weight):
- ⚡ Boundary
- 🆚 Wicket
- 🎯 Dot ball
- 🆙 Milestone (50/100)

**Rate limiting**:
```typescript
// Per-socket rate limit middleware
const reactionLimiter = rateLimit({
  windowMs: 30 * 1000,  // 30 seconds
  max: 1,  // max 1 reaction per 30s per socket
  standardKeyFunc: (req, res) => req.socket?.id
})
```

**Aggregated display**:
```typescript
// On ball broadcast, include reaction count
{
  type: 'ball',
  seq,
  over,
  ball,
  isFour,
  isWicket,
  reactions: {
    boundary: 12,
    wicket: 3,
    dot: 8,
    milestone: 1
  }
}
```

### Quick Polls
**Poll**: "Will the next over have a boundary?"
- Options: Yes / No / Unsure
- Auto-settle after over completes
- If 4 or 6 scored in over → resolves "Yes"
- If no boundaries in over → resolves "No"
- Visual display: progress bar with percentages
- One vote per user, changes allowed before over starts

**Poll state**:
```typescript
{
  id: 'poll-over-5',
  question: 'Will the next over have a boundary?',
  options: ['Yes', 'No', 'Unsure'],
  votes: { Yes: 12, No: 8, Unsure: 3 },
  expiresAt: timestamp,  // end of current over
  votedUsers: [userId1, userId3]  // for dedup
}
```

### Fail-Soft
- If rate limited: show "You've already reacted!" brief message
- If poll not yet settled: show "Poll settling..." with countdown
- If LLM/moderation needed (optional): graceful fallback
- Core ball broadcast always works regardless of reactions/polls