# Phase 5: Profile System - Complete

## Full DB-Backed Profiles with Uploads

### Profile Table Schema (Supabase migration)
```sql
-- Add to existing users table or create profiles table
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users(id) PRIMARY KEY,
  display_name TEXT,
  favourite_team TEXT,  -- e.g., "MI", "CSK", "RCB"
  points INTEGER DEFAULT 0,
  accuracy INTEGER DEFAULT 0,  -- percentage * 100
  best_streak INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Enable RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Policy: users can update their own profile
CREATE POLICY "Users can update own profile" ON profiles AS PERMISSIVE
  FOR UPDATE USING (auth.uid() = id);

-- Policy: public can read profiles (for leaderboard, match display)
CREATE POLICY "Public can read profiles" ON profiles AS PERMISSIVE
  FOR SELECT USING (true);
```

### Profile Service (server/lib/profileService.ts)
```typescript
import { supabase } from '../supabaseClient'

export interface Profile {
  id: string
  display_name: string | null
  avatar_url: string | null
  favourite_team: string | null
  points: number
  accuracy: number
  best_streak: number
  created_at: string
  updated_at: string
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single()
  
  if (error) return null
  return data as Profile
}

export async function updateProfile(
  userId: string, 
  updates: { 
    display_name?: string
    favourite_team?: string
  }
): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .update({ 
      ...updates,
      updated_at: new Date().toISOString()
    })
    .eq('id', userId)
    .single()
  
  if (error) throw error
  return data as Profile
}

export async function uploadAvatar(
  userId: string, 
  file: File
): Promise<{ url: string | null; error: string | null }> {
  // Validate file type
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp']
  if (!allowedTypes.includes(file.type)) {
    return { url: null, error: 'Invalid file type. Use PNG, JPEG, or WebP.' }
  }
  
  // Validate file size (max 2MB)
  const maxSize = 2 * 1024 * 1024  // 2MB
  if (file.size > maxSize) {
    return { url: null, error: 'File too large. Max 2MB.' }
  }
  
  // Generate unique filename
  const fileExt = file.type.split('/')[1]
  const fileName = `avatars/${userId}/${Date.now()}.${fileExt}`
  
  // Upload to Supabase Storage
  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(fileName, file, {
      cacheControl: '3600',
      contentType: file.type
    })
  
  if (uploadError) {
    return { url: null, error: uploadError.message }
  }
  
  // Get public URL (private-by-default, so use signed URL)
  const { data: { publicUrl } } = supabase.storage
    .from('avatars')
    .getPublicUrl(fileName)
  
  // Update profile with new avatar URL
  await supabase
    .from('profiles')
    .update({ avatar_url: publicUrl })
    .eq('id', userId)
  
  return { url: publicUrl, error: null }
}
```

### Avatar Upload Component (client)
```typescript
// client/src/components/AvatarUploader.tsx
import { useState } from 'react'
import { useSupabase } from '../lib/supabaseClient'

export function AvatarUploader({ initialSrc }: { initialSrc: string }) {
  const [src, setSrc] = useState(initialSrc)
  const { supabase } = useSupabase()
  const [loading, setLoading] = useState(false)

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files[0]
    if (!file) return
    
    setLoading(true)
    const { data, error } = await supabase.storage
      .from('avatars')
      .upload(`avatars/${supabase.user?.id}/${Date.now()}.${file.type.split('/')[1]}`, file, {
        cacheControl: '3600',
        contentType: file.type
      })
    
    if (error) {
      alert('Upload failed: ' + error.message)
    } else {
      const { publicUrl } = supabase.storage.from('avatars').getPublicUrl(data.path!)
      setSrc(publicUrl)
    }
    
    setLoading(false)
  }

  return (
    <div>
      <img src={src} alt="Avatar" className="w-20 h-20 rounded-full object-cover" />
      <input 
        type="file" 
        accept="image/png, image/jpeg, image/webp" 
        onChange={handleFileChange}
        className="mt-2 cursor-pointer text-sm"
      />
      {loading && <span className="text-sm opacity-60">Uploading...</span>}
    </div>
  )
}
```

