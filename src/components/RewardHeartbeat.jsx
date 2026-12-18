import { useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../supabaseClient'

// Tells the server the app is open and on screen, for the 3-minute check-in rule.
export default function RewardHeartbeat() {
  const { user } = useAuth()

  useEffect(() => {
    if (!user?.id) return undefined
    const ping = () => {
      if (document.visibilityState !== 'visible') return
      supabase.rpc('reward_heartbeat').then(({ data, error }) => {
        if (!error) window.dispatchEvent(new CustomEvent('reward-active', { detail: data }))
      })
    }
    ping()
    const timer = setInterval(ping, 20000)
    document.addEventListener('visibilitychange', ping)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', ping)
    }
  }, [user?.id])

  return null
}
