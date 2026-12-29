import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AppProvider } from './context/AppContext';
import { AssistancePage } from './pages/AssistancePage';
import { AssistantPage } from './pages/AssistantPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { EmergencyPage } from './pages/EmergencyPage';
import { GuidancePage } from './pages/GuidancePage';
import { HelpPage } from './pages/HelpPage';
import { HomePage } from './pages/HomePage';
import { MarketPricesPage } from './pages/MarketPricesPage';
import { MissingTrackingPage } from './pages/MissingTrackingPage';
import { ProfilePage } from './pages/ProfilePage';
import { ReportIncidentPage } from './pages/ReportIncidentPage';
import { SchemesPage } from './pages/SchemesPage';
import { TrackCasePage } from './pages/TrackCasePage';
import { VisualGuidePage } from './pages/VisualGuidePage';
import { GuidedApplicationPage } from './pages/GuidedApplicationPage';
import { WeatherPage } from './pages/WeatherPage';
import { HealthcarePage } from './pages/HealthcarePage';

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/assistant" element={<AssistantPage />} />
            <Route path="/voice" element={<AssistantPage />} />
            <Route path="/visual-guide" element={<VisualGuidePage />} />
            <Route path="/guided-assistant" element={<GuidedApplicationPage />} />
            <Route path="/cases" element={<TrackCasePage />} />
            <Route path="/track" element={<TrackCasePage />} />
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/offices" element={<GuidancePage />} />
            <Route path="/guidance" element={<GuidancePage />} />
            <Route path="/schemes" element={<SchemesPage />} />
            <Route path="/assistance" element={<SchemesPage />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="/safety-tracking" element={<MissingTrackingPage />} />
            <Route path="/emergency" element={<EmergencyPage />} />
            <Route path="/weather" element={<WeatherPage />} />
            <Route path="/market-prices" element={<MarketPricesPage />} />
            <Route path="/report" element={<ReportIncidentPage />} />
            <Route path="/legacy-assistance" element={<AssistancePage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/healthcare" element={<HealthcarePage />} />
            <Route
              path="*"
              element={
                <main className="mx-auto max-w-3xl px-4 py-20 text-center">
                  <p className="text-sm font-bold uppercase tracking-wide text-teal-700">404</p>
                  <h1 className="mt-2 text-3xl font-extrabold text-ocean-900">Page not found</h1>
                  <p className="mt-3 text-slate-600">This Aasara-AI page does not exist.</p>
                  <Link to="/" className="mt-6 inline-block rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white">
                    Return to home
                  </Link>
                </main>
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
