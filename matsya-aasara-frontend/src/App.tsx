
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AppProvider } from './context/AppContext';
import { AssistantPage } from './pages/AssistantPage';
import { EmergencyPage } from './pages/EmergencyPage';
import { HealthcarePage } from './pages/HealthcarePage';
import { HelpPage } from './pages/HelpPage';
import { HomePage } from './pages/HomePage';
import { ProfilePage } from './pages/ProfilePage';
import { SchemesPage } from './pages/SchemesPage';

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/assistant" element={<AssistantPage />} />
            <Route path="/voice" element={<AssistantPage />} />
            <Route path="/schemes" element={<SchemesPage />} />
            <Route path="/emergency" element={<EmergencyPage />} />
            <Route path="/healthcare" element={<HealthcarePage />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="/profile" element={<ProfilePage />} />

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
