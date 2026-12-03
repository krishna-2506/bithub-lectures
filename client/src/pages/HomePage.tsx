import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Clock, FileText, Layers, PlayCircle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../api';
import type { Semester, Subject } from '../api';

export default function HomePage() {
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [selectedSemId, setSelectedSemId] = useState<number | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingSubjects, setLoadingSubjects] = useState(false);

  useEffect(() => {
    apiFetch<Semester[]>('/api/semesters')
      .then((data) => {
        setSemesters(data);
        if (data.length > 0) {
          setSelectedSemId(data[0].id);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedSemId) return;
    setLoadingSubjects(true);
    apiFetch<Subject[]>(`/api/semesters/${selectedSemId}/subjects`)
      .then(setSubjects)
      .finally(() => setLoadingSubjects(false));
  }, [selectedSemId]);

  const activeSemester = semesters.find((s) => s.id === selectedSemId);
  const totalTopics = subjects.reduce((acc, s) => acc + Number(s.topic_count || 0), 0);
  const completedTopics = subjects.reduce((acc, s) => acc + Number(s.completed_topics || 0), 0);
  const totalHours = subjects.reduce((acc, s) => acc + Number(s.total_hours || 0), 0);
  const overallPct = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

  return (
    <div className="page-wrap">
      {/* Semester Switcher */}
      <div className="semester-pills">
        {semesters.map((sem) => (
          <button
            key={sem.id}
            className={`sem-pill ${sem.id === selectedSemId ? 'active' : ''}`}
            onClick={() => setSelectedSemId(sem.id)}
          >
            {sem.name}
          </button>
        ))}
        <Link to="/admin" className="sem-pill" style={{ borderStyle: 'dashed' }}>
          + Add / Import Semester
        </Link>
      </div>

      {/* Semester Overview Banner */}
      {activeSemester && (
        <div className="semester-banner">
          <div style={{ maxWidth: 640 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <span className="badge badge-green">{activeSemester.code || 'ACTIVE CURRICULUM'}</span>
              <span style={{ fontSize: 13, color: 'var(--ink-muted)', fontWeight: 600 }}>
                Dual-Lecture Study Workspace
              </span>
            </div>
            <h1 style={{ margin: '0 0 6px', fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>
              {activeSemester.name} Syllabus &amp; Lectures
            </h1>
            <p style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: 15 }}>
              {activeSemester.description ||
                'Select any subject to explore module-wise syllabus topics, switch between curated lecture options, and access notes.'}
            </p>
          </div>

          <div className="stat-strip">
            <div className="stat-item">
              <span className="stat-value">{subjects.length}</span>
              <span className="stat-label">Subjects</span>
            </div>
            <div className="stat-item">
              <span className="stat-value">{totalTopics}</span>
              <span className="stat-label">Topics</span>
            </div>
            <div className="stat-item">
              <span className="stat-value">{Math.round(totalHours)}h</span>
              <span className="stat-label">Syllabus Hours</span>
            </div>
            <div className="stat-item">
              <span className="stat-value" style={{ color: 'var(--brand)' }}>{overallPct}%</span>
              <span className="stat-label">Completed</span>
            </div>
          </div>
        </div>
      )}

      {/* Subjects Grid */}
      {loading || loadingSubjects ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--ink-muted)' }}>
          Loading curriculum...
        </div>
      ) : subjects.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center' }}>
          <BookOpen size={36} color="var(--ink-muted)" style={{ marginBottom: 12 }} />
          <h3 style={{ margin: '0 0 8px' }}>No subjects in this semester yet</h3>
          <p style={{ margin: '0 0 20px', color: 'var(--ink-secondary)' }}>
            Head to the Admin Panel to bulk import Excel study guides or add subjects manually.
          </p>
          <Link to="/admin" className="btn btn-primary">
            Open Admin Panel
          </Link>
        </div>
      ) : (
        <div className="subjects-grid">
          {subjects.map((sub) => {
            const topicCount = Number(sub.topic_count || 0);
            const doneCount = Number(sub.completed_topics || 0);
            const pct = topicCount > 0 ? Math.round((doneCount / topicCount) * 100) : 0;
            const accent = sub.accent_color || '#059669';

            return (
              <Link key={sub.id} to={`/subject/${sub.id}`} className="subject-card">
                <div className="subject-accent-bar" style={{ background: accent }} />
                <div className="subject-card-body">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <span className="subject-code">{sub.code || 'CORE'}</span>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <CheckCircle2 size={14} color={pct === 100 ? 'var(--brand)' : 'var(--ink-muted)'} />
                      {doneCount}/{topicCount} topics
                    </span>
                  </div>

                  <h2 style={{ margin: '0 0 8px', fontSize: 19, fontWeight: 700, letterSpacing: '-0.01em' }}>
                    {sub.name}
                  </h2>
                  <p style={{ margin: '0 0 18px', fontSize: 13.5, color: 'var(--ink-secondary)', flex: 1 }}>
                    {sub.description || 'Complete module-wise syllabus with dual YouTube lecture options and attached notes.'}
                  </p>

                  {/* Meta stats */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12.5, color: 'var(--ink-muted)', marginBottom: 14 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Layers size={14} /> {sub.module_count || 0} Modules
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Clock size={14} /> {Number(sub.total_hours || 0)} Lecture Hrs
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <FileText size={14} /> {sub.notes_count || 0} Notes
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div style={{ marginBottom: 16 }}>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${pct}%`, background: accent }} />
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: accent }}>
                      <PlayCircle size={16} /> Start Studying
                    </span>
                    <ArrowRight size={16} color="var(--ink-muted)" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
