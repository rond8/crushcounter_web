import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../supabaseClient'
import { timeAgo } from '../lib/time'

export default function Announcements() {
  const { profile, user } = useAuth()
  const isAdmin = Boolean(profile?.is_admin)

  const [announcements, setAnnouncements] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [posting, setPosting] = useState(false)
  const [postError, setPostError] = useState('')

  const load = useCallback(async () => {
    setLoadError('')
    const { data, error } = await supabase
      .from('announcements')
      .select('id, title, body, created_at')
      .order('created_at', { ascending: false })
    if (error) setLoadError(error.message)
    else setAnnouncements(data ?? [])
  }, [])

  useEffect(() => {
    load().finally(() => setLoading(false))
  }, [load])

  const handlePost = async (e) => {
    e.preventDefault()
    setPostError('')
    if (!title.trim() || !body.trim()) return

    setPosting(true)
    try {
      const { error } = await supabase.from('announcements').insert({
        title: title.trim(),
        body: body.trim(),
        author_id: user.id,
      })
      if (error) throw error
      setTitle('')
      setBody('')
      await load()
    } catch (err) {
      setPostError(err.message || 'Could not post announcement.')
    } finally {
      setPosting(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-10 space-y-8">
      <section className="text-center space-y-2">
        <h1 className="font-display text-3xl md:text-4xl">📣 Announcements</h1>
        <p className="text-muted text-sm">Updates from the Crush Counter team.</p>
      </section>

      {isAdmin && (
        <form onSubmit={handlePost} className="card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-muted uppercase tracking-wide">
            Post a new announcement
          </h2>
          <input
            type="text"
            placeholder="Title"
            className="input-field"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <textarea
            placeholder="What's new?"
            rows={4}
            className="input-field resize-none"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          {postError && <p className="text-heart-red text-sm">{postError}</p>}
          <button
            type="submit"
            disabled={posting || !title.trim() || !body.trim()}
            className="btn-primary"
          >
            {posting ? 'Posting…' : 'Post announcement'}
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-muted text-sm font-mono text-center">loading…</p>
      ) : loadError ? (
        <p className="text-heart-red text-sm text-center">{loadError}</p>
      ) : announcements.length === 0 ? (
        <div className="card p-8 text-center text-muted text-sm">No announcements yet.</div>
      ) : (
        <div className="space-y-4">
          {announcements.map((a) => (
            <article key={a.id} className="card p-5">
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="font-display text-lg">{a.title}</h3>
                <span className="text-xs text-muted font-mono whitespace-nowrap">
                  {timeAgo(a.created_at)}
                </span>
              </div>
              <p className="text-sm text-muted mt-2 whitespace-pre-wrap">{a.body}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
