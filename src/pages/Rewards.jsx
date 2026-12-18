import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  CHECKIN_REWARDS,
  MIN_PAYOUT_DIAMONDS,
  MIN_PAYOUT_PHP,
  claimDailyCheckin,
  formatDiamonds,
  formatPayoutDate,
  formatPhp,
  getPayoutDiamondsForBalance,
  getPayoutHistory,
  getRewardStatus,
  getRewardsDashboard,
  maskAccountNumber,
  requestPayout,
} from '../lib/rewards'

const METHODS = [{ value: 'Maya', label: 'Maya', hint: 'Mobile wallet' }]

const STATUS_STYLES = {
  pending: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
  processing: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  completed: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  rejected: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
}

const STATUS_LABELS = {
  pending: 'Pending',
  processing: 'Processing',
  completed: 'Completed',
  rejected: 'Rejected',
}

function DiamondIcon({ className = 'h-5 w-5' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6.2 3.5h11.6L22 9l-10 11.5L2 9l4.2-5.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M2.4 9h19.2M8.2 3.8 12 20.2 15.8 3.8M6.2 3.6 9 9m8.8-5.4L15 9" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" opacity=".7" />
    </svg>
  )
}

function CalendarIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" stroke="currentColor" strokeWidth="1.7" />
      <path d="M7.5 3v4M16.5 3v4M3.8 9.5h16.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="m9 14 2 2 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4.5" y="10" width="15" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8 10V7.5a4 4 0 0 1 8 0V10M12 14.5v2.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function RefreshIcon({ className = 'h-4 w-4' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function SectionCard({ children, className = '' }) {
  return (
    <section className={`rounded-2xl border border-white/10 bg-[#120F1B] p-4 shadow-[0_18px_50px_rgba(0,0,0,0.28)] sm:p-5 ${className}`}>
      {children}
    </section>
  )
}

function Spinner({ className = 'h-4 w-4' }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
      aria-hidden="true"
    />
  )
}

export default function Rewards() {
  const { user } = useAuth()
  const [dashboard, setDashboard] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)
  const [claiming, setClaiming] = useState(false)
  const [status, setStatus] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const [method, setMethod] = useState('Maya')
  const [accountName, setAccountName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [consent, setConsent] = useState(false)

  const loadRewards = useCallback(
    async ({ silent = false } = {}) => {
      if (!user?.id) {
        setLoading(false)
        return
      }
      if (!silent) setLoading(true)
      try {
        const [nextDashboard, nextHistory, nextStatus] = await Promise.all([
          getRewardsDashboard(),
          getPayoutHistory(),
          getRewardStatus(),
        ])
        setStatus(nextStatus)
        setDashboard(nextDashboard)
        setHistory(nextHistory)
        setError('')
      } catch (err) {
        console.error('Could not load Reward Diamonds:', err)
        setError(err.message || 'Could not load your Reward Diamonds right now.')
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [user?.id],
  )

  useEffect(() => {
    loadRewards()
  }, [loadRewards])

  useEffect(() => {
    const onActive = (event) =>
      setStatus((current) => current && { ...current, active_seconds: event.detail })
    window.addEventListener('reward-active', onActive)
    return () => window.removeEventListener('reward-active', onActive)
  }, [])

  const paused = status?.paused ?? true
  const waitSeconds = Math.max(0, (status?.required_seconds ?? 180) - (status?.active_seconds ?? 0))
  const waitLabel = `${Math.floor(waitSeconds / 60)}:${String(waitSeconds % 60).padStart(2, '0')}`
  const balance = dashboard?.rewardDiamonds ?? 0
  const pendingPayout = Boolean(dashboard?.pendingPayoutId)

  const progress = Math.min(100, (balance / MIN_PAYOUT_DIAMONDS) * 100)
  const remainingToMinimum = Math.max(0, MIN_PAYOUT_DIAMONDS - balance)
  const payoutDiamonds = getPayoutDiamondsForBalance(balance)
  const payoutPhp = payoutDiamonds / 100
  const canCashOut = !paused && payoutDiamonds >= MIN_PAYOUT_DIAMONDS && !pendingPayout

  const checkinRewards =
    dashboard?.checkinRewards?.length === 7 ? dashboard.checkinRewards : CHECKIN_REWARDS
  const checkinDay = dashboard?.checkinTodayDay ?? 1
  const checkinClaimed = dashboard?.checkinClaimedToday ?? false
  const checkinAmount = checkinRewards[checkinDay - 1] ?? checkinRewards[0]
  const checkinStreak = dashboard?.checkinStreak ?? 0

  const walletDigits = accountNumber.replace(/[^\d]/g, '')
  const walletNumberValid = /^(09\d{9}|639\d{9})$/.test(walletDigits)
  const accountNameValid = accountName.trim().length >= 2
  const formValid =
    canCashOut &&
    accountNameValid &&
    walletNumberValid &&
    consent &&
    !submitting

  const methodLabel = useMemo(
    () => METHODS.find((item) => item.value === method)?.label ?? method,
    [method],
  )

  async function handleRefresh() {
    setRefreshing(true)
    await loadRewards({ silent: true })
    setRefreshing(false)
  }

  async function handleCheckin() {
    if (claiming || checkinClaimed || paused || waitSeconds > 0) return
    setClaiming(true)
    setError('')

    try {
      const result = await claimDailyCheckin()
      await loadRewards({ silent: true })

      if (result?.awarded) {
        setNotice({
          type: 'success',
          text: `Day ${result.day} check-in complete. +${formatDiamonds(result.amount)} Reward Diamonds.`,
        })
      } else {
        setNotice({
          type: 'info',
          text: 'You already checked in today. Your next reward unlocks tomorrow.',
        })
      }
    } catch (err) {
      setError(err.message || 'Could not claim today’s check-in.')
    } finally {
      setClaiming(false)
    }
  }

  async function handlePayout(event) {
    event.preventDefault()
    if (!formValid) return

    setSubmitting(true)
    setError('')

    try {
      const payout = await requestPayout({
        diamonds: payoutDiamonds,
        method,
        accountName,
        accountNumber,
        ageConfirmed: consent,
      })

      await loadRewards({ silent: true })
      setAccountName('')
      setAccountNumber('')
      setConsent(false)
      setNotice({
        type: 'success',
        text: `Cash-out submitted: ${formatDiamonds(
          payout?.diamonds_deducted ?? payoutDiamonds,
        )} Diamonds for ${formatPhp(payout?.php_amount ?? payoutPhp)} via ${methodLabel}.`,
      })
    } catch (err) {
      setError(err.message || 'Could not submit the cash-out request.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-5xl items-center justify-center px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#120F1B] px-5 py-4 text-sm font-semibold text-slate-300">
          <Spinner className="h-5 w-5 text-heart-purple" />
          Loading Reward Diamonds…
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-3 py-4 pb-10 sm:px-6 sm:py-7">
      {/* Hero / balance */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#2B0F5A] via-[#190A34] to-[#0C0715] p-5 shadow-[0_24px_70px_rgba(0,0,0,0.4)] sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-violet-500/15 blur-3xl" />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-300/25 bg-fuchsia-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-fuchsia-200">
                <DiamondIcon className="h-3.5 w-3.5" />
                Reward Diamonds
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                Loyalty only · Not purchasable
              </span>
            </div>

            <div className="mt-4 flex items-end gap-3">
              <DiamondIcon className="mb-1.5 h-9 w-9 text-cyan-300 sm:h-11 sm:w-11" />
              <p className="font-display text-5xl font-black leading-none tracking-tight text-white sm:text-6xl">
                {formatDiamonds(balance)}
              </p>
            </div>
            <p className="mt-2 text-sm font-semibold text-slate-300">
              Cash-out value:{' '}
              <span className="text-lg font-black text-emerald-300">
                {formatPhp(dashboard?.phpEquivalent ?? balance / 100)}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Fixed rate: 1,000 Reward Diamonds = ₱10.00
            </p>
          </div>

          <div className="flex items-center gap-2 self-start">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
            >
              {refreshing ? <Spinner /> : <RefreshIcon />}
              Refresh
            </button>
            <Link
              to="/more"
              className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10"
            >
              Back
            </Link>
          </div>
        </div>

        <div className="relative mt-6">
          <div className="mb-2 flex items-center justify-between gap-3 text-xs">
            <span className="font-bold text-slate-200">
              Minimum cash-out: {formatDiamonds(MIN_PAYOUT_DIAMONDS)} Diamonds
            </span>
            <span className="font-black text-fuchsia-200">
              {formatPhp(MIN_PAYOUT_PHP)}
            </span>
          </div>
          <div
            className="h-4 overflow-hidden rounded-full border border-white/10 bg-black/40"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={MIN_PAYOUT_DIAMONDS}
            aria-valuenow={Math.min(balance, MIN_PAYOUT_DIAMONDS)}
            aria-label="Progress toward the minimum cash-out"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-amber-300 transition-[width] duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-slate-400">
            <span>
              {remainingToMinimum > 0
                ? `${formatDiamonds(remainingToMinimum)} Diamonds to unlock cash-out`
                : 'Cash-out unlocked'}
            </span>
            <span className="font-mono font-bold text-slate-300">
              {Math.min(100, progress).toFixed(0)}%
            </span>
          </div>
        </div>
      </section>

      {status && paused ? (
        <div role="status" className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-200">
          Rewards are paused for now. Check-in and cash-out will return later. Your Diamonds are kept.
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-200"
        >
          {error}
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${
            notice.type === 'success'
              ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
              : notice.type === 'warning'
                ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                : 'border-sky-400/30 bg-sky-400/10 text-sky-200'
          }`}
        >
          {notice.text}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-4">
          {/* Daily check-in */}
          <SectionCard>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300">
                  <CalendarIcon />
                </span>
                <div>
                  <h2 className="text-base font-black text-white">7-Day Daily Check-In</h2>
                  <p className="text-xs text-slate-400">
                    Deterministic rewards. No spins, no chance mechanics.
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-200">
                {checkinStreak} day{checkinStreak === 1 ? '' : 's'}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1.5" aria-label="7-day check-in rewards">
              {checkinRewards.map((reward, index) => {
                const day = index + 1
                const isToday = day === checkinDay
                const complete = day < checkinDay || (isToday && checkinClaimed)
                return (
                  <div
                    key={day}
                    className={`rounded-xl border px-1 py-2 text-center ${
                      complete
                        ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                        : isToday
                          ? 'border-fuchsia-300/45 bg-fuchsia-400/15 text-fuchsia-100 shadow-[0_0_18px_rgba(217,70,239,0.15)]'
                          : 'border-white/10 bg-white/[0.03] text-slate-400'
                    }`}
                  >
                    <p className="text-[9px] font-black uppercase tracking-wide">D{day}</p>
                    <p className="mt-1 text-[11px] font-black">+{reward}</p>
                    <p className="mt-0.5 text-[8px] font-bold uppercase opacity-80">
                      {complete ? 'Done' : isToday ? 'Today' : ''}
                    </p>
                  </div>
                )
              })}
            </div>

            <button
              type="button"
              onClick={handleCheckin}
              disabled={claiming || checkinClaimed || paused || waitSeconds > 0}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-300/30 bg-emerald-400/10 px-4 py-3 text-sm font-black text-emerald-200 transition hover:bg-emerald-400/15 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {claiming ? (
                <>
                  <Spinner />
                  Claiming…
                </>
              ) : paused ? (
                'Rewards are paused'
              ) : checkinClaimed ? (
                'Checked in today — come back tomorrow'
              ) : waitSeconds > 0 ? (
                `Stay in the app ${waitLabel} more to check in`
              ) : (
                <>Claim Day {checkinDay} (+{checkinAmount} Diamonds)</>
              )}
            </button>
          </SectionCard>
        </div>

        {/* Cash-out form */}
        <SectionCard className="h-fit">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-white">Cash out Reward Diamonds</h2>
              <p className="text-xs text-slate-400">
                {canCashOut
                  ? 'Maya only. Processed manually in 3–7 business days.'
                  : `Unlocks at ${formatDiamonds(MIN_PAYOUT_DIAMONDS)} Diamonds.`}
              </p>
            </div>
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                canCashOut
                  ? 'bg-emerald-400/10 text-emerald-300'
                  : 'bg-white/5 text-slate-400'
              }`}
            >
              <LockIcon />
            </span>
          </div>

          {!paused && !canCashOut ? (
            <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4 text-sm text-slate-300">
              <p className="font-bold text-white">Cash-out is locked</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                You need {formatDiamonds(remainingToMinimum)} more Reward Diamonds to reach the
                {` ${formatPhp(MIN_PAYOUT_PHP)} `}minimum. Keep checking in daily. This balance
                cannot be bought.
              </p>
            </div>
          ) : null}

          {pendingPayout ? (
            <div className="mt-4 rounded-xl border border-amber-400/25 bg-amber-400/10 p-4 text-xs font-semibold leading-relaxed text-amber-200">
              You already have a cash-out in progress. You can submit another once it is completed
              or rejected.
            </div>
          ) : null}

          <form onSubmit={handlePayout} className="mt-4 space-y-4">
            <fieldset disabled={!canCashOut || submitting} className="space-y-4">
              <legend className="sr-only">Cash-out details</legend>

              <div>
                <span className="mb-2 block text-[11px] font-black uppercase tracking-wider text-slate-300">
                  Cash-out method
                </span>
                <div className="grid grid-cols-1 gap-2">
                  {METHODS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setMethod(option.value)}
                      aria-pressed={method === option.value}
                      className={`rounded-xl border px-2 py-2.5 text-left transition ${
                        method === option.value
                          ? 'border-fuchsia-300/45 bg-fuchsia-400/15 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="block text-xs font-black">{option.label}</span>
                      <span className="mt-0.5 block text-[9px] font-semibold text-slate-400">
                        {option.hint}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="mb-1.5 block text-[11px] font-black uppercase tracking-wider text-slate-300">
                  Account name
                </span>
                <input
                  type="text"
                  value={accountName}
                  onChange={(event) => setAccountName(event.target.value)}
                  autoComplete="name"
                  placeholder="Full name on the account"
                  maxLength={120}
                  className="w-full rounded-xl border border-white/15 bg-black/30 px-3.5 py-3 text-sm text-white placeholder:text-slate-500 focus:border-fuchsia-300/60 focus:outline-none focus:ring-2 focus:ring-fuchsia-400/20"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[11px] font-black uppercase tracking-wider text-slate-300">
                  Maya mobile number
                </span>
                <input
                  type="text"
                  value={accountNumber}
                  onChange={(event) => setAccountNumber(event.target.value)}
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="09XXXXXXXXX"
                  maxLength={64}
                  className="w-full rounded-xl border border-white/15 bg-black/30 px-3.5 py-3 text-sm text-white placeholder:text-slate-500 focus:border-fuchsia-300/60 focus:outline-none focus:ring-2 focus:ring-fuchsia-400/20"
                />
                {accountNumber && !walletNumberValid ? (
                  <span className="mt-1.5 block text-[11px] font-semibold text-amber-300">
                    Use a PH mobile number like 09XXXXXXXXX or +63 9XXXXXXXXX.
                  </span>
                ) : null}
              </label>

              <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-300">You receive</span>
                  <span className="text-lg font-black text-emerald-300">{formatPhp(payoutPhp)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-3 text-[11px] text-slate-400">
                  <span>Redeemed in 1,000-Diamond blocks</span>
                  <span className="font-mono font-bold text-slate-200">
                    {formatDiamonds(payoutDiamonds)} Diamonds
                  </span>
                </div>
                {balance > payoutDiamonds ? (
                  <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
                    {formatDiamonds(balance - payoutDiamonds)} Diamonds remain after this request
                    because cash-outs use whole 1,000-Diamond blocks.
                  </p>
                ) : null}
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-fuchsia-400"
                />
                <span className="text-[11px] leading-relaxed text-slate-300">
                  I confirm I am <strong className="text-white">18 years or older</strong> and agree
                  to the{' '}
                  <Link
                    to="/terms"
                    onClick={(event) => event.stopPropagation()}
                    className="font-bold text-fuchsia-300 underline underline-offset-2"
                  >
                    Rewards Terms of Service
                  </Link>{' '}
                  (processing takes 3–7 business days).
                </span>
              </label>

              <button
                type="submit"
                disabled={!formValid}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-fuchsia-500 px-4 py-3.5 text-sm font-black text-white transition hover:bg-fuchsia-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {submitting ? (
                  <>
                    <Spinner />
                    Submitting…
                  </>
                ) : (
                  <>Request {formatPhp(payoutPhp)} cash-out</>
                )}
              </button>
            </fieldset>
          </form>

          <p className="mt-3 text-[10px] leading-relaxed text-slate-500">
            Payouts are reviewed manually and limited by a monthly budget. Reward Diamonds are not paid currency, cannot be
            purchased or transferred, and have no cash value until a request is approved.
          </p>
        </SectionCard>
      </div>

      {/* History */}
      <SectionCard>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-white">Payout history</h2>
            <p className="text-xs text-slate-400">Your latest cash-out requests.</p>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-bold text-slate-300 hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshIcon className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {history.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-white/10 bg-black/20 px-4 py-8 text-center">
            <DiamondIcon className="mx-auto h-8 w-8 text-slate-600" />
            <p className="mt-2 text-sm font-bold text-slate-300">No payouts yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Your first cash-out will appear here after the 5,000-Diamond minimum.
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {history.map((payout) => (
              <li
                key={payout.id}
                className="rounded-xl border border-white/10 bg-black/20 p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-white">
                      {formatPhp(payout.php_amount)} · {formatDiamonds(payout.diamonds_deducted)}{' '}
                      Diamonds
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {METHODS.find((item) => item.value === payout.method)?.label ??
                        payout.method}{' '}
                      · {payout.account_name} · {maskAccountNumber(payout.account_number)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${
                      STATUS_STYLES[payout.status] || STATUS_STYLES.pending
                    }`}
                  >
                    {STATUS_LABELS[payout.status] || payout.status}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                  <span>{formatPayoutDate(payout.created_at)}</span>
                  <span className="font-mono">#{String(payout.id).slice(0, 8)}</span>
                </div>
                {payout.status === 'rejected' && payout.rejection_reason ? (
                  <p className="mt-2 rounded-lg border border-rose-400/20 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-200">
                    {payout.rejection_reason}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-2 py-4 text-[11px] font-semibold text-slate-400">
        <Link to="/terms" className="transition hover:text-white hover:underline">
          Terms of Service
        </Link>
        <Link to="/privacy" className="transition hover:text-white hover:underline">
          Privacy Policy
        </Link>
        <span className="text-slate-600">Reward Diamonds are loyalty rewards, not paid currency.</span>
      </footer>
    </div>
  )
}
