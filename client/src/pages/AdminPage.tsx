import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  LogOut,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch, getAdminToken, setAdminToken } from '../api';
import type { Module, NoteItem, Quiz, QuizQuestion, Semester, Subject } from '../api';

interface OverviewData {
  semesters: Semester[];
  subjects: Subject[];
  modules: Module[];
  notes: NoteItem[];
  quizzes: Quiz[];
}

export default function AdminPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as 'import' | 'curriculum' | 'notes' | 'quizzes') || 'import';
  const [tab, setTab] = useState<'import' | 'curriculum' | 'notes' | 'quizzes'>(initialTab);
  const [authed, setAuthed] = useState<boolean>(Boolean(getAdminToken()));
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('admin');
  const [loginError, setLoginError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const [overview, setOverview] = useState<OverviewData>({
    semesters: [],
    subjects: [],
    modules: [],
    notes: [],
    quizzes: [],
  });

  // Bulk import state
  const [importSemId, setImportSemId] = useState('');
  const [newSemName, setNewSemName] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [importFiles, setImportFiles] = useState<FileList | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResults, setImportResults] = useState<
    { subjectName: string; modulesCount: number; topicsCount: number; lecturesCount: number }[]
  >([]);

  // Curriculum forms
  const [semName, setSemName] = useState('');
  const [semCode, setSemCode] = useState('');
  const [subSemId, setSubSemId] = useState('');
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [modSubId, setModSubId] = useState('');
  const [modName, setModName] = useState('');
  const [modHours, setModHours] = useState('6');
  const [topicModId, setTopicModId] = useState('');
  const [topicTitle, setTopicTitle] = useState('');
  const [v1Title, setV1Title] = useState('');
  const [v1Channel, setV1Channel] = useState('');
  const [v1Duration, setV1Duration] = useState('');
  const [v1Url, setV1Url] = useState('');
  const [v2Title, setV2Title] = useState('');
  const [v2Channel, setV2Channel] = useState('');
  const [v2Duration, setV2Duration] = useState('');
  const [v2Url, setV2Url] = useState('');

  // Notes form
  const [noteSubId, setNoteSubId] = useState('');
  const [noteModId, setNoteModId] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteType, setNoteType] = useState<'file' | 'markdown' | 'link'>('file');
  const [noteContent, setNoteContent] = useState('');
  const [noteFile, setNoteFile] = useState<File | null>(null);

  // Quizzes form
  const [quizSemId, setQuizSemId] = useState('');
  const [quizSubId, setQuizSubId] = useState('');
  const [quizTitle, setQuizTitle] = useState('');
  const [quizDesc, setQuizDesc] = useState('');
  const [quizTime, setQuizTime] = useState('15');
  const [activeQuizId, setActiveQuizId] = useState<number | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [qText, setQText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctOpt, setCorrectOpt] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [qExp, setQExp] = useState('');

  async function loadOverview() {
    try {
      const data = await apiFetch<OverviewData>('/api/admin/overview', {}, true);
      setOverview(data);
      if (data.semesters.length > 0 && !importSemId) {
        setImportSemId(String(data.semesters[0].id));
        setSubSemId(String(data.semesters[0].id));
        setQuizSemId(String(data.semesters[0].id));
      }
      if (data.subjects.length > 0 && !modSubId) {
        setModSubId(String(data.subjects[0].id));
        setNoteSubId(String(data.subjects[0].id));
      }
      if (data.modules.length > 0 && !topicModId) {
        setTopicModId(String(data.modules[0].id));
      }
    } catch {
      setAdminToken(null);
      setAuthed(false);
    }
  }

  useEffect(() => {
    if (authed) loadOverview();
  }, [authed]);

  useEffect(() => {
    if (!activeQuizId || !authed) return;
    apiFetch<{ questions: QuizQuestion[] }>(`/api/admin/quizzes/${activeQuizId}`, {}, true).then((res) =>
      setQuizQuestions(res.questions)
    );
  }, [activeQuizId, authed]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await apiFetch<{ token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAdminToken(res.token);
      setAuthed(true);
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    }
  }

  function switchTab(next: 'import' | 'curriculum' | 'notes' | 'quizzes') {
    setTab(next);
    setSearchParams({ tab: next });
    setStatusMsg('');
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    if (!importFiles || importFiles.length === 0) {
      setStatusMsg('Please select at least one .xlsx file.');
      return;
    }
    setImporting(true);
    setStatusMsg('');
    setImportResults([]);
    try {
      const fd = new FormData();
      if (newSemName.trim()) {
        fd.append('new_semester_name', newSemName.trim());
      } else {
        fd.append('semester_id', importSemId);
      }
      fd.append('replace_existing', String(replaceExisting));
      Array.from(importFiles).forEach((f) => fd.append('files', f));

      const res = await apiFetch<{
        imported: { subjectName: string; modulesCount: number; topicsCount: number; lecturesCount: number }[];
      }>('/api/admin/bulk-import', { method: 'POST', body: fd }, true);

      setImportResults(res.imported);
      setStatusMsg(`Imported ${res.imported.length} subject(s) successfully.`);
      setNewSemName('');
      await loadOverview();
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  }

  async function downloadTemplate() {
    const token = getAdminToken();
    const res = await fetch('/api/admin/template.xlsx', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Subject_Study_Guide_Template.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!authed) {
    return (
      <div className="page-wrap" style={{ maxWidth: 440, paddingTop: 64 }}>
        <div className="card" style={{ padding: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <div className="brand-mark">
              <Lock size={17} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Admin Control Panel</h1>
              <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>Sign in to manage semesters, notes &amp; quizzes</div>
            </div>
          </div>

          <form onSubmit={handleLogin} style={{ display: 'grid', gap: 14 }}>
            <div>
              <label className="label">Username</label>
              <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            <div>
              <label className="label">Password</label>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {loginError && (
              <div style={{ color: 'var(--danger)', fontSize: 13.5, fontWeight: 600 }}>{loginError}</div>
            )}
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
              Sign In to Admin
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="page-wrap">
      <div className="semester-banner" style={{ marginBottom: 20 }}>
        <div>
          <span className="badge badge-green" style={{ marginBottom: 6 }}>
            ADMIN CONTROL PANEL
          </span>
          <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800 }}>Curriculum, Notes &amp; Quiz Manager</h1>
        </div>
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setAdminToken(null);
            setAuthed(false);
          }}
        >
          <LogOut size={15} /> Sign Out
        </button>
      </div>

      {/* Admin Tabs */}
      <div className="tabs-bar">
        <button className={`tab-btn ${tab === 'import' ? 'active' : ''}`} onClick={() => switchTab('import')}>
          <FileSpreadsheet size={16} /> Bulk Excel Import
        </button>
        <button className={`tab-btn ${tab === 'curriculum' ? 'active' : ''}`} onClick={() => switchTab('curriculum')}>
          <BookOpen size={16} /> Semesters &amp; Modules
        </button>
        <button className={`tab-btn ${tab === 'notes' ? 'active' : ''}`} onClick={() => switchTab('notes')}>
          <FileText size={16} /> Attach Notes ({overview.notes.length})
        </button>
        <button className={`tab-btn ${tab === 'quizzes' ? 'active' : ''}`} onClick={() => switchTab('quizzes')}>
          <Award size={16} /> Quizzes ({overview.quizzes.length})
        </button>
      </div>

      {statusMsg && (
        <div
          className="card"
          style={{
            padding: '12px 16px',
            marginBottom: 18,
            background: 'var(--brand-soft)',
            borderColor: 'var(--brand-border)',
            color: '#065f46',
            fontWeight: 600,
            fontSize: 14,
          }}
        >
          {statusMsg}
        </div>
      )}

      {/* TAB 1: BULK EXCEL IMPORT */}
      {tab === 'import' && (
        <div className="card" style={{ padding: 24 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, marginBottom: 18 }}>
            <div>
              <h2 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 800 }}>
                Bulk Import Semesters &amp; Subjects (.xlsx)
              </h2>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-secondary)' }}>
                Upload one or multiple Excel study guides at once. Each file becomes a subject with all modules, topics, and Video 1 &amp; Video 2 lectures.
              </p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={downloadTemplate}>
              <Download size={15} /> Download .xlsx Template
            </button>
          </div>

          <form onSubmit={handleBulkImport} style={{ display: 'grid', gap: 16, maxWidth: 680 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div>
                <label className="label">Target Existing Semester</label>
                <select
                  className="select"
                  value={importSemId}
                  onChange={(e) => setImportSemId(e.target.value)}
                  disabled={Boolean(newSemName.trim())}
                >
                  {overview.semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Or Create New Semester</label>
                <input
                  className="input"
                  placeholder="e.g. Semester 3"
                  value={newSemName}
                  onChange={(e) => setNewSemName(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="label">Select Excel Files (.xlsx)</label>
              <input
                type="file"
                accept=".xlsx,.xls"
                multiple
                className="input"
                onChange={(e) => setImportFiles(e.target.files)}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
              />
              Replace existing modules/topics if a subject with the same name already exists in this semester
            </label>

            <div>
              <button type="submit" className="btn btn-primary" disabled={importing}>
                <Upload size={16} /> {importing ? 'Importing...' : 'Run Bulk Import'}
              </button>
            </div>
          </form>

          {importResults.length > 0 && (
            <div style={{ marginTop: 22 }}>
              <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>Import Summary</h3>
              <div style={{ display: 'grid', gap: 8 }}>
                {importResults.map((r, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '10px 14px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 14,
                    }}
                  >
                    <strong>{r.subjectName}</strong>
                    <span style={{ color: 'var(--ink-secondary)' }}>
                      {r.modulesCount} modules &bull; {r.topicsCount} topics &bull; {r.lecturesCount} lectures
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CURRICULUM MANAGER */}
      {tab === 'curriculum' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 18 }}>
          {/* Add Semester */}
          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Add Semester</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch(
                  '/api/admin/semesters',
                  { method: 'POST', body: JSON.stringify({ name: semName, code: semCode }) },
                  true
                );
                setSemName('');
                setSemCode('');
                setStatusMsg('Semester added.');
                loadOverview();
              }}
              style={{ display: 'grid', gap: 10 }}
            >
              <input
                className="input"
                placeholder="Semester Name (e.g. Semester 3)"
                value={semName}
                onChange={(e) => setSemName(e.target.value)}
                required
              />
              <input
                className="input"
                placeholder="Code (e.g. SEM-3)"
                value={semCode}
                onChange={(e) => setSemCode(e.target.value)}
              />
              <button className="btn btn-primary btn-sm" type="submit">
                <Plus size={14} /> Add Semester
              </button>
            </form>

            <div style={{ marginTop: 16, display: 'grid', gap: 6 }}>
              {overview.semesters.map((s) => (
                <div
                  key={s.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'var(--surface-muted)',
                    fontSize: 13.5,
                  }}
                >
                  <strong>{s.name}</strong>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={async () => {
                      if (!confirm(`Delete ${s.name} and all its subjects?`)) return;
                      await apiFetch(`/api/admin/semesters/${s.id}`, { method: 'DELETE' }, true);
                      loadOverview();
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Add Subject */}
          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Add Subject</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch(
                  '/api/admin/subjects',
                  { method: 'POST', body: JSON.stringify({ semester_id: subSemId, name: subName, code: subCode }) },
                  true
                );
                setSubName('');
                setSubCode('');
                setStatusMsg('Subject added.');
                loadOverview();
              }}
              style={{ display: 'grid', gap: 10 }}
            >
              <select className="select" value={subSemId} onChange={(e) => setSubSemId(e.target.value)}>
                {overview.semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                className="input"
                placeholder="Subject Name"
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                required
              />
              <input
                className="input"
                placeholder="Subject Code (e.g. CS201)"
                value={subCode}
                onChange={(e) => setSubCode(e.target.value)}
              />
              <button className="btn btn-primary btn-sm" type="submit">
                <Plus size={14} /> Add Subject
              </button>
            </form>
          </div>

          {/* Add Module */}
          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Add Module</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch(
                  '/api/admin/modules',
                  {
                    method: 'POST',
                    body: JSON.stringify({ subject_id: modSubId, name: modName, lecture_hours: Number(modHours) }),
                  },
                  true
                );
                setModName('');
                setStatusMsg('Module added.');
                loadOverview();
              }}
              style={{ display: 'grid', gap: 10 }}
            >
              <select className="select" value={modSubId} onChange={(e) => setModSubId(e.target.value)}>
                {overview.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
              <input
                className="input"
                placeholder="Module Name (e.g. Module I: Basics)"
                value={modName}
                onChange={(e) => setModName(e.target.value)}
                required
              />
              <input
                className="input"
                type="number"
                step="0.5"
                placeholder="Lecture Hours"
                value={modHours}
                onChange={(e) => setModHours(e.target.value)}
              />
              <button className="btn btn-primary btn-sm" type="submit">
                <Plus size={14} /> Add Module
              </button>
            </form>
          </div>

          {/* Add Topic + Dual Lectures */}
          <div className="card" style={{ padding: 20, gridColumn: '1 / -1' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Add Topic with Dual Lectures</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch(
                  '/api/admin/topics',
                  {
                    method: 'POST',
                    body: JSON.stringify({
                      module_id: topicModId,
                      title: topicTitle,
                      lectures: [
                        { option_number: 1, title: v1Title, channel: v1Channel, duration: v1Duration, youtube_url: v1Url },
                        { option_number: 2, title: v2Title, channel: v2Channel, duration: v2Duration, youtube_url: v2Url },
                      ],
                    }),
                  },
                  true
                );
                setTopicTitle('');
                setV1Title('');
                setV1Channel('');
                setV1Duration('');
                setV1Url('');
                setV2Title('');
                setV2Channel('');
                setV2Duration('');
                setV2Url('');
                setStatusMsg('Topic and lectures added.');
                loadOverview();
              }}
              style={{ display: 'grid', gap: 12 }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
                <select className="select" value={topicModId} onChange={(e) => setTopicModId(e.target.value)}>
                  {overview.modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <input
                  className="input"
                  placeholder="Syllabus Topic Title"
                  value={topicTitle}
                  onChange={(e) => setTopicTitle(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div style={{ padding: 12, borderRadius: 8, background: 'var(--surface-muted)', display: 'grid', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>Lecture Option 1</strong>
                  <input className="input" placeholder="Video 1 Title" value={v1Title} onChange={(e) => setV1Title(e.target.value)} />
                  <input className="input" placeholder="Channel" value={v1Channel} onChange={(e) => setV1Channel(e.target.value)} />
                  <input className="input" placeholder="Duration (e.g. 12:30)" value={v1Duration} onChange={(e) => setV1Duration(e.target.value)} />
                  <input className="input" placeholder="YouTube URL" value={v1Url} onChange={(e) => setV1Url(e.target.value)} />
                </div>
                <div style={{ padding: 12, borderRadius: 8, background: 'var(--surface-muted)', display: 'grid', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>Lecture Option 2</strong>
                  <input className="input" placeholder="Video 2 Title" value={v2Title} onChange={(e) => setV2Title(e.target.value)} />
                  <input className="input" placeholder="Channel" value={v2Channel} onChange={(e) => setV2Channel(e.target.value)} />
                  <input className="input" placeholder="Duration (e.g. 15:00)" value={v2Duration} onChange={(e) => setV2Duration(e.target.value)} />
                  <input className="input" placeholder="YouTube URL" value={v2Url} onChange={(e) => setV2Url(e.target.value)} />
                </div>
              </div>

              <div>
                <button className="btn btn-primary btn-sm" type="submit">
                  <Plus size={14} /> Save Topic &amp; Lectures
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: ATTACH NOTES */}
      {tab === 'notes' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 20 }}>
          <div className="card" style={{ padding: 22 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Attach Study Notes</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData();
                if (noteSubId) fd.append('subject_id', noteSubId);
                if (noteModId) fd.append('module_id', noteModId);
                fd.append('title', noteTitle);
                fd.append('note_type', noteType);
                if (noteType === 'file' && noteFile) {
                  fd.append('file', noteFile);
                } else {
                  fd.append('content', noteContent);
                }
                await apiFetch('/api/admin/notes', { method: 'POST', body: fd }, true);
                setNoteTitle('');
                setNoteContent('');
                setNoteFile(null);
                setStatusMsg('Note attached successfully.');
                loadOverview();
              }}
              style={{ display: 'grid', gap: 12 }}
            >
              <div>
                <label className="label">Subject</label>
                <select
                  className="select"
                  value={noteSubId}
                  onChange={(e) => {
                    setNoteSubId(e.target.value);
                    setNoteModId('');
                  }}
                >
                  <option value="">-- Select Subject --</option>
                  {overview.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label">Module (Optional — leave blank for whole subject)</label>
                <select className="select" value={noteModId} onChange={(e) => setNoteModId(e.target.value)}>
                  <option value="">Entire Subject</option>
                  {overview.modules
                    .filter((m) => String(m.subject_id) === noteSubId)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="label">Note Title</label>
                <input
                  className="input"
                  placeholder="e.g. Module 1 Handwritten Formula Sheet"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="label">Attachment Type</label>
                <select
                  className="select"
                  value={noteType}
                  onChange={(e) => setNoteType(e.target.value as 'file' | 'markdown' | 'link')}
                >
                  <option value="file">Upload PDF / Document / Image</option>
                  <option value="markdown">Write Text / Markdown Note</option>
                  <option value="link">External Resource Link (Drive / Notion)</option>
                </select>
              </div>

              {noteType === 'file' ? (
                <div>
                  <label className="label">Select File (PDF, DOCX, PNG, etc.)</label>
                  <input
                    type="file"
                    className="input"
                    onChange={(e) => setNoteFile(e.target.files?.[0] || null)}
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="label">{noteType === 'link' ? 'URL' : 'Note Content'}</label>
                  <textarea
                    className="textarea"
                    rows={4}
                    placeholder={noteType === 'link' ? 'https://...' : 'Write key formulas, summary, or study notes...'}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    required
                  />
                </div>
              )}

              <button type="submit" className="btn btn-primary">
                <Plus size={15} /> Attach Note
              </button>
            </form>
          </div>

          <div className="card" style={{ padding: 22 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Attached Notes ({overview.notes.length})</h2>
            {overview.notes.length === 0 ? (
              <p style={{ color: 'var(--ink-muted)', fontSize: 14 }}>No notes attached yet.</p>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {overview.notes.map((n) => (
                  <div
                    key={n.id}
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div>
                      <span className="badge" style={{ marginBottom: 4 }}>
                        {n.note_type.toUpperCase()}
                      </span>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{n.title}</div>
                      {n.file_name && <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{n.file_name}</div>}
                    </div>
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={async () => {
                        await apiFetch(`/api/admin/notes/${n.id}`, { method: 'DELETE' }, true);
                        loadOverview();
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: QUIZ BUILDER */}
      {tab === 'quizzes' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.2fr)', gap: 20 }}>
          <div className="card" style={{ padding: 22 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>Create Quiz</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await apiFetch<{ id: number }>(
                  '/api/admin/quizzes',
                  {
                    method: 'POST',
                    body: JSON.stringify({
                      semester_id: quizSemId || null,
                      subject_id: quizSubId || null,
                      title: quizTitle,
                      description: quizDesc,
                      time_limit_minutes: Number(quizTime) || 15,
                    }),
                  },
                  true
                );
                setQuizTitle('');
                setQuizDesc('');
                setActiveQuizId(res.id);
                setStatusMsg('Quiz created. Now add MCQ questions on the right.');
                loadOverview();
              }}
              style={{ display: 'grid', gap: 10 }}
            >
              <select className="select" value={quizSemId} onChange={(e) => setQuizSemId(e.target.value)}>
                <option value="">All / General Semester</option>
                {overview.semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select className="select" value={quizSubId} onChange={(e) => setQuizSubId(e.target.value)}>
                <option value="">General Subject</option>
                {overview.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
              <input
                className="input"
                placeholder="Quiz Title"
                value={quizTitle}
                onChange={(e) => setQuizTitle(e.target.value)}
                required
              />
              <textarea
                className="textarea"
                rows={2}
                placeholder="Description"
                value={quizDesc}
                onChange={(e) => setQuizDesc(e.target.value)}
              />
              <input
                className="input"
                type="number"
                placeholder="Time limit (minutes)"
                value={quizTime}
                onChange={(e) => setQuizTime(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm">
                <Plus size={14} /> Create Quiz
              </button>
            </form>

            <h3 style={{ margin: '20px 0 10px', fontSize: 15 }}>Existing Quizzes</h3>
            <div style={{ display: 'grid', gap: 8 }}>
              {overview.quizzes.map((q) => (
                <div
                  key={q.id}
                  onClick={() => setActiveQuizId(q.id)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: `1.5px solid ${activeQuizId === q.id ? 'var(--brand)' : 'var(--border)'}`,
                    background: activeQuizId === q.id ? 'var(--brand-soft)' : 'var(--surface)',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{q.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{q.question_count || 0} questions</div>
                  </div>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await apiFetch(`/api/admin/quizzes/${q.id}`, { method: 'DELETE' }, true);
                      if (activeQuizId === q.id) setActiveQuizId(null);
                      loadOverview();
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="card" style={{ padding: 22 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>
              {activeQuizId ? 'Add Questions to Selected Quiz' : 'Select a Quiz on the Left to Add Questions'}
            </h2>
            {activeQuizId && (
              <>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiFetch(
                      `/api/admin/quizzes/${activeQuizId}/questions`,
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          question_text: qText,
                          option_a: optA,
                          option_b: optB,
                          option_c: optC,
                          option_d: optD,
                          correct_option: correctOpt,
                          explanation: qExp,
                        }),
                      },
                      true
                    );
                    setQText('');
                    setOptA('');
                    setOptB('');
                    setOptC('');
                    setOptD('');
                    setQExp('');
                    const res = await apiFetch<{ questions: QuizQuestion[] }>(
                      `/api/admin/quizzes/${activeQuizId}`,
                      {},
                      true
                    );
                    setQuizQuestions(res.questions);
                    loadOverview();
                  }}
                  style={{ display: 'grid', gap: 10, marginBottom: 18 }}
                >
                  <textarea
                    className="textarea"
                    rows={2}
                    placeholder="Question text"
                    value={qText}
                    onChange={(e) => setQText(e.target.value)}
                    required
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <input className="input" placeholder="Option A" value={optA} onChange={(e) => setOptA(e.target.value)} required />
                    <input className="input" placeholder="Option B" value={optB} onChange={(e) => setOptB(e.target.value)} required />
                    <input className="input" placeholder="Option C" value={optC} onChange={(e) => setOptC(e.target.value)} required />
                    <input className="input" placeholder="Option D" value={optD} onChange={(e) => setOptD(e.target.value)} required />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 8 }}>
                    <select
                      className="select"
                      value={correctOpt}
                      onChange={(e) => setCorrectOpt(e.target.value as 'A' | 'B' | 'C' | 'D')}
                    >
                      <option value="A">Correct: A</option>
                      <option value="B">Correct: B</option>
                      <option value="C">Correct: C</option>
                      <option value="D">Correct: D</option>
                    </select>
                    <input
                      className="input"
                      placeholder="Explanation (optional)"
                      value={qExp}
                      onChange={(e) => setQExp(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Plus size={14} /> Add Question
                  </button>
                </form>

                <div style={{ display: 'grid', gap: 8 }}>
                  {quizQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 10,
                        fontSize: 13.5,
                      }}
                    >
                      <div>
                        <strong>Q{idx + 1}:</strong> {q.question_text}{' '}
                        <span className="badge badge-green">Ans: {q.correct_option}</span>
                      </div>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={async () => {
                          await apiFetch(`/api/admin/questions/${q.id}`, { method: 'DELETE' }, true);
                          setQuizQuestions((prev) => prev.filter((item) => item.id !== q.id));
                          loadOverview();
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
