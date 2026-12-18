import { useState, useEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import Sidebar from './components/Sidebar'
import MobileTopBar from './components/MobileTopBar'
import BottomTabBar from './components/BottomTabBar'
import FloatingHearts from './components/FloatingHearts'
import Notifications from './components/Notifications'
import NotificationPrompt from './components/NotificationPrompt'
import HeartPopupOverlay from './components/HeartPopupOverlay'
import PullToRefresh from './components/PullToRefresh'
import BannerAd from './components/Bannerad'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import Home from './pages/Home'
import Register from './pages/Register'
import CompleteProfile from './pages/CompleteProfile'
import Dashboard from './pages/Dashboard'
import MyFeelings from './pages/MyFeelings'
import Announcements from './pages/Announcements'
import Profile from './pages/Profile'
import EditProfile from './pages/EditProfile'
import Messages from './pages/Messages'
import UserProfile from './pages/UserProfile'
import PrivacyPolicy from './pages/PrivacyPolicy'
import Terms from './pages/Terms'
import Rewards from './pages/Rewards'
import Support from './pages/Support'
import FAQ from './pages/FAQ'
import Settings from './pages/Settings'
import Thoughts from './pages/Thoughts'
import Polls from './pages/Polls'
import Spin from './pages/Spin'
import Inventory from './pages/Inventory'
import Friends from './pages/Friends'
import ArtCorner from './pages/ArtCorner'
import Whispers from './pages/Whispers'
import WhisperCompose from './pages/WhisperCompose'
import WhisperComments from './pages/WhisperComments'
import GlobalSearch from './pages/GlobalSearch'
import RandomChat from './pages/Randomchat'
import ChessClub from './games/chess/ChessClub'
import ChessGamePage from './games/chess/ChessGamePage'
import PurpleHeartRoom from './pages/PurpleHeartRoom'
import Games from './games/hall/Games'
import Gamers from './pages/Gamers'
import GamePage from './games/GamePage'
import Teammates from './pages/Teammates'
import Missions from './pages/Missions'
import Shop from './pages/Shop'
import Pet from './pages/Pet'
import Wishlist from './pages/Wishlist'
import Chat from './pages/Chat'
import Featured from './pages/Featured'
import Verify from './pages/verify'
import Radar from './pages/Radar'
import NotificationsPage from './pages/NotificationsPage'
import ReceivedHearts from './pages/ReceivedHearts'
import More from './pages/More'
import MovieClub from './pages/MovieClub'
import AnimeDiscovery from './pages/AnimeDiscovery'
import Music from './pages/Music'
import Stats from './pages/Stats'
import Study from './pages/Study'
import SuggestedProducts from './pages/SuggestedProducts'
import Businesses from './pages/Businesses'
import BusinessAccount from './pages/BusinessAccount'
import BusinessProfile from './pages/BusinessProfile'
import VerifyOTP from './pages/VerifyOTP'
import ConfirmEmail from './pages/ConfirmEmail'
import ResetPassword from './pages/ResetPassword'
import AdminAdmirers from './pages/AdminAdmirers'
import AdminSlides from './pages/AdminSlides'
import RewardHeartbeat from './components/RewardHeartbeat'
import LoadingScreen from './components/LoadingScreen'
import IntroTour from './components/IntroTour'
import { AnimatedPage } from './components/motion'
import { useAuth } from './context/AuthContext'
import { useTranslation } from './lib/useTranslation'
import { useOnlineStatus } from './lib/useOnlineStatus'
import { initPurchases } from './lib/purchases'
import { supabase } from './supabaseClient'
import { initAds } from './lib/ads'

export default function App() {
  const { session, loading, profile, profileFetched, isVerified } = useAuth()
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const isOnline = useOnlineStatus()
  const isChatRoute = location.pathname === '/random-chat' || location.pathname.startsWith('/chat/')
  const [sidebarOpen, setSidebarOpen] = useState(false)

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !session?.user?.id) return
    initPurchases().catch((error) => console.warn('Google Play Billing setup failed', error))
  }, [session?.user?.id])

  useEffect(() => {
    initAds()
  }, [])

  // Catch the app being reopened via the custom URL scheme after
  // Google Sign-In or Password Reset completes in the system browser.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return

    const subPromise = CapacitorApp.addListener('appUrlOpen', async ({ url }) => {
      if (!url.includes('login-callback') && !url.includes('reset-password')) return
      try {
        const hashPart = url.split('#')[1]
        if (!hashPart) return
        const params = new URLSearchParams(hashPart)
        const access_token = params.get('access_token')
        const refresh_token = params.get('refresh_token')
        const type = params.get('type')

        if (access_token && refresh_token) {
          const { error } = await supabase.auth.setSession({ access_token, refresh_token })
          if (!error && (type === 'recovery' || url.includes('reset-password'))) {
            navigate('/reset-password')
          }
        }
      } catch {
        // Ignore malformed callback URLs
      }
    })

    return () => {
      subPromise.then((sub) => sub.remove())
    }
  }, [navigate])

  // Close the mobile drawer automatically on every navigation.
  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  if (loading) return <LoadingScreen />

  const isGamesRoute = location.pathname === '/games' || location.pathname.startsWith('/games/')

  // When the network is unavailable, the app shell stays usable for the
  // arcade only. Any other deep link falls back to the Games Hall.
  if (!isOnline && !isGamesRoute) {
    return <Navigate to="/games" replace />
  }

  // A fresh session (login / relaunch) arrives before its profile row.
  // Holding the loading screen here stops the completion check below from
  // firing against a profile that simply hasn't loaded yet. Offline, skip
  // that wait so the cached session can still open the Games Hall.
  if (session && !profileFetched && !profile && isOnline) return <LoadingScreen />

  // Only force completion if user is logged in AND not already on public/complete routes
  const publicRoutes = ['/login', '/register', '/privacy', '/terms', '/support', '/verify-otp', '/confirm-email', '/reset-password']
  const isPublicRoute = publicRoutes.includes(location.pathname)

  // 1. Force verification if logged in but email not confirmed
  if (session && isOnline && !isVerified && !isPublicRoute) {
    return <Navigate to="/verify-otp" replace state={{ email: session.user.email }} />
  }

  // 2. A user who lands on the completion form with a finished profile should
  // never be stuck there — send them back into the app.
  if (session && profile?.username && location.pathname === '/complete-profile') {
    return <Navigate to="/dashboard" replace />
  }

  return (
    <div className="min-h-screen lg:flex">
      {isOnline && <IntroTour />}
      <FloatingHearts />
      {isOnline && <RewardHeartbeat />}
      <PullToRefresh />
      {isOnline && <BannerAd />}
      {isOnline && <Notifications />}
      {isOnline && <NotificationPrompt />}
      {isOnline && <HeartPopupOverlay />}
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {!isChatRoute && <MobileTopBar onMenuClick={() => setSidebarOpen(true)} />}

        <main className={`flex-1${isChatRoute ? '' : ' pb-with-banner'}`}>
          <AnimatedPage>
          <Routes>
            <Route path="/" element={session ? <Navigate to="/dashboard" replace /> : <Home />} />
            <Route path="/login" element={session ? <Navigate to="/dashboard" replace /> : <Login />} />
            <Route path="/register" element={session ? <Navigate to="/dashboard" replace /> : <Register />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/complete-profile" element={<CompleteProfile />} />
            <Route path="/announcements" element={<Announcements />} />
            <Route path="/event" element={<Navigate to="/announcements" replace />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<Terms />} />
            <Route
              path="/rewards"
              element={
                <ProtectedRoute>
                  <Rewards />
                </ProtectedRoute>
              }
            />
            <Route path="/support" element={<Support />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/thoughts" element={<Thoughts />} />
            <Route path="/polls" element={<Polls />} />
            <Route path="/featured" element={<Featured />} />
            <Route
              path="/verify"
              element={
                <ProtectedRoute>
                  <Verify />
                </ProtectedRoute>
              }
            />
            <Route
              path="/radar"
              element={
                <ProtectedRoute>
                  <Radar />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <Settings />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/chat/:username"
              element={
                <ProtectedRoute>
                  <Chat />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/feelings"
              element={
                <ProtectedRoute>
                  <MyFeelings />
                </ProtectedRoute>
              }
            />
            <Route
              path="/received"
              element={
                <ProtectedRoute>
                  <ReceivedHearts />
                </ProtectedRoute>
              }
            />
            <Route
              path="/more"
              element={
                <ProtectedRoute>
                  <More />
                </ProtectedRoute>
              }
            />
            <Route
              path="/suggested-products"
              element={
                <ProtectedRoute>
                  <SuggestedProducts />
                </ProtectedRoute>
              }
            />
            <Route
              path="/businesses"
              element={
                <ProtectedRoute>
                  <Businesses />
                </ProtectedRoute>
              }
            />
            <Route
              path="/business/account"
              element={
                <ProtectedRoute>
                  <BusinessAccount />
                </ProtectedRoute>
              }
            />
            <Route
              path="/business/:id"
              element={
                <ProtectedRoute>
                  <BusinessProfile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/movies"
              element={
                <ProtectedRoute>
                  <MovieClub />
                </ProtectedRoute>
              }
            />
            <Route
              path="/anime"
              element={
                <ProtectedRoute>
                  <AnimeDiscovery />
                </ProtectedRoute>
              }
            />
            <Route
              path="/music"
              element={
                <ProtectedRoute>
                  <Music />
                </ProtectedRoute>
              }
            />
            <Route
              path="/stats"
              element={
                <ProtectedRoute>
                  <Stats />
                </ProtectedRoute>
              }
            />
            <Route
              path="/study"
              element={
                <ProtectedRoute>
                  <Study />
                </ProtectedRoute>
              }
            />
            <Route
              path="/spin"
              element={
                <ProtectedRoute>
                  <Spin />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inventory"
              element={
                <ProtectedRoute>
                  <Inventory />
                </ProtectedRoute>
              }
            />
            <Route
              path="/friends"
              element={
                <ProtectedRoute>
                  <Friends />
                </ProtectedRoute>
              }
            />
            <Route
              path="/art-corner"
              element={
                <ProtectedRoute>
                  <ArtCorner />
                </ProtectedRoute>
              }
            />
            <Route
              path="/whispers"
              element={
                <ProtectedRoute>
                  <Whispers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/whisper/new"
              element={
                <ProtectedRoute>
                  <WhisperCompose />
                </ProtectedRoute>
              }
            />
            <Route
              path="/whisper/:id"
              element={
                <ProtectedRoute>
                  <WhisperComments />
                </ProtectedRoute>
              }
            />
            <Route
              path="/search"
              element={
                <ProtectedRoute>
                  <GlobalSearch />
                </ProtectedRoute>
              }
            />
            <Route
              path="/random-chat"
              element={
                <ProtectedRoute>
                  <RandomChat />
                </ProtectedRoute>
              }
            />
            <Route
              path="/chess"
              element={
                <ProtectedRoute>
                  <ChessGamePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/gamers"
              element={
                <ProtectedRoute>
                  <Gamers />
                </ProtectedRoute>
              }
            />
            <Route path="/gamers-preview" element={<Gamers />} />
            <Route
              path="/games"
              element={
                <ProtectedRoute allowOffline>
                  <Games />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teammates"
              element={
                <ProtectedRoute>
                  <Teammates />
                </ProtectedRoute>
              }
            />
            <Route
              path="/purple-heart"
              element={
                <ProtectedRoute>
                  <PurpleHeartRoom />
                </ProtectedRoute>
              }
            />
            <Route
              path="/games/chess"
              element={
                <ProtectedRoute allowOffline>
                  <ChessGamePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/games/block-blast"
              element={
                <ProtectedRoute allowOffline>
                  <GamePage type="block-blast" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/games/heart-match"
              element={
                <ProtectedRoute allowOffline>
                  <GamePage type="heart-match" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/games/think-same"
              element={
                <ProtectedRoute allowOffline>
                  <GamePage type="think-same" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/games/tic-tac-toe"
              element={
                <ProtectedRoute allowOffline>
                  <GamePage type="tic-tac-toe" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/games/reflex"
              element={
                <ProtectedRoute allowOffline>
                  <GamePage type="reflex" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/games/emoji-riddle"
              element={
                <ProtectedRoute allowOffline>
                  <GamePage type="emoji-riddle" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/missions"
              element={
                <ProtectedRoute>
                  <Missions />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pet"
              element={
                <ProtectedRoute>
                  <Pet />
                </ProtectedRoute>
              }
            />
            <Route
              path="/shop"
              element={
                <ProtectedRoute>
                  <Shop />
                </ProtectedRoute>
              }
            />
            <Route
              path="/wishlist"
              element={
                <ProtectedRoute>
                  <Wishlist />
                </ProtectedRoute>
              }
            />
            <Route
              path="/messages"
              element={
                <ProtectedRoute>
                  <Messages />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile/edit"
              element={
                <ProtectedRoute>
                  <EditProfile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/u/:username"
              element={
                <ProtectedRoute>
                  <UserProfile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/admirers"
              element={
                <ProtectedRoute>
                  <AdminAdmirers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/slides"
              element={
                <ProtectedRoute>
                  <AdminSlides />
                </ProtectedRoute>
              }
            />
            <Route path="/confirm-email" element={<ConfirmEmail />} />
            <Route path="/verify-otp" element={<VerifyOTP />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </AnimatedPage>
        </main>

        <footer className="hidden lg:block text-center text-xs text-muted py-6 space-y-1">
          <p>{t('footer.tagline')}</p>
          <div className="flex items-center justify-center gap-4">
            <a
              href="https://privpol.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-ink hover:underline"
            >
              {t('common.privacy')}
            </a>
            <Link to="/support" className="hover:text-ink hover:underline">
              {t('common.support')}
            </Link>
          </div>
        </footer>

        {!isChatRoute && <BottomTabBar />}
      </div>
    </div>
  )
}
