import { useEffect, useState } from 'react'
import { getRewardStatus, setRewardsPaused } from '../lib/rewards'

export default function RewardsAdminToggle() {
  const [status, setStatus] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    getRewardStatus().then(setStatus).catch((err) => setError(err.message))
  }, [])

  async function toggle() {
    setSaving(true)
    setError('')
    try {
      await setRewardsPaused(!status.paused)
      setStatus(await getRewardStatus())
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="card p-5 space-y-2 bg-heart-purple/5 border-heart-purple/20">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold">Rewards program</h3>
          <p className="text-[10px] text-muted">
            {!status ? 'Loading…' : status.paused ? 'Paused: no check-ins or cash-outs.' : 'Running.'}
          </p>
        </div>
        <button
          type="button"
          onClick={toggle}
          disabled={!status?.is_admin || saving}
          className="px-4 py-2 text-xs font-bold rounded-xl border border-midnight-border disabled:opacity-50"
        >
          {status?.paused ? 'Resume' : 'Pause'}
        </button>
      </div>
      {error && <p className="text-xs text-heart-red">{error}</p>}
    </div>
  )
}
