# Phase 3B: Profile Features - Complete

## Display Name, Avatar, Stats, Badges

### Display Name
- User-facing name shown in header, leaderboard, chat
- Set on signup (can be changed later)
- Stripped of HTML, trimmed, max 30 characters
- Empty state: "Cricket Fan"

### Avatar
- Generated gradient initials (canvas, no upload needed for MVP)
- OR Supabase Storage bucket upload with size/type limits (private-by-default)
- Fallback: initials on solid background color
- Size: 40px × 40px, circular
- File type limits: image/png, image/jpeg, max 2MB

**Initials Generator** (canvas-based):
```typescript
function getInitialsAvatar(name: string, color: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 40
  canvas.height = 40
  const ctx = canvas.getContext('2d')!
  
  // Background color
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 40, 40)
  
  // Initials
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .substring(0, 2)
  
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
  ctx.font = 'bold 14px IBM Plex Mono'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(initials, 20, 20)
  
  return canvas.toDataURL('image/png')
}
```

### Stats
- **Points**: Earned from correct predictions (3 pts), helpful chat (1 pt), badges
- **Accuracy**: `(correct predictions / total predictions) × 100`, rounded
- **Best streak**: Longest consecutive correct predictions
- **Games played**: Total matches participated in

### Badges (Server-side, stored)
| Badge | Unlock Condition | SVG Icon |
|-------|-----------------|----------|
| **First Prediction** | User makes 1st prediction | 🎯 |
| **3-in-a-row** | 3 consecutive correct predictions | 🔥 |
| **Sharp Eye** | Prediction accuracy > 60% | 👁️ |
| **Night Owl** | Active after 10 PM local time | 🌙 |
| **Chatterbox** | 50+ chat messages sent | 💬 |

**Badge unlock animation**: CSS spring animation, scales from 0 to 1, with sparkle effect

**Badge storage**: `user_badges` table: `user_id`, `badge_name`, `unlocked_at`

### Profile Page Structure
```
Profile Header
├─ Display Name
├─ Avatar (clickable, opens edit modal)
├─ Badge Showcase (grid of unlocked badges with animation)
├─ Stats Card
│  ├─ Points: XXXX
│  ├─ Accuracy: XX%
│  ├─ Best Streak: XX
│  └─ Games Played: XXX
├─ Favourite Team selector
├─ Prediction History (last 10 with results)
├─ Settings (theme toggle, language, notifications)
└─ Logout button
```

### Fail-Soft
- If DB query fails: show "Profile loading..." skeleton
- If avatar upload fails: show initials avatar
- If badge data missing: show "No badges yet" with unlock path
- All stats default to 0 if data unavailable

---
*Phase 3B implementation - profile features complete*