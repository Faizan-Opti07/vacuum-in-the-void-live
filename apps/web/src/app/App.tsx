import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'
import { DragonPet } from '@/shared/pet/DragonPet'
import { AppLayout } from './AppLayout'

const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage').then(module => ({ default: module.DashboardPage })))
const LearnPage = lazy(() => import('@/features/learn/LearnPage').then(module => ({ default: module.LearnPage })))
const SimulatorPage = lazy(() => import('@/features/simulator/SimulatorPage').then(module => ({ default: module.SimulatorPage })))
const LabsPage = lazy(() => import('@/features/labs/LabsPage').then(module => ({ default: module.LabsPage })))
const LabGuidePage = lazy(() => import('@/features/labs/guide/LabGuidePage').then(module => ({ default: module.LabGuidePage })))
const GuidesPage = lazy(() => import('@/features/labs/guide/GuidesPage').then(module => ({ default: module.GuidesPage })))
const LabRoomPage = lazy(() => import('@/features/labs/LabRoomPage').then(module => ({ default: module.LabRoomPage })))
const StatsPage = lazy(() => import('@/features/progress/StatsPage').then(module => ({ default: module.StatsPage })))
const AwardsPage = lazy(() => import('@/features/progress/AwardsPage').then(module => ({ default: module.AwardsPage })))
const CasesPage = lazy(() => import('@/features/cases/CasesPage').then(module => ({ default: module.CasesPage })))
const CasePage = lazy(() => import('@/features/cases/CasePage').then(module => ({ default: module.CasePage })))
const LessonPage = lazy(() => import('@/features/learn/LessonPage').then(module => ({ default: module.LessonPage })))
const LeaderboardPage = lazy(() => import('@/features/leaderboard/LeaderboardPage').then(module => ({ default: module.LeaderboardPage })))
const EthicsPage = lazy(() => import('@/features/ethics/EthicsPage').then(module => ({ default: module.EthicsPage })))
const AccountPage = lazy(() => import('@/features/account/AccountPage').then(module => ({ default: module.AccountPage })))
const NetworksPage = lazy(() => import('@/features/networks/NetworksPage').then(module => ({ default: module.NetworksPage })))
const NetworkPage = lazy(() => import('@/features/networks/NetworkPage').then(module => ({ default: module.NetworkPage })))
const JoinTeamPage = lazy(() => import('@/features/team/JoinTeamPage').then(module => ({ default: module.JoinTeamPage })))
const MissionPage = lazy(() => import('@/features/mission/MissionPage').then(module => ({ default: module.MissionPage })))
const WalletPage = lazy(() => import('@/features/wallet/WalletPage').then(module => ({ default: module.WalletPage })))
const CertificatesPage = lazy(() => import('@/features/certificates/CertificatesPage').then(module => ({ default: module.CertificatesPage })))
const VerifyPage = lazy(() => import('@/features/certificates/VerifyPage').then(module => ({ default: module.VerifyPage })))
const ConstellationPage = lazy(() => import('@/features/experts/ConstellationPage').then(module => ({ default: module.ConstellationPage })))
const ExpertDeskPage = lazy(() => import('@/features/experts/ExpertDeskPage').then(module => ({ default: module.ExpertDeskPage })))
const ReviewPage = lazy(() => import('@/features/experts/ReviewPage').then(module => ({ default: module.ReviewPage })))
const StagePage = lazy(() => import('@/features/experts/StagePage').then(module => ({ default: module.StagePage })))
const BattlePage = lazy(() => import('@/features/battle/BattlePage').then(module => ({ default: module.BattlePage })))
const EnginePage = lazy(() => import('@/features/engine/EnginePage').then(module => ({ default: module.EnginePage })))

const LoginPage = lazy(() => import('@/features/auth/AuthPages').then(module => ({ default: module.LoginPage })))
const RegisterPage = lazy(() => import('@/features/auth/AuthPages').then(module => ({ default: module.RegisterPage })))
const RecoverPage = lazy(() => import('@/features/auth/AuthPages').then(module => ({ default: module.RecoverPage })))

function RouteFallback() {
  return <main className="route-fallback" aria-label="Loading page"><span /></main>
}

export function App() {
  const { user } = useAuth()
  // Keyed by account so an open lab can never save one learner's progress into another's.
  return (
    <>
      <DragonPet />
      <Suspense key={user?.user_id ?? 'guest'} fallback={<RouteFallback />}>
        <Routes>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="recover" element={<RecoverPage />} />
          <Route element={<AppLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="learn" element={<LearnPage />} />
            <Route path="learn/:lessonId" element={<LessonPage />} />
            <Route path="practice" element={<LabsPage />} />
            <Route path="practice/:labSlug" element={<LabRoomPage />} />
            <Route path="practice/:labSlug/guide" element={<LabGuidePage />} />
            <Route path="guides" element={<GuidesPage />} />
            <Route path="simulator" element={<SimulatorPage />} />
            <Route path="cases" element={<CasesPage />} />
            <Route path="cases/:caseId" element={<CasePage />} />
            <Route path="progress" element={<StatsPage />} />
            <Route path="awards" element={<AwardsPage />} />
            <Route path="leaderboard" element={<LeaderboardPage />} />
            <Route path="experts" element={<ConstellationPage />} />
            <Route path="experts/desk" element={<ExpertDeskPage />} />
            <Route path="experts/review" element={<ReviewPage />} />
            <Route path="experts/live/:sessionId" element={<StagePage />} />
            <Route path="account" element={<AccountPage />} />
            <Route path="networks" element={<NetworksPage />} />
            <Route path="networks/:networkId" element={<NetworkPage />} />
            <Route path="team" element={<JoinTeamPage />} />
            <Route path="mission" element={<MissionPage />} />
            <Route path="wallet" element={<WalletPage />} />
            <Route path="certificates" element={<CertificatesPage />} />
            <Route path="verify/:certificateId?" element={<VerifyPage />} />
            <Route path="battle" element={<BattlePage />} />
            <Route path="engine" element={<EnginePage />} />
            <Route path="ethics" element={<EthicsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  )
}
