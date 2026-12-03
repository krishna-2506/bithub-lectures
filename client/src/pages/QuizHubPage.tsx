import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Clock, HelpCircle, Play, Plus } from 'lucide-react';
import { apiFetch } from '../api';
import type { Quiz, Semester } from '../api';

export default function QuizHubPage() {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [selectedSem, setSelectedSem] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([apiFetch<Quiz[]>('/api/quizzes'), apiFetch<Semester[]>('/api/semesters')])
      .then(([q, s]) => {
        setQuizzes(q);
        setSemesters(s);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = quizzes.filter((q) => !selectedSem || String(q.semester_id) === selectedSem);

  return (
    <div className="page-wrap">
      <div className="semester-banner">
        <div>
          <span className="badge badge-green" style={{ marginBottom: 8 }}>
            PRACTICE &amp; ASSESSMENT
          </span>
          <h1 style={{ margin: '0 0 6px', fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>
            Subject &amp; Module Quizzes
          </h1>
          <p style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: 15 }}>
            Test your understanding with timed MCQ quizzes. Attach new quizzes anytime from the Admin Control Panel.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <select
            className="select"
            style={{ width: 200 }}
            value={selectedSem}
            onChange={(e) => setSelectedSem(e.target.value)}
          >
            <option value="">All Semesters</option>
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <Link to="/admin?tab=quizzes" className="btn btn-primary">
            <Plus size={16} /> Attach Quiz
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--ink-muted)' }}>
          Loading quizzes...
        </div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center' }}>
          <Award size={36} color="var(--ink-muted)" style={{ marginBottom: 12 }} />
          <h3 style={{ margin: '0 0 8px' }}>No quizzes available for this filter</h3>
          <p style={{ margin: '0 0 18px', color: 'var(--ink-secondary)' }}>
            Create a quiz and add questions in the Admin Control Panel.
          </p>
          <Link to="/admin?tab=quizzes" className="btn btn-primary">
            Create First Quiz
          </Link>
        </div>
      ) : (
        <div className="subjects-grid">
          {filtered.map((q) => (
            <div key={q.id} className="subject-card">
              <div className="subject-accent-bar" style={{ background: q.subject_color || '#059669' }} />
              <div className="subject-card-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span className="subject-code">{q.semester_name || 'GENERAL'}</span>
                  {q.subject_name && <span className="badge">{q.subject_name}</span>}
                </div>
                <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700 }}>{q.title}</h2>
                <p style={{ margin: '0 0 18px', fontSize: 13.5, color: 'var(--ink-secondary)', flex: 1 }}>
                  {q.description || 'Timed multiple-choice practice quiz with instant explanations.'}
                </p>

                <div style={{ display: 'flex', gap: 16, fontSize: 13, color: 'var(--ink-muted)', marginBottom: 16 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <HelpCircle size={14} /> {q.question_count || 0} Questions
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Clock size={14} /> {q.time_limit_minutes} mins
                  </span>
                </div>

                <Link to={`/quizzes/${q.id}`} className="btn btn-primary" style={{ width: '100%' }}>
                  <Play size={15} /> Start Quiz
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
