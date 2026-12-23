import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import HostPage from './pages/HostPage';
import PlayPage from './pages/PlayPage';
import ZoomTestPage from './pages/ZoomTestPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/host" element={<HostPage />} />
        <Route path="/play" element={<PlayPage />} />
        <Route path="*" element={<Navigate to="/host" replace />} />
        <Route path="/zoom-test" element={<ZoomTestPage />} />
      </Routes>
    </BrowserRouter>
  );
}