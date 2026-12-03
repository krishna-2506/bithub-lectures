import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import { Award, BookOpen, ShieldCheck } from 'lucide-react';
import HomePage from './pages/HomePage';
import StudyRoomPage from './pages/StudyRoomPage';
import QuizHubPage from './pages/QuizHubPage';
import QuizRunnerPage from './pages/QuizRunnerPage';
import AdminPage from './pages/AdminPage';

export default function App() {
  return (
    <BrowserRouter>
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">
            <span className="brand-mark">SG</span>
            <span>StudyGrid</span>
          </NavLink>

          <nav className="nav-links">
            <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <BookOpen size={16} /> Syllabus &amp; Lectures
            </NavLink>
            <NavLink to="/quizzes" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Award size={16} /> Quizzes
            </NavLink>
            <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <ShieldCheck size={16} /> Admin Panel
            </NavLink>
          </nav>
        </div>
      </header>

      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/subject/:id" element={<StudyRoomPage />} />
          <Route path="/quizzes" element={<QuizHubPage />} />
          <Route path="/quizzes/:id" element={<QuizRunnerPage />} />
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
