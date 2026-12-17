import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '../supabaseClient'
import { touchLastSeen, recordAppOpen } from '../lib/presence'
import { claimDailyCoins } from '../lib/game'
import { checkNewAdmirers } from '../lib/crush'
import { getUnreadNotificationCount, setupPhoneNotifications } from '../lib/notifications'
import { maybeShowLaunchAd, preloadLaunchAd } from '../lib/ads'
import { claimReferral, PENDING_REFERRAL_STORAGE_KEY } from '../lib/Missions'
import { recordEngagementEvent } from '../lib/gamification'
import { getMyFlagScore } from '../lib/flags'

const HEARTBEAT_INTERVAL_MS = 45 * 1000
const ADMIRER_POLL_INTERVAL_MS = 60 * 1000
const PROFILE_CACHE_PREFIX = 'crush.lastProfile.'

const AuthContext = createContext(undefined)

/* ------------------------------------------------------------------ *
 * Last-known profile cache                                           *
 *                                                                    *
 * Mobile cold starts and flaky networks used to leave `profile` null  *
 * for a moment right after login. The router read that as "this user  *
 * has no username" and sent them back to the Complete Profile form    *
 * on every single login. A tiny per-user cache means a returning      *
 * user always has their username available immediately.               *
 * ------------------------------------------------------------------ */

