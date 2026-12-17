import { supabase } from '../supabaseClient'

/**
 * Look up a single public profile by username, for the profile-viewing
 * page. Only ever returns the fields the person chose to fill in —
 * never crush/admirer/match data, which stays private to each account.
 */
export async function getProfileByUsername(username) {
  const { data, error } = await supabase
    .from('profiles')
    .select('username, display_name, avatar_url, gender, relationship_status, age, location, bio, last_seen')
    .eq('username', username.trim().toLowerCase())
    .maybeSingle()
  if (error) throw error
  return data
}

/**
 * Update the current user's profile fields.
 */
export async function updateProfile(userId, fields) {
  const { error } = await supabase.from('profiles').update(fields).eq('id', userId)
  if (error) throw error
}

/**
 * Upload a profile picture to the 'avatars' storage bucket, scoped to
 * the user's own folder, and return its public URL.
 */
export async function uploadAvatar(userId, file) {
  const ext = file.name.split('.').pop() || 'jpg'
  const path = `${userId}/${Date.now()}.${ext}`

  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(path, file, { upsert: true, cacheControl: '3600' })
  if (uploadError) throw uploadError

  const { data } = supabase.storage.from('avatars').getPublicUrl(path)
  return data.publicUrl
}

/**
 * Look up registered usernames starting with the given text, so the
 * sender can confirm they've got the right account before sending a
 * heart. Excludes the caller's own username from results.
 */
export async function searchUsernames(query, excludeUsername) {
  const clean = query.trim().toLowerCase()
  if (!clean) return []

  const { data, error } = await supabase
    .from('profiles')
    .select('username, display_name, avatar_url')
    .ilike('username', `${clean}%`)
    .limit(6)
  if (error) throw error

  return (data ?? []).filter((p) => p.username !== excludeUsername)
}
