import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Monitor,
  Play,
  Search,
  Tv,
  Video,
} from 'lucide-react';
import { apiFetch } from '../api';
import type { CurriculumResponse, Lecture, Module, NoteItem, Topic } from '../api';

export default function StudyRoomPage() {
  const { id } = useParams();
  const [data, setData] = useState<CurriculumResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTopicId, setActiveTopicId] = useState<number | null>(null);
  const [activeOption, setActiveOption] = useState<number>(1);
  const [expandedModules, setExpandedModules] = useState<Record<number, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'syllabus' | 'notes'>('syllabus');
  const [theaterMode, setTheaterMode] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiFetch<CurriculumResponse>(`/api/subjects/${id}/curriculum`)
      .then((res) => {
        setData(res);
        const expanded: Record<number, boolean> = {};
        res.modules.forEach((m, idx) => {
          expanded[m.id] = idx === 0;
        });
        setExpandedModules(expanded);

        const firstTopic = res.modules.flatMap((m) => m.topics)[0];
        if (firstTopic) {
          setActiveTopicId(firstTopic.id);
          setActiveOption(firstTopic.lectures[0]?.option_number || 1);
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  const flatTopics = useMemo(() => {
    if (!data) return [];
    const list: { module: Module; topic: Topic }[] = [];
    for (const m of data.modules) {
      for (const t of m.topics) {
        list.push({ module: m, topic: t });
      }
    }
    return list;
  }, [data]);

  const currentIdx = flatTopics.findIndex((item) => item.topic.id === activeTopicId);
  const currentEntry = currentIdx >= 0 ? flatTopics[currentIdx] : flatTopics[0];
  const currentTopic = currentEntry?.topic;
  const currentModule = currentEntry?.module;

  const currentLectures: Lecture[] = currentTopic?.lectures || [];
  const activeLecture =
    currentLectures.find((l) => l.option_number === activeOption) || currentLectures[0] || null;

  const combinedNotes: { scope: string; note: NoteItem }[] = useMemo(() => {
    if (!data || !currentTopic || !currentModule) return [];
    return [
      ...currentTopic.notes.map((note) => ({ scope: 'Topic Note', note })),
      ...currentModule.notes.map((note) => ({ scope: 'Module Note', note })),
      ...data.subjectNotes.map((note) => ({ scope: 'Subject Note', note })),
    ];
  }, [data, currentTopic, currentModule]);

  const totalTopics = flatTopics.length;
  const completedCount = flatTopics.filter((x) => x.topic.is_completed).length;
  const progressPct = totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0;

  async function toggleTopicComplete(topic: Topic, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    const nextVal = !topic.is_completed;
    await apiFetch(`/api/topics/${topic.id}/progress`, {
      method: 'PATCH',
      body: JSON.stringify({ is_completed: nextVal }),
    });
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        modules: prev.modules.map((m) => ({
          ...m,
          topics: m.topics.map((t) => (t.id === topic.id ? { ...t, is_completed: nextVal } : t)),
        })),
      };
    });
  }

  function selectTopic(topic: Topic, moduleId: number) {
    setActiveTopicId(topic.id);
    setActiveOption(topic.lectures[0]?.option_number || 1);
    setExpandedModules((prev) => ({ ...prev, [moduleId]: true }));
  }

  if (loading) {
    return (
      <div className="page-wrap">
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--ink-muted)' }}>
          Loading study workspace...
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page-wrap">
        <div className="card" style={{ padding: 48, textAlign: 'center' }}>
          Subject not found. <Link to="/">Back to Home</Link>
        </div>
      </div>
    );
  }

  const { subject, modules } = data;
  const filteredModules = modules
    .map((m) => ({
      ...m,
      topics: m.topics.filter(
        (t) =>
          !searchQuery.trim() ||
          t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.name.toLowerCase().includes(searchQuery.toLowerCase())
      ),
    }))
    .filter((m) => m.topics.length > 0 || !searchQuery.trim());

  return (
    <div className={`study-shell ${theaterMode ? 'theater' : ''}`}>
      {/* Top Action Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link to="/" className="btn btn-secondary btn-sm">
            <ArrowLeft size={15} /> All Subjects
          </Link>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: theaterMode ? '#94a3b8' : 'var(--ink-muted)' }}>
              {subject.semester_name} &bull; {subject.code || 'COURSE'}
            </div>
            <div style={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em' }}>{subject.name}</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginRight: 6 }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--brand-bright)' }}>{progressPct}%</span>
            <div className="progress-track" style={{ width: 110 }}>
              <div
                className="progress-fill"
                style={{ width: `${progressPct}%`, background: subject.accent_color || 'var(--brand)' }}
              />
            </div>
          </div>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setTheaterMode((v) => !v)}
            title="Toggle focus theater mode"
          >
            {theaterMode ? <Monitor size={15} /> : <Tv size={15} />}
            {theaterMode ? 'Light Mode' : 'Theater Mode'}
          </button>
        </div>
      </div>

      <div className="study-grid">
        {/* LEFT: Video Player + Dual Lecture Switcher + Syllabus/Notes */}
        <div>
          {/* Video Embed */}
          <div className="video-frame-wrap">
            {activeLecture?.youtube_id ? (
              <iframe
                key={activeLecture.youtube_id}
                src={`https://www.youtube.com/embed/${activeLecture.youtube_id}?rel=0`}
                title={activeLecture.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#cbd5e1',
                  padding: 24,
                  textAlign: 'center',
                }}
              >
                <Video size={42} style={{ marginBottom: 10, opacity: 0.7 }} />
                <p style={{ margin: 0, fontWeight: 600 }}>No embeddable video attached to this lecture option yet.</p>
                {activeLecture?.youtube_url && (
                  <a
                    href={activeLecture.youtube_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary btn-sm"
                    style={{ marginTop: 12 }}
                  >
                    Open Video Link <ExternalLink size={14} />
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Topic Title + Prev/Next + Complete */}
          {currentTopic && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                marginTop: 16,
              }}
            >
              <div style={{ flex: 1, minWidth: 240 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--brand)', marginBottom: 4 }}>
                  {currentModule?.name}
                </div>
                <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, lineHeight: 1.3 }}>
                  {currentTopic.title}
                </h1>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  className={`btn btn-sm ${currentTopic.is_completed ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => toggleTopicComplete(currentTopic)}
                >
                  <CheckCircle2 size={15} />
                  {currentTopic.is_completed ? 'Completed' : 'Mark Complete'}
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={currentIdx <= 0}
                  onClick={() => {
                    const prev = flatTopics[currentIdx - 1];
                    if (prev) selectTopic(prev.topic, prev.module.id);
                  }}
                >
                  <ChevronLeft size={15} /> Prev
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={currentIdx >= flatTopics.length - 1}
                  onClick={() => {
                    const next = flatTopics[currentIdx + 1];
                    if (next) selectTopic(next.topic, next.module.id);
                  }}
                >
                  Next <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}

          {/* Dual Lecture Option Switcher */}
          {currentLectures.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: theaterMode ? '#94a3b8' : 'var(--ink-muted)',
                  marginBottom: 8,
                }}
              >
                Choose Lecture Option ({currentLectures.length} Available)
              </div>
              <div className="lecture-switcher">
                {currentLectures.map((lec) => {
                  const isActive = activeLecture?.id === lec.id;
                  return (
                    <button
                      key={lec.id}
                      type="button"
                      className={`lecture-option-card ${isActive ? 'active' : ''}`}
                      onClick={() => setActiveOption(lec.option_number)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                        <span className="lecture-opt-badge">
                          <Play size={12} fill="currentColor" />
                          Lecture Option {lec.option_number}
                        </span>
                        {lec.duration && (
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: 12,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              opacity: 0.8,
                            }}
                          >
                            <Clock size={12} /> {lec.duration}
                          </span>
                        )}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 14.5, lineHeight: 1.35 }}>{lec.title}</div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginTop: 'auto',
                          paddingTop: 4,
                          fontSize: 12.5,
                          opacity: 0.82,
                        }}
                      >
                        <span>{lec.channel || 'YouTube'}</span>
                        <span style={{ fontWeight: 700, color: isActive ? 'var(--brand)' : 'inherit' }}>
                          {isActive ? 'Playing Now' : 'Switch to this →'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Study Tabs: Syllabus Breakdown & Attached Notes */}
          <div
            className="card"
            style={{
              marginTop: 20,
              padding: 20,
              background: theaterMode ? '#131c2e' : 'var(--surface)',
              borderColor: theaterMode ? '#273449' : 'var(--border)',
              color: theaterMode ? '#e2e8f0' : 'var(--ink)',
            }}
          >
            <div className="tabs-bar" style={{ borderColor: theaterMode ? '#273449' : 'var(--border)' }}>
              <button
                className={`tab-btn ${activeTab === 'syllabus' ? 'active' : ''}`}
                onClick={() => setActiveTab('syllabus')}
              >
                <BookOpen size={15} /> Module Syllabus
              </button>
              <button
                className={`tab-btn ${activeTab === 'notes' ? 'active' : ''}`}
                onClick={() => setActiveTab('notes')}
              >
                <FileText size={15} /> Notes &amp; Attachments ({combinedNotes.length})
              </button>
            </div>

            {activeTab === 'syllabus' && currentModule && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{currentModule.name}</h3>
                  <span className="badge">{currentModule.lecture_hours} Lecture Hours</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {currentModule.topics.map((t, idx) => (
                    <div
                      key={t.id}
                      onClick={() => selectTopic(t, currentModule.id)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid',
                        borderColor:
                          t.id === currentTopic?.id
                            ? 'var(--brand)'
                            : theaterMode
                              ? '#273449'
                              : 'var(--border)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, opacity: 0.7 }}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span style={{ fontSize: 14, fontWeight: t.id === currentTopic?.id ? 700 : 500 }}>
                          {t.title}
                        </span>
                      </div>
                      <span style={{ fontSize: 12, opacity: 0.75 }}>{t.lectures.length} lectures</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'notes' && (
              <div>
                {combinedNotes.length === 0 ? (
                  <div style={{ padding: '24px 12px', textAlign: 'center', opacity: 0.78 }}>
                    <FileText size={28} style={{ marginBottom: 8, opacity: 0.6 }} />
                    <p style={{ margin: '0 0 12px', fontSize: 14 }}>
                      No notes attached to this topic, module, or subject yet.
                    </p>
                    <Link to="/admin" className="btn btn-secondary btn-sm">
                      Attach Notes in Admin Panel
                    </Link>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {combinedNotes.map(({ scope, note }) => (
                      <div
                        key={note.id}
                        style={{
                          padding: 14,
                          borderRadius: 10,
                          border: `1px solid ${theaterMode ? '#273449' : 'var(--border)'}`,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                          <div>
                            <span className="badge badge-green" style={{ marginBottom: 6 }}>
                              {scope}
                            </span>
                            <div style={{ fontWeight: 700, fontSize: 15 }}>{note.title}</div>
                          </div>
                          {note.note_type === 'file' && note.file_path && (
                            <a
                              href={note.file_path}
                              target="_blank"
                              rel="noreferrer"
                              download={note.file_name}
                              className="btn btn-primary btn-sm"
                            >
                              <Download size={14} /> {note.file_name || 'Download'}
                            </a>
                          )}
                          {note.note_type === 'link' && note.content && (
                            <a href={note.content} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                              Open Link <ExternalLink size={14} />
                            </a>
                          )}
                        </div>
                        {note.note_type === 'markdown' && note.content && (
                          <div
                            style={{
                              marginTop: 10,
                              paddingTop: 10,
                              borderTop: `1px solid ${theaterMode ? '#273449' : 'var(--border)'}`,
                              whiteSpace: 'pre-wrap',
                              fontSize: 14,
                              lineHeight: 1.6,
                            }}
                          >
                            {note.content}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Curriculum Outline Sidebar */}
        <aside className="curriculum-sidebar">
          <div style={{ padding: 14, borderBottom: `1px solid ${theaterMode ? '#273449' : 'var(--border)'}` }}>
            <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 8 }}>Course Curriculum</div>
            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }}
              />
              <input
                className="input"
                placeholder="Filter syllabus topics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  paddingLeft: 32,
                  background: theaterMode ? '#0f172a' : 'var(--surface)',
                  color: theaterMode ? '#f8fafc' : 'var(--ink)',
                  borderColor: theaterMode ? '#273449' : 'var(--border-strong)',
                }}
              />
            </div>
          </div>

          <div className="curriculum-list">
            {filteredModules.map((mod) => {
              const isOpen = Boolean(expandedModules[mod.id] || searchQuery.trim());
              const modDone = mod.topics.filter((t) => t.is_completed).length;

              return (
                <div key={mod.id}>
                  <button
                    type="button"
                    className="module-header-btn"
                    onClick={() => setExpandedModules((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, lineHeight: 1.35 }}>{mod.name}</div>
                      <div style={{ fontSize: 11.5, opacity: 0.72, marginTop: 3 }}>
                        {modDone}/{mod.topics.length} completed &bull; {mod.lecture_hours} hrs
                      </div>
                    </div>
                    <ChevronDown
                      size={16}
                      style={{
                        transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.15s ease',
                        flexShrink: 0,
                        marginTop: 2,
                      }}
                    />
                  </button>

                  {isOpen &&
                    mod.topics.map((topic) => {
                      const isActive = topic.id === currentTopic?.id;
                      return (
                        <div
                          key={topic.id}
                          className={`topic-row ${isActive ? 'active' : ''}`}
                          onClick={() => selectTopic(topic, mod.id)}
                        >
                          <button
                            type="button"
                            onClick={(e) => toggleTopicComplete(topic, e)}
                            style={{
                              background: 'none',
                              border: 0,
                              padding: 0,
                              cursor: 'pointer',
                              color: topic.is_completed ? 'var(--brand)' : 'var(--ink-muted)',
                              marginTop: 2,
                              flexShrink: 0,
                            }}
                            title={topic.is_completed ? 'Completed' : 'Mark as completed'}
                          >
                            {topic.is_completed ? <CheckCircle2 size={17} /> : <Circle size={17} />}
                          </button>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 13.5, fontWeight: isActive ? 700 : 500, lineHeight: 1.4 }}>
                              {topic.title}
                            </div>
                            <div style={{ fontSize: 11.5, opacity: 0.7, marginTop: 3 }}>
                              {topic.lectures.length} lecture{topic.lectures.length === 1 ? '' : 's'}
                              {topic.notes.length > 0 ? ` • ${topic.notes.length} note` : ''}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
