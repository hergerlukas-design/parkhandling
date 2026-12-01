import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell'
import { AuthGate } from './components/AuthGate'
import { AuthProvider } from './lib/auth'
import { ChangelogPage } from './pages/ChangelogPage'
import { CheckinPage } from './pages/CheckinPage'
import { KeySlotsPage } from './pages/KeySlotsPage'
import { SettingsPage } from './pages/SettingsPage'
import { ScanPage } from './pages/ScanPage'
import { ShuttlePage } from './pages/ShuttlePage'
import { StatsPage } from './pages/StatsPage'
import { SitePlanPage } from './pages/SitePlanPage'
import { TasksPage } from './pages/TasksPage'
import { TicketPage } from './pages/TicketPage'
import { ProtocolPage } from './pages/ProtocolPage'
import { TodayPage } from './pages/TodayPage'
import { VehicleDetailPage } from './pages/VehicleDetailPage'
import { VehiclesPage } from './pages/VehiclesPage'

export function App() {
  return (
    <AuthProvider>
      <AuthGate>
        <BrowserRouter>
          <Routes>
            {/* Druckbogen ohne Navigation */}
            <Route path="stellplaetze" element={<KeySlotsPage />} />
            <Route path="schluesselanhaenger" element={<KeySlotsPage />} />
            <Route element={<AppShell />}>
              <Route index element={<TodayPage />} />
              <Route path="lageplan" element={<SitePlanPage />} />
              <Route path="fahrzeuge" element={<VehiclesPage />} />
              <Route path="fahrzeuge/:id" element={<VehicleDetailPage />} />
              <Route path="aufgaben" element={<TasksPage />} />
              <Route path="shuttle" element={<ShuttlePage />} />
              <Route path="scan" element={<ScanPage />} />
              <Route path="einchecken" element={<CheckinPage />} />
              <Route path="scanner" element={<Navigate to="/scan" replace />} />
              <Route path="annahme" element={<TicketPage mode="intake" />} />
              <Route path="rueckgabe" element={<TicketPage mode="handover" />} />
              <Route path="protokoll/:type/:bookingId" element={<ProtocolPage />} />
              <Route path="auswertung" element={<StatsPage />} />
              <Route path="einstellungen" element={<SettingsPage />} />
              <Route path="changelog" element={<ChangelogPage />} />
              <Route path="*" element={<TodayPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthGate>
    </AuthProvider>
  )
}
