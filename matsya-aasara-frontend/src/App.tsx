import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AppProvider } from './context/AppContext';
import { AssistancePage } from './pages/AssistancePage';
import { HomePage } from './pages/HomePage';
import { ProfilePage } from './pages/ProfilePage';
import { ReportIncidentPage } from './pages/ReportIncidentPage';
import { TrackCasePage } from './pages/TrackCasePage';
import { VoiceAssistantPage } from './pages/VoiceAssistantPage';

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/voice" element={<VoiceAssistantPage />} />
            <Route path="/report" element={<ReportIncidentPage />} />
            <Route path="/track" element={<TrackCasePage />} />
            <Route path="/assistance" element={<AssistancePage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
