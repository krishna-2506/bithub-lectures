export interface Semester {
  id: number;
  name: string;
  code: string;
  description: string;
  sort_order: number;
  is_active: number;
  subject_count?: number;
  module_count?: number;
  topic_count?: number;
  completed_topics?: number;
}

export interface Subject {
  id: number;
  semester_id: number;
  name: string;
  code: string;
  description: string;
  accent_color: string;
  sort_order: number;
  module_count?: number;
  topic_count?: number;
  completed_topics?: number;
  total_hours?: number;
  notes_count?: number;
  semester_name?: string;
  semester_code?: string;
}

export interface Lecture {
  id: number;
  topic_id: number;
  option_number: number;
  title: string;
  channel: string;
  duration: string;
  youtube_url: string;
  youtube_id: string;
}

export interface NoteItem {
  id: number;
  subject_id: number | null;
  module_id: number | null;
  topic_id: number | null;
  title: string;
  note_type: 'file' | 'markdown' | 'link';
  content: string;
  file_path: string;
  file_name: string;
  created_at: string;
}

export interface Topic {
  id: number;
  module_id: number;
  title: string;
  sort_order: number;
  is_completed: boolean;
  lectures: Lecture[];
  notes: NoteItem[];
}

export interface Module {
  id: number;
  subject_id: number;
  name: string;
  lecture_hours: number;
  sort_order: number;
  notes: NoteItem[];
  topics: Topic[];
}

export interface CurriculumResponse {
  subject: Subject;
  subjectNotes: NoteItem[];
  modules: Module[];
}

export interface Quiz {
  id: number;
  semester_id: number | null;
  subject_id: number | null;
  module_id: number | null;
  title: string;
  description: string;
  time_limit_minutes: number;
  is_published: number;
  semester_name?: string;
  subject_name?: string;
  subject_color?: string;
  module_name?: string;
  question_count?: number;
}

export interface QuizQuestion {
  id: number;
  quiz_id: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option?: 'A' | 'B' | 'C' | 'D';
  explanation?: string;
}

const TOKEN_KEY = 'studygrid_admin_token';

export function getAdminToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAdminToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T>(url: string, options: RequestInit = {}, auth = false): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (auth) {
    const token = getAdminToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}
