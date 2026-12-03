const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const XLSX = require('xlsx');
const { pool } = require('../db');
const { requireAdmin } = require('../auth');
const { parseStudyGuideWorkbook, extractYouTubeId } = require('../excelParser');
const { importSubjectCurriculum } = require('../importService');

const router = express.Router();
router.use(requireAdmin);

const uploadsDir = path.resolve(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const noteStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const uploadNoteFile = multer({ storage: noteStorage, limits: { fileSize: 25 * 1024 * 1024 } });
const uploadExcelFiles = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

router.get('/me', (req, res) => {
  res.json({ username: req.admin.username });
});

// Download sample Excel template for bulk importing other semesters
router.get('/template.xlsx', (_req, res) => {
  const wb = XLSX.utils.book_new();
  const sampleRows = [
    [
      'Module',
      'Lecture Hours',
      'Topic',
      'Video 1 Title',
      'Video 1 Channel',
      'Video 1 Duration',
      'Video 1 Link',
      'Video 2 Title',
      'Video 2 Channel',
      'Video 2 Duration',
      'Video 2 Link',
    ],
    [
      'Module I: Foundations',
      6,
      'Sample Topic 1: Core Concepts',
      'Introductory Lecture (Option 1)',
      'Channel Name',
      '12:30',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'Alternative Explanation (Option 2)',
      'Another Channel',
      '15:10',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Syllabus & Videos');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="Subject_Study_Guide_Template.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

// Admin overview tree (includes inactive semesters & unpublished quizzes)
router.get('/overview', async (_req, res, next) => {
  try {
    const [semesters] = await pool.query('SELECT * FROM semesters ORDER BY sort_order ASC, id ASC');
    const [subjects] = await pool.query('SELECT * FROM subjects ORDER BY sort_order ASC, id ASC');
    const [modules] = await pool.query('SELECT * FROM modules ORDER BY sort_order ASC, id ASC');
    const [notes] = await pool.query('SELECT * FROM notes ORDER BY created_at DESC');
    const [quizzes] = await pool.query(`
      SELECT q.*, sem.name AS semester_name, sub.name AS subject_name, COUNT(qq.id) AS question_count
      FROM quizzes q
      LEFT JOIN semesters sem ON sem.id = q.semester_id
      LEFT JOIN subjects sub ON sub.id = q.subject_id
      LEFT JOIN quiz_questions qq ON qq.quiz_id = q.id
      GROUP BY q.id
      ORDER BY q.created_at DESC
    `);

    res.json({ semesters, subjects, modules, notes, quizzes });
  } catch (err) {
    next(err);
  }
});

// --- SEMESTERS ---
router.post('/semesters', async (req, res, next) => {
  try {
    const { name, code = '', description = '', sort_order = 0, is_active = 1 } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Semester name is required' });
    const [ins] = await pool.query(
      'INSERT INTO semesters (name, code, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?)',
      [String(name).trim(), code, description, Number(sort_order) || 0, is_active ? 1 : 0]
    );
    res.status(201).json({ id: ins.insertId, name: String(name).trim() });
  } catch (err) {
    next(err);
  }
});

router.put('/semesters/:id', async (req, res, next) => {
  try {
    const { name, code, description, sort_order, is_active } = req.body || {};
    await pool.query(
      'UPDATE semesters SET name = ?, code = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ?',
      [name, code || '', description || '', Number(sort_order) || 0, is_active ? 1 : 0, Number(req.params.id)]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/semesters/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM semesters WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- SUBJECTS ---
router.post('/subjects', async (req, res, next) => {
  try {
    const { semester_id, name, code = '', description = '', accent_color = '#059669' } = req.body || {};
    if (!semester_id || !name) return res.status(400).json({ error: 'semester_id and name are required' });
    const [cnt] = await pool.query('SELECT COUNT(*) AS c FROM subjects WHERE semester_id = ?', [Number(semester_id)]);
    const [ins] = await pool.query(
      'INSERT INTO subjects (semester_id, name, code, description, accent_color, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
      [Number(semester_id), String(name).trim(), code, description, accent_color, cnt[0].c + 1]
    );
    res.status(201).json({ id: ins.insertId });
  } catch (err) {
    next(err);
  }
});

router.delete('/subjects/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM subjects WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- MODULES ---
router.post('/modules', async (req, res, next) => {
  try {
    const { subject_id, name, lecture_hours = 0 } = req.body || {};
    if (!subject_id || !name) return res.status(400).json({ error: 'subject_id and name are required' });
    const [cnt] = await pool.query('SELECT COUNT(*) AS c FROM modules WHERE subject_id = ?', [Number(subject_id)]);
    const [ins] = await pool.query(
      'INSERT INTO modules (subject_id, name, lecture_hours, sort_order) VALUES (?, ?, ?, ?)',
      [Number(subject_id), String(name).trim(), Number(lecture_hours) || 0, cnt[0].c + 1]
    );
    res.status(201).json({ id: ins.insertId });
  } catch (err) {
    next(err);
  }
});

router.delete('/modules/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM modules WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- TOPICS & LECTURES ---
router.post('/topics', async (req, res, next) => {
  try {
    const { module_id, title, lectures = [] } = req.body || {};
    if (!module_id || !title) return res.status(400).json({ error: 'module_id and title are required' });
    const [cnt] = await pool.query('SELECT COUNT(*) AS c FROM topics WHERE module_id = ?', [Number(module_id)]);
    const [ins] = await pool.query(
      'INSERT INTO topics (module_id, title, sort_order) VALUES (?, ?, ?)',
      [Number(module_id), String(title).trim(), cnt[0].c + 1]
    );
    const topicId = ins.insertId;
    for (let i = 0; i < lectures.length; i++) {
      const l = lectures[i];
      if (!l.youtube_url && !l.title) continue;
      await pool.query(
        'INSERT INTO lectures (topic_id, option_number, title, channel, duration, youtube_url, youtube_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          topicId,
          l.option_number || i + 1,
          l.title || `Lecture Option ${i + 1}`,
          l.channel || '',
          l.duration || '',
          l.youtube_url || '',
          extractYouTubeId(l.youtube_url || ''),
        ]
      );
    }
    res.status(201).json({ id: topicId });
  } catch (err) {
    next(err);
  }
});

router.delete('/topics/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM topics WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/lectures', async (req, res, next) => {
  try {
    const { topic_id, option_number = 1, title, channel = '', duration = '', youtube_url } = req.body || {};
    if (!topic_id || !title || !youtube_url) {
      return res.status(400).json({ error: 'topic_id, title, and youtube_url are required' });
    }
    const [ins] = await pool.query(
      'INSERT INTO lectures (topic_id, option_number, title, channel, duration, youtube_url, youtube_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [Number(topic_id), Number(option_number), title, channel, duration, youtube_url, extractYouTubeId(youtube_url)]
    );
    res.status(201).json({ id: ins.insertId });
  } catch (err) {
    next(err);
  }
});

router.delete('/lectures/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM lectures WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- NOTES (file upload, markdown, or external link) ---
router.post('/notes', uploadNoteFile.single('file'), async (req, res, next) => {
  try {
    const { subject_id, module_id, topic_id, title, note_type = 'markdown', content = '' } = req.body || {};
    if (!title) return res.status(400).json({ error: 'Note title is required' });

    const filePath = req.file ? `/uploads/${req.file.filename}` : '';
    const fileName = req.file ? req.file.originalname : '';
    const resolvedType = req.file ? 'file' : note_type;

    const [ins] = await pool.query(
      `INSERT INTO notes (subject_id, module_id, topic_id, title, note_type, content, file_path, file_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        subject_id ? Number(subject_id) : null,
        module_id ? Number(module_id) : null,
        topic_id ? Number(topic_id) : null,
        String(title).trim(),
        resolvedType,
        content || '',
        filePath,
        fileName,
      ]
    );
    res.status(201).json({ id: ins.insertId, file_path: filePath, file_name: fileName });
  } catch (err) {
    next(err);
  }
});

router.delete('/notes/:id', async (req, res, next) => {
  try {
    const noteId = Number(req.params.id);
    const [rows] = await pool.query('SELECT file_path FROM notes WHERE id = ?', [noteId]);
    if (rows.length > 0 && rows[0].file_path) {
      const diskPath = path.join(uploadsDir, path.basename(rows[0].file_path));
      if (fs.existsSync(diskPath)) {
        fs.unlinkSync(diskPath);
      }
    }
    await pool.query('DELETE FROM notes WHERE id = ?', [noteId]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- QUIZZES ---
router.get('/quizzes/:id', async (req, res, next) => {
  try {
    const quizId = Number(req.params.id);
    const [quizRows] = await pool.query('SELECT * FROM quizzes WHERE id = ?', [quizId]);
    if (quizRows.length === 0) return res.status(404).json({ error: 'Quiz not found' });
    const [questions] = await pool.query(
      'SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY sort_order ASC, id ASC',
      [quizId]
    );
    res.json({ quiz: quizRows[0], questions });
  } catch (err) {
    next(err);
  }
});

router.post('/quizzes', async (req, res, next) => {
  try {
    const {
      semester_id = null,
      subject_id = null,
      module_id = null,
      title,
      description = '',
      time_limit_minutes = 15,
      is_published = 1,
    } = req.body || {};
    if (!title) return res.status(400).json({ error: 'Quiz title is required' });
    const [ins] = await pool.query(
      `INSERT INTO quizzes (semester_id, subject_id, module_id, title, description, time_limit_minutes, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        semester_id ? Number(semester_id) : null,
        subject_id ? Number(subject_id) : null,
        module_id ? Number(module_id) : null,
        String(title).trim(),
        description,
        Number(time_limit_minutes) || 15,
        is_published ? 1 : 0,
      ]
    );
    res.status(201).json({ id: ins.insertId });
  } catch (err) {
    next(err);
  }
});

router.delete('/quizzes/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM quizzes WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/quizzes/:id/questions', async (req, res, next) => {
  try {
    const quizId = Number(req.params.id);
    const {
      question_text,
      option_a,
      option_b,
      option_c,
      option_d,
      correct_option,
      explanation = '',
    } = req.body || {};
    if (!question_text || !option_a || !option_b || !option_c || !option_d || !correct_option) {
      return res.status(400).json({ error: 'All question fields and correct_option (A-D) are required' });
    }
    const [cnt] = await pool.query('SELECT COUNT(*) AS c FROM quiz_questions WHERE quiz_id = ?', [quizId]);
    const [ins] = await pool.query(
      `INSERT INTO quiz_questions
       (quiz_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        quizId,
        question_text,
        option_a,
        option_b,
        option_c,
        option_d,
        String(correct_option).toUpperCase(),
        explanation,
        cnt[0].c + 1,
      ]
    );
    res.status(201).json({ id: ins.insertId });
  } catch (err) {
    next(err);
  }
});

router.delete('/questions/:id', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM quiz_questions WHERE id = ?', [Number(req.params.id)]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- BULK EXCEL IMPORT ---
router.post('/bulk-import', uploadExcelFiles.array('files', 20), async (req, res, next) => {
  try {
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'Please upload at least one .xlsx file' });
    }

    let semesterId = req.body.semester_id ? Number(req.body.semester_id) : null;
    const newSemesterName = (req.body.new_semester_name || '').trim();
    const replaceExisting = req.body.replace_existing === 'true' || req.body.replace_existing === true;
    const subjectNameOverride = (req.body.subject_name || '').trim();

    if (!semesterId && newSemesterName) {
      const [existingSem] = await pool.query('SELECT id FROM semesters WHERE name = ?', [newSemesterName]);
      if (existingSem.length > 0) {
        semesterId = existingSem[0].id;
      } else {
        const [cnt] = await pool.query('SELECT COUNT(*) AS c FROM semesters');
        const [ins] = await pool.query(
          'INSERT INTO semesters (name, code, sort_order, is_active) VALUES (?, ?, ?, 1)',
          [newSemesterName, newSemesterName.toUpperCase().replace(/\s+/g, '-'), cnt[0].c + 1]
        );
        semesterId = ins.insertId;
      }
    }

    if (!semesterId) {
      return res.status(400).json({ error: 'Select an existing semester or enter a new semester name' });
    }

    const results = [];
    for (const file of files) {
      const derivedName =
        files.length === 1 && subjectNameOverride
          ? subjectNameOverride
          : file.originalname
              .replace(/\s*-\s*YouTube Study Guide\.xlsx$/i, '')
              .replace(/\.xlsx$/i, '')
              .trim();

      const modulesList = parseStudyGuideWorkbook(file.buffer, true);
      const summary = await importSubjectCurriculum({
        semesterId,
        subjectName: derivedName,
        modulesList,
        replaceExisting,
      });
      results.push(summary);
    }

    res.json({ semesterId, imported: results });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