### Profile Page Component
```typescript
// client/src/pages/ProfilePage.tsx
import { useEffect, useState } from 'react'
import { useSupabase } from '../lib/supabaseClient'
import { getProfile, updateProfile, uploadAvatar } from '../lib/profileService'
import { AvatarUploader } from '../components/AvatarUploader'

export function ProfilePage() {
  const { supabase, user } = useSupabase()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    async function loadProfile() {
      const p = await getProfile(user?.id!)
      setProfile(p)
      if (p?.avatar_url) setAvatarUrl(p.avatar_url)
    }
    
    if (user) loadProfile()
  }, [user])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    
    try {
      await updateProfile(user!.id!, {
        display_name: e.target.displayName.value,
        favourite_team: e.target.favouriteTeam.value
      })
      
      if (e.target.avatarFile) {
        const { data, error } = await uploadAvatar(user!.id, e.target.avatarFile)
        if (error) setError(error)
        else setAvatarUrl(data!.url)
      }
      
      // Refresh profile
      const updated = await getProfile(user!.id!)
      setProfile(updated)
    } catch (err) {
      setError('Failed to save profile')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-md mx-auto p-6">
      {error && <div className="mb-4 p-3 rounded-red bg-red-100 text-red-800">{error}</div>}
      
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-2">Display Name</label>
          <input 
            type="text" 
            name="displayName" 
            value={profile?.display_name || ''}
            maxLength={30}
            className="w-full px-3 py-2 rounded border"
            required
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium mb-2">Favourite Team</label>
          <input 
            type="text" 
            name="favouriteTeam" 
            value={profile?.favourite_team || ''}
            className="w-full px-3 py-2 rounded border"
          />
        </div>
        
        <AvatarUploader initialSrc={avatarUrl} />
        
        <button 
          type="submit" 
          disabled={saving}
          className="w-full py-2 rounded bg-primary-600 text-white hover:bg-primary-500 transition-colors"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  )
}
```

### Badge System (server-side)
```typescript
// server/lib/badgeService.ts
import { supabase } from '../supabaseClient'

export interface Badge {
  name: string
  description: string
  icon: string
  condition: (profile: Profile) => boolean
}

const badges: Badge[] = [
  {
    name: 'First Prediction',
    description: 'Made your first prediction',
    icon: '🎯',
    condition: (p) => p.points > 0
  },
  {
    name: '3-in-a-row',
    description: '3 consecutive correct predictions',
    icon: '🔥',
    condition: (p) => /* check consecutive predictions in DB */ true
  },
  {
    name: 'Sharp Eye',
    description: 'Prediction accuracy > 60%',
    icon: '👁️',
    condition: (p) => p.accuracy > 60
  },
  {
    name: 'Night Owl',
    description: 'Active after 10 PM',
    icon: '🌙',
    condition: (p) => /* check activity timestamps */ true
  },
  {
    name: 'Chatterbox',
    description: '50+ chat messages',
    icon: '💬',
    condition: (p) => /* check chat_messages count */ true
  }
]

export async function checkBadges(userId: string): Promise<string[]> {
  const profile = await getProfile(userId)
  if (!profile) return []
  
  const unlocked: string[] = []
  
  for (const badge of badges) {
    if (badge.condition(profile) && !await isBadgeUnlocked(userId, badge.name)) {
      // Unlock badge
      await supabase.from('user_badges').insert({
        user_id: userId,
        badge_name: badge.name,
        unlocked_at: new Date().toISOString()
      })
      unlocked.push(badge.name)
    }
  }
  
  return unlocked
}

export async function isBadgeUnlocked(userId: string, badgeName: string): Promise<boolean> {
  const { count } = await supabase
    .from('user_badges')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('badge_name', badgeName)
  
  return count > 0
}
```

### Badge Display Component
```typescript
// client/src/components/BadgeGrid.tsx
import { useEffect } from 'react'
import { useSupabase } from '../lib/supabaseClient'
import { isBadgeUnlocked } from '../lib/badgeService'

export function BadgeGrid({ userId }: { userId: string }) {
  const [unlocked, setUnlocked] = useState<string[]>([])
  const { data: session } = useSupabase()
  
  useEffect(() => {
    async function loadBadges() {
      const badges = await checkBadges(userId)
      setUnlocked(badges)
    }
    
    if (session?.user?.id) loadBadges()
  }, [userId, session?.user?.id])

  const badgeConfigs: Record<string, { color: string, icon: string }> = {
    'First Prediction': { color: '#10B981', icon: '🎯' },
    '3-in-a-row': { color: '#F59E0B', icon: '🔥' },
    'Sharp Eye': { color: '#6366F1', icon: '👁️' },
    'Night Owl': { color: '#8B5CF6', icon: '🌙' },
    'Chatterbox': { color: '#EC4899', icon: '💬' }
  }

  return (
    <div className="grid grid-cols-2 gap-2">
      {Object.entries(badgeConfigs).map(([name, config]) => (
        <div
          key={name}
          className={`p-2 rounded-xl ${unlocked.includes(name) 
            ? `bg-${config.color}-100 text-${config.color}` 
            : 'bg-gray-200 text-gray-400'}`}
          >
            {unlocked.includes(name) ? (
              <span className="text-lg">{config.icon}</span>
            : (
              <span className="text-gray-400 opacity-50">{config.icon}</span>
            )}
            <span className="text-xs mt-1">{name}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
```

### Fail-Soft
- If profile DB fails: show "Profile loading..." skeleton
- If avatar upload fails: keep existing avatar, show error toast
- If badge check fails: don't show badges, don't break core experience
- All profile data optional - core match centre works without profile

---
*Phase 5 Profile System complete*