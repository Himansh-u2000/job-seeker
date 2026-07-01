import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ServiceStatusPage from './pages/ServiceStatusPage.jsx';
import Companies from './pages/Companies.jsx';
import JobsFeed from './pages/JobsFeed.jsx';
import Applications from './pages/Applications.jsx';
import Settings from './pages/Settings.jsx';
import Logs from './pages/Logs.jsx';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/jobs" element={<JobsFeed />} />
          <Route path="/applications" element={<Applications />} />
          <Route path="/companies" element={<Companies />} />
          <Route path="/services" element={<ServiceStatusPage />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/logs" element={<Logs />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
