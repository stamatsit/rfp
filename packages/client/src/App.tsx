import { useState, useEffect, useCallback, lazy, Suspense } from "react"
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom"
import { HomePage } from "./pages"
import Login from "./pages/Login"
import Register from "./pages/Register"
import ChangePassword from "./pages/ChangePassword"
import ForgotPassword from "./pages/ForgotPassword"
import ResetPassword from "./pages/ResetPassword"
import { AuthProvider } from "./contexts/AuthContext"
import { ThemeProvider } from "./contexts/ThemeContext"
import { ProtectedRoute } from "./components/ProtectedRoute"
import { KeyboardShortcuts } from "./components/KeyboardShortcuts"
import { NewEntryPanel } from "./components/NewEntryPanel"
import { Toaster } from "./components/ui/toast"
import { AICompanion } from "./components/AICompanion"
import { CommandPalette } from "./components/CommandPalette"
import { NavRail } from "./components/NavRail"
import { ErrorBoundary } from "./components/ErrorBoundary"
import { loadSettings } from "./components/SettingsPanel"

// Lazy-load non-critical routes to reduce initial bundle size
const ImportWizard = lazy(() => import("./pages/ImportWizard").then(m => ({ default: m.ImportWizard })))
const PhotoUpload = lazy(() => import("./pages/PhotoUpload").then(m => ({ default: m.PhotoUpload })))
const SearchLibrary = lazy(() => import("./pages/SearchLibrary").then(m => ({ default: m.SearchLibrary })))
const ManualEntry = lazy(() => import("./pages/ManualEntry").then(m => ({ default: m.ManualEntry })))
const AIHub = lazy(() => import("./pages/AIHub").then(m => ({ default: m.AIHub })))
const RFPAnalyzer = lazy(() => import("./pages/RFPAnalyzer").then(m => ({ default: m.RFPAnalyzer })))

const Help = lazy(() => import("./pages/Help").then(m => ({ default: m.Help })))
const Support = lazy(() => import("./pages/Support").then(m => ({ default: m.Support })))
const DocumentStudio = lazy(() => import("./pages/DocumentStudio").then(m => ({ default: m.DocumentStudio })))
const TestimonialManager = lazy(() => import("./pages/TestimonialManager").then(m => ({ default: m.TestimonialManager })))
const AIHumanizer = lazy(() => import("./pages/AIHumanizer").then(m => ({ default: m.AIHumanizer })))
const ClientPortfolio = lazy(() => import("./pages/ClientPortfolio").then(m => ({ default: m.ClientPortfolio })))
const ImageConverter = lazy(() => import("./pages/ImageConverter").then(m => ({ default: m.ImageConverter })))
const PitchDeckDesigner = lazy(() => import("./pages/PitchDeckDesigner").then(m => ({ default: m.PitchDeckDesigner })))
const MeetingIntake = lazy(() => import("./pages/MeetingIntake").then(m => ({ default: m.MeetingIntake })))
const Analytics = lazy(() => import("./pages/Analytics").then(m => ({ default: m.Analytics })))
const URLScanner = lazy(() => import("./pages/URLScanner").then(m => ({ default: m.URLScanner })))
const ScannerPortal = lazy(() => import("./pages/ScannerPortal").then(m => ({ default: m.ScannerPortal })))
const AccessibilitySnapshot = lazy(() => import("./pages/AccessibilitySnapshot"))
const Webinars = lazy(() => import("./pages/Webinars").then(m => ({ default: m.Webinars })))
const ContentMatrix = lazy(() => import("./pages/ContentMatrix").then(m => ({ default: m.ContentMatrix })))
const MigrationMatrix = lazy(() => import("./pages/MigrationMatrix").then(m => ({ default: m.MigrationMatrix })))
const TopicIdeation = lazy(() => import("./pages/TopicIdeation").then(m => ({ default: m.TopicIdeation })))
const PortalAdmin = lazy(() => import("./pages/PortalAdmin").then(m => ({ default: m.PortalAdmin })))
const MigrationHub = lazy(() => import("./pages/migration-hub/MigrationHub").then(m => ({ default: m.MigrationHub })))
const StaffClientWorkspace = lazy(() => import("./pages/StaffClientWorkspace").then(m => ({ default: m.StaffClientWorkspace })))
const PortalArea = lazy(() => import("./pages/portal/PortalShell").then(m => ({ default: m.PortalArea })))
const PortalShell = lazy(() => import("./pages/portal/PortalShell").then(m => ({ default: m.PortalShell })))
const PortalToolkit = lazy(() => import("./pages/portal/PortalShell").then(m => ({ default: m.PortalToolkit })))
const PortalLibrary = lazy(() => import("./pages/portal/PortalLibrary").then(m => ({ default: m.PortalLibrary })))
const PortalLogin = lazy(() => import("./pages/portal/PortalAuthPages").then(m => ({ default: m.PortalLogin })))
const PortalSignup = lazy(() => import("./pages/portal/PortalAuthPages").then(m => ({ default: m.PortalSignup })))
const PortalForgot = lazy(() => import("./pages/portal/PortalAuthPages").then(m => ({ default: m.PortalForgot })))
const PortalInvite = lazy(() => import("./pages/portal/PortalAuthPages").then(m => ({ default: m.PortalInvite })))

function PageTransition({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  return (
    <div key={location.pathname} className="animate-fade-in">
      {children}
    </div>
  )
}

function applyFontSize(fontSize: string) {
  const sizes: Record<string, string> = { small: "14px", medium: "16px", large: "18px" }
  document.documentElement.style.fontSize = sizes[fontSize] ?? "16px"
}

function AppRoutes() {
  const location = useLocation()
  const isAuthPage = ["/login", "/register", "/change-password", "/forgot-password", "/reset-password"].includes(location.pathname)
  // Client portal: its own auth, its own shell. No rail, palette, shortcuts, entry panel or companion.
  const isPortalRoute = /^\/portal(\/|$)/.test(location.pathname)
  const [showNewEntry, setShowNewEntry] = useState(false)
  const [newEntryDefaultType, setNewEntryDefaultType] = useState<string | undefined>()
  const [showCommandPalette, setShowCommandPalette] = useState(false)
  const [navRailEnabled, setNavRailEnabled] = useState(() => loadSettings().navRailEnabled ?? false)

  useEffect(() => {
    applyFontSize(loadSettings().fontSize ?? "medium")
  }, [])

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail
      setNewEntryDefaultType(detail?.type || undefined)
      setShowNewEntry(true)
    }
    window.addEventListener("open-new-entry", handler)
    return () => window.removeEventListener("open-new-entry", handler)
  }, [])

  useEffect(() => {
    const handler = () => setShowCommandPalette(true)
    window.addEventListener("open-command-palette", handler)
    return () => window.removeEventListener("open-command-palette", handler)
  }, [])

  useEffect(() => {
    const handler = () => {
      const s = loadSettings()
      setNavRailEnabled(s.navRailEnabled ?? false)
      applyFontSize(s.fontSize ?? "medium")
    }
    window.addEventListener("settings-changed", handler)
    return () => window.removeEventListener("settings-changed", handler)
  }, [])

  const handleNewEntrySaved = useCallback(() => {
    window.dispatchEvent(new CustomEvent("new-entry-saved"))
  }, [])

  return (
    <>
      {!isPortalRoute && <KeyboardShortcuts />}
      {!isPortalRoute && <CommandPalette isOpen={showCommandPalette} onClose={() => setShowCommandPalette(false)} />}
      {navRailEnabled && !isAuthPage && !isPortalRoute && <NavRail />}
      {!isPortalRoute && (
      <NewEntryPanel
        isOpen={showNewEntry}
        onClose={() => setShowNewEntry(false)}
        onSaved={handleNewEntrySaved}
        defaultType={newEntryDefaultType as any}
      />
      )}
      <div className={navRailEnabled && !isAuthPage && !isPortalRoute ? "pl-14" : ""}>
        <PageTransition>
          <ErrorBoundary>
          <Suspense fallback={<div className="flex items-center justify-center h-screen"><div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" /></div>}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/change-password" element={<ChangePassword />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
            <Route path="/import" element={<ProtectedRoute><ImportWizard /></ProtectedRoute>} />
            <Route path="/photos" element={<ProtectedRoute><PhotoUpload /></ProtectedRoute>} />
            <Route path="/search" element={<ProtectedRoute><SearchLibrary /></ProtectedRoute>} />
            <Route path="/new" element={<ProtectedRoute><ManualEntry /></ProtectedRoute>} />
            <Route path="/ai" element={<ProtectedRoute><AIHub /></ProtectedRoute>} />
            <Route path="/insights" element={<Navigate to="/ai?tab=proposals" replace />} />
            <Route path="/case-studies" element={<Navigate to="/ai?tab=client-success" replace />} />
            <Route path="/unified-ai" element={<Navigate to="/ai?tab=unified" replace />} />
            <Route path="/analyze" element={<ProtectedRoute><RFPAnalyzer /></ProtectedRoute>} />
            <Route path="/help" element={<ProtectedRoute><Help /></ProtectedRoute>} />
            <Route path="/support" element={<ProtectedRoute><Support /></ProtectedRoute>} />
            <Route path="/studio" element={<ProtectedRoute><DocumentStudio /></ProtectedRoute>} />
            <Route path="/testimonials" element={<ProtectedRoute><TestimonialManager /></ProtectedRoute>} />
            <Route path="/humanize" element={<ProtectedRoute><AIHumanizer /></ProtectedRoute>} />
            <Route path="/clients" element={<ProtectedRoute><ClientPortfolio /></ProtectedRoute>} />
            <Route path="/convert" element={<ProtectedRoute><ImageConverter /></ProtectedRoute>} />
            <Route path="/pitch-deck" element={<ProtectedRoute><PitchDeckDesigner /></ProtectedRoute>} />
            <Route path="/meetings" element={<ProtectedRoute><MeetingIntake /></ProtectedRoute>} />
            <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
            <Route path="/scanner" element={<ProtectedRoute><ScannerPortal /></ProtectedRoute>} />
            <Route path="/scanner/accessibility" element={<ProtectedRoute><URLScanner /></ProtectedRoute>} />
            <Route path="/scanner/snapshot" element={<ProtectedRoute><AccessibilitySnapshot /></ProtectedRoute>} />
            <Route path="/webinars" element={<ProtectedRoute><Webinars /></ProtectedRoute>} />
            <Route path="/content-matrix" element={<ProtectedRoute><ContentMatrix /></ProtectedRoute>} />
            <Route path="/migration" element={<ProtectedRoute><MigrationMatrix /></ProtectedRoute>} />
            {/* One route for list and topic so a scan started on the list keeps its live stream after navigating. */}
            <Route path="/listening/:topicId?" element={<ProtectedRoute><TopicIdeation /></ProtectedRoute>} />
            <Route path="/migration-hub" element={<ProtectedRoute><MigrationHub /></ProtectedRoute>} />
            <Route path="/portal-admin" element={<ProtectedRoute><PortalAdmin /></ProtectedRoute>} />
            <Route path="/portal-admin/:clientId" element={<ProtectedRoute><StaffClientWorkspace tab="photos" /></ProtectedRoute>} />
            <Route path="/portal-admin/:clientId/toolkit" element={<ProtectedRoute><StaffClientWorkspace tab="toolkit" /></ProtectedRoute>} />
            <Route path="/portal" element={<PortalArea />}>
              <Route path="login" element={<PortalLogin />} />
              {/* A client's own sign-in address: the same page, with that client's user guide. */}
              <Route path="coe" element={<Navigate to="/portal/login?guide=coe" replace />} />
              <Route path="signup" element={<PortalSignup />} />
              <Route path="forgot" element={<PortalForgot />} />
              <Route path="invite/:token" element={<PortalInvite />} />
              <Route element={<PortalShell />}>
                <Route index element={<PortalToolkit />} />
                <Route path="photos" element={<PortalLibrary />} />
                <Route path="uploads" element={<Navigate to="/portal/photos" replace />} />
              </Route>
              <Route path="*" element={<Navigate to="/portal" replace />} />
            </Route>
          </Routes>
          </Suspense>
          </ErrorBoundary>
        </PageTransition>
        {!isPortalRoute && <AICompanion />}
        <Toaster />
      </div>
    </>
  )
}

function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}

export default App
