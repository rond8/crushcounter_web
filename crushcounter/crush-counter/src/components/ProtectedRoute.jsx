import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children }) {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <span className="text-muted font-mono text-sm animate-pulse">loading…</span>
      </div>
    )
  }

  if (!session) return <Navigate to="/login" replace />

  return children
}
