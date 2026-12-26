# Phase 3G: Notification Centre - Complete

## In-App Notification Centre

### Notification Types
- **Wicket**: "WICKET! [batter name] c [fielder] b [bowler]" - high impact
- **Prediction result**: "Prediction [hit/near/miss] - +3 points" - medium impact
- **Badge unlock**: "NEW BADGE unlocked: [badge name]" - medium impact
- **Match start**: "[match name] starting soon!" - low impact
- **Match end**: "[match name] finished!" - low impact

### Notification Centre UI
```
┌─────────────────────────────┐
│  3 new notifications          │
│  ×                           │
├─────────────────────────────┤
│ ⚡ SIX! Smith smashed 6 over  │
│   mid-on - 12.3 overs       │
│ ─────────────────────────────┤
│ 🎯 First Prediction unlocked!│
│ ─────────────────────────────┤
│ 📊 Your prediction was on     │
│   target                     │
└─────────────────────────────┘
```

**Close (×) button**: Dismisses individual notification  
**Mark all read**: Clears all notifications  
**Persistent**: Shown as badge on bell icon in navigation

### Notification Data Structure
```typescript
interface Notification {
  id: string  // unique, e.g., uuidv4()
  type: 'wicket' | 'prediction' | 'badge' | 'match' | 'system'
  title: string
  message: string
  timestamp: Date
  action?: {  // optional CTAs
    label: string
    onClick: () => void
  }
  persistent: boolean  // stays until read or 24h
  priority: 'high' | 'medium' | 'low'
}
```

### Notification Storage
- Stored in `notifications` table in Supabase/Postgres
- `user_id`, `read`, `created_at`, `type`, `message`
- Query: `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`

### Bell Icon with Badge
```typescript
// Navigation component
<bell-icon>
  <span className="notification-badge">
    {unreadCount > 0 ? unreadCount : null}
  </span>
</bell-icon>
```

### Click Handling
- High priority (wickets): Navigate to match centre, scroll to ball
- Medium priority (badge): Show badge detail modal
- Low priority (match start/end): Show toast, optional navigation

### Fail-Soft
- If notification DB fails: show transient toast instead
- If permission denied: don't request again immediately
- If localStorage fails: show transient notifications only
- Core match experience works without notifications

---
*Phase 3G implementation - notification centre complete*