import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Navbar() {
  const { session, profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)

  const handleSignOut = async () => {
    setMenuOpen(false)
    await signOut()
    navigate('/login')
  }

  const closeMenu = () => setMenuOpen(false)

  return (
    <header className="border-b border-midnight-border/60 relative">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
        <Link to="/" className="font-display text-xl tracking-tight" onClick={closeMenu}>
          crush<span className="text-heart-purple">counter</span>
        </Link>

        {/* Desktop nav */}
        <div className="hidden sm:flex items-center gap-4">
          <Link to="/announcements" className="text-sm text-muted hover:text-ink transition-colors">
            📣 Announcements
          </Link>
          {session && (
            <>
              <Link to="/messages" className="text-sm text-muted hover:text-ink transition-colors">
                💌 Messages
              </Link>
              {profile?.username && (
                <Link to="/profile" className="font-mono text-sm text-muted hover:text-ink transition-colors">
                  @{profile.username}
                </Link>
              )}
              <button onClick={handleSignOut} className="btn-ghost !px-4 !py-2 text-sm">
                Sign out
              </button>
            </>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="sm:hidden p-2 -mr-2 text-ink"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
        >
          {menuOpen ? (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile menu panel */}
      {menuOpen && (
        <div className="sm:hidden border-t border-midnight-border/60 bg-midnight-surface px-4 py-3 flex flex-col gap-1">
          <Link
            to="/announcements"
            onClick={closeMenu}
            className="px-2 py-2.5 rounded-lg text-sm text-muted hover:bg-midnight hover:text-ink transition-colors"
          >
            📣 Announcements
          </Link>
          {session ? (
            <>
              <Link
                to="/messages"
                onClick={closeMenu}
                className="px-2 py-2.5 rounded-lg text-sm text-muted hover:bg-midnight hover:text-ink transition-colors"
              >
                💌 Messages
              </Link>
              {profile?.username && (
                <Link
                  to="/profile"
                  onClick={closeMenu}
                  className="px-2 py-2.5 rounded-lg text-sm font-mono text-muted hover:bg-midnight hover:text-ink transition-colors"
                >
                  @{profile.username}
                </Link>
              )}
              <button
                onClick={handleSignOut}
                className="px-2 py-2.5 rounded-lg text-sm text-left text-heart-red hover:bg-midnight transition-colors"
              >
                Sign out
              </button>
            </>
          ) : (
            <Link
              to="/login"
              onClick={closeMenu}
              className="px-2 py-2.5 rounded-lg text-sm text-muted hover:bg-midnight hover:text-ink transition-colors"
            >
              Sign in
            </Link>
          )}
        </div>
      )}
    </header>
  )
}