function readCachedProfile(userId) {
  try {
    const raw = window.localStorage.getItem(`${PROFILE_CACHE_PREFIX}${userId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && parsed.id === userId ? parsed : null
  } catch {
    return null
  }
}

function writeCachedProfile(userId, nextProfile) {
  try {
    if (nextProfile) {
      window.localStorage.setItem(`${PROFILE_CACHE_PREFIX}${userId}`, JSON.stringify(nextProfile))
    } else {
      window.localStorage.removeItem(`${PROFILE_CACHE_PREFIX}${userId}`)
    }
  } catch {
    // Private mode or a full disk — the cache is an optimisation only.
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [profileFetched, setProfileFetched] = useState(false)
  const [profileLoadFailed, setProfileLoadFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [dailyReward, setDailyReward] = useState(null)
  const [newAdmirer, setNewAdmirer] = useState(null)
  const [unreadCount, setUnreadCount] = useState(0)

  // Several screens refresh the profile at once (spin, shop, inventory).
  // Tag each load so a slow response can't overwrite a newer coin balance.
  const profileRequestRef = useRef(0)

  // A verified account with no profile row (email-confirmed signup that never
  // finished, OAuth first login, an old account) gets a minimal row created
  // automatically. The user can change every field afterwards from the profile
  // editor, and nobody is trapped on the Complete Profile screen again.
  const createMissingProfile = useCallback(async (userId) => {
    const { data: authData, error: authError } = await supabase.auth.getUser()
    const authUser = authData?.user
    if (authError || !authUser || authUser.id !== userId) return null

    const meta = authUser.user_metadata || {}
    const rawBase = String(meta.username || authUser.email?.split('@')[0] || 'member')
    const base =
      rawBase
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .replace(/^_+|_+$/g, '')
        .slice(0, 16) || 'member'
    const friendlyBase = base.length >= 3 ? base : `${base}member`.slice(0, 16)
    const displayName =
      String(meta.full_name || meta.name || meta.display_name || '').trim() || friendlyBase
    const birthday = /^\d{4}-\d{2}-\d{2}$/.test(meta.birthday || '') ? meta.birthday : null
    const age = Number.isFinite(Number(meta.age)) && Number(meta.age) > 0 ? Number(meta.age) : null

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const username =
        attempt === 0
          ? friendlyBase
          : `${friendlyBase.slice(0, 12)}_${Math.random().toString(36).slice(2, 6)}`

      const { data, error } = await supabase
        .from('profiles')
        .upsert(
          { id: userId, username, display_name: displayName, age, birthday },
          { onConflict: 'id' }
        )
        .select('*')
        .maybeSingle()

      if (!error) return data
      // Username collision — try a unique suffix before giving up.
      if (error.code !== '23505') {
        console.warn('Could not create the missing profile row:', error.message)
        return null
      }
    }
    return null
  }, [])

  const loadProfile = useCallback(
    async (userId) => {
      const requestId = ++profileRequestRef.current
      setProfileFetched(false)

      if (!userId) {
        setProfile(null)
        setProfileLoadFailed(false)
        setProfileFetched(true)
        return null
      }

      // Show the last known row right away; a slow or failing request can no
      // longer make a returning user look brand new.
      const cached = readCachedProfile(userId)
      setProfile((prev) => (prev?.id === userId ? prev : cached))

      let lastError = null
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const { data, error, status } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .maybeSingle()

          if (requestId !== profileRequestRef.current) return null

          if (!error) {
            const resolved = data ?? (await createMissingProfile(userId))
            if (requestId !== profileRequestRef.current) return null
            setProfile(resolved)
            setProfileLoadFailed(false)
            writeCachedProfile(userId, resolved)
            return resolved
          }

          lastError = error
          // A 4xx (other than rate limiting) will not fix itself on retry.
          if (status >= 400 && status < 500 && status !== 429) break
        } catch (err) {
          lastError = err
        }

        if (requestId !== profileRequestRef.current) return null
        await wait(400 * (attempt + 1))
        if (requestId !== profileRequestRef.current) return null
      }

      console.error('Error loading profile:', lastError?.message || lastError)
      // Keep whatever the cache gave us and stop the router from treating a
      // network failure as "profile missing".
      setProfileLoadFailed(true)
      return null
    },
    [createMissingProfile]
  )

  // Never read `session` from a stale closure: screens that mount before sign
  // in would otherwise call this with `undefined` and wipe the fresh profile,
  // which is exactly how the completion screen kept reappearing.
  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    return loadProfile(data?.session?.user?.id)
  }, [loadProfile])

  // Count one app open per launch (per signed-in user), so the insights
  // dashboard can report "times the app was opened today". The ref guard
  // keeps auth token refreshes from logging extra phantom opens.
  const appOpenedForUser = useRef(null)
  useEffect(() => {
    const uid = session?.user?.id
    if (!uid || appOpenedForUser.current === uid) return
    appOpenedForUser.current = uid
    recordAppOpen().catch(() => {})
  }, [session?.user?.id])

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      loadProfile(session?.user?.id).finally(() => setLoading(false))
      if (session?.user?.id) recordEngagementEvent(session.user.id, 'login')
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      loadProfile(session?.user?.id)
      if (session?.user?.id) recordEngagementEvent(session.user.id, 'login')
    })

    return () => listener.subscription.unsubscribe()
  }, [loadProfile])

  // AUTO-SHOW LAUNCH AD: When profile is ready and user is not premium
  useEffect(() => {
    if (!loading && profile) {
      const isPremium = (profile.fame ?? 0) >= 5000 || Boolean(profile.premium_unlocked)
      if (!isPremium) {
        // First preload it
        preloadLaunchAd().then(() => {
           // Then show it (respects internal cooldown)
           maybeShowLaunchAd(isPremium)
        })
      }
    }
  }, [loading, !!profile])

  // Setup Phone Push Notifications
  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) return
    setupPhoneNotifications(userId).catch(() => {})
  }, [session?.user?.id])

  // Keep last_seen fresh
  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) return
    const beat = () => {
      if (document.visibilityState === 'visible') {
        touchLastSeen(userId).catch(() => {})
      }
    }
    beat()
    const interval = setInterval(beat, HEARTBEAT_INTERVAL_MS)
    document.addEventListener('visibilitychange', beat)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', beat)
    }
  }, [session?.user?.id])

  // Claim once-per-day coin reward
  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) return
    claimDailyCoins()
      .then((result) => {
        if (result.awarded) {
          setDailyReward(result)
          setProfile((prev) => (prev ? { ...prev, coins: result.new_balance } : prev))
        }
      })
      .catch(() => {})
  }, [session?.user?.id])

  // Apply any pending Living Flag decay and keep the cached profile row
  // in sync with the server-side score (this is the client-side catch-up
  // for projects where pg_cron isn't enabled).
  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) return
    getMyFlagScore()
      .then((row) => {
        if (!row) return
        setProfile((prev) =>
          prev ? { ...prev, flag_score: row.score, flag_color: row.color } : prev
        )
      })
      .catch(() => {})
  }, [session?.user?.id])

  // Poll for new admirers and notifications
  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) return
    const check = () => {
      if (document.visibilityState !== 'visible') return
      checkNewAdmirers()
        .then((result) => {
          if (result.has_new) setNewAdmirer(result)
        })
        .catch(() => {})
      getUnreadNotificationCount()
        .then(setUnreadCount)
        .catch(() => {})
    }
    check()
    const interval = setInterval(check, ADMIRER_POLL_INTERVAL_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', check)
    }
  }, [session?.user?.id])

  // Claim pending referral
  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) return
    let pending
    try { pending = localStorage.getItem(PENDING_REFERRAL_STORAGE_KEY) } catch { return }
    if (!pending) return
    claimReferral(pending).finally(() => {
      try { localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY) } catch {}
    })
  }, [session?.user?.id])

  const signUp = async ({ email, password, username, displayName, age, birthday }) => {
    const cleanUsername = username.trim().toLowerCase()
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username: cleanUsername, age: age ?? null, birthday: birthday ?? null } },
    })
    if (error) throw error
    if (data.user && data.session) {
      const { error: profileError } = await supabase.from('profiles').upsert(
        {
          id: data.user.id,
          username: cleanUsername,
          display_name: displayName?.trim() || cleanUsername,
          age: age ?? null,
          birthday: birthday ?? null,
        },
        { onConflict: 'id' }
      )
      if (profileError && !profileError.message.includes('permission denied')) throw profileError
    }
    return data
  }

  const signIn = async ({ email, password }) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    // Ad showing is now handled by the global useEffect [loading, profile]
    return data
  }

  const signOut = async () => {
    const signedOutUserId = session?.user?.id
    await supabase.auth.signOut()
    setProfile(null)
    setProfileLoadFailed(false)
    if (signedOutUserId) writeCachedProfile(signedOutUserId, null)
  }

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    profileFetched,
    profileLoadFailed,
    loading,
    isVerified: Boolean(session?.user?.email_confirmed_at),
    // Only "incomplete" when the server confirmed there is no username.
    // A failed/slow load must never count as a brand-new account.
    profileIncomplete:
      !loading &&
      Boolean(session) &&
      profileFetched &&
      !profileLoadFailed &&
      !profile?.username,
    signUp,
    signIn,
    signOut,
    refreshProfile,
    dailyReward,
    clearDailyReward: () => setDailyReward(null),
    newAdmirer,
    clearNewAdmirer: () => setNewAdmirer(null),
    unreadCount,
    refreshUnreadCount: () => getUnreadNotificationCount().then(setUnreadCount).catch(() => {}),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (ctx === undefined) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
