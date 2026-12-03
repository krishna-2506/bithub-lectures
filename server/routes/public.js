const express = require('express');
const { pool } = require('../db');

const router = express.Router();

// List all active semesters with summary stats
router.get('/semesters', async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        s.id, s.name, s.code, s.description, s.sort_order, s.is_active,
        COUNT(DISTINCT sub.id) AS subject_count,
        COUNT(DISTINCT m.id) AS module_count,
        COUNT(DISTINCT t.id) AS topic_count,
        COALESCE(SUM(CASE WHEN t.is_completed = 1 THEN 1 ELSE 0 END), 0) AS completed_topics
      FROM semesters s
      LEFT JOIN subjects sub ON sub.semester_id = s.id
      LEFT JOIN modules m ON m.subject_id = sub.id
      LEFT JOIN topics t ON t.module_id = m.id
      WHERE s.is_active = 1
      GROUP BY s.id
      ORDER BY s.sort_order ASC, s.id ASC
    `);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// List subjects for a semester with module/topic/hours stats
router.get('/semesters/:id/subjects', async (req, res, next) => {
  try {
    const semesterId = Number(req.params.id);
    const [rows] = await pool.query(
      `
      SELECT
        sub.id, sub.semester_id, sub.name, sub.code, sub.description, sub.accent_color, sub.sort_order,
        COUNT(DISTINCT m.id) AS module_count,
        COUNT(DISTINCT t.id) AS topic_count,
        COALESCE(SUM(CASE WHEN t.is_completed = 1 THEN 1 ELSE 0 END), 0) AS completed_topics,
        COALESCE((SELECT SUM(m2.lecture_hours) FROM modules m2 WHERE m2.subject_id = sub.id), 0) AS total_hours,
        COUNT(DISTINCT n.id) AS notes_count
      FROM subjects sub
      LEFT JOIN modules m ON m.subject_id = sub.id
      LEFT JOIN topics t ON t.module_id = m.id
      LEFT JOIN notes n ON (n.subject_id = sub.id OR n.module_id = m.id OR n.topic_id = t.id)
      WHERE sub.semester_id = ?
      GROUP BY sub.id
      ORDER BY sub.sort_order ASC, sub.id ASC
      `,
      [semesterId]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Full syllabus tree for a subject (modules -> topics -> lectures + notes)
router.get('/subjects/:id/curriculum', async (req, res, next) => {
  try {
    const subjectId = Number(req.params.id);
    const [subRows] = await pool.query(
      `SELECT sub.*, sem.name AS semester_name, sem.code AS semester_code
       FROM subjects sub
       JOIN semesters sem ON sem.id = sub.semester_id
       WHERE sub.id = ?`,
      [subjectId]
    );
    if (subRows.length === 0) {
      return res.status(404).json({ error: 'Subject not found' });
    }
    const subject = subRows[0];

    const [modules] = await pool.query(
      'SELECT * FROM modules WHERE subject_id = ? ORDER BY sort_order ASC, id ASC',
      [subjectId]
    );

    const moduleIds = modules.map((m) => m.id);
    let topics = [];
    let lectures = [];
    if (moduleIds.length > 0) {
      const [topicRows] = await pool.query(
        `SELECT * FROM topics WHERE module_id IN (?) ORDER BY sort_order ASC, id ASC`,
        [moduleIds]
      );
      topics = topicRows;

      const topicIds = topics.map((t) => t.id);
      if (topicIds.length > 0) {
        const [lecRows] = await pool.query(
          `SELECT * FROM lectures WHERE topic_id IN (?) ORDER BY option_number ASC, id ASC`,
          [topicIds]
        );
        lectures = lecRows;
      }
    }

    // Fetch notes attached to this subject, its modules, or its topics
    const topicIds = topics.map((t) => t.id);
    const [notesRows] = await pool.query(
      `SELECT * FROM notes
       WHERE subject_id = ?
       ${moduleIds.length ? 'OR module_id IN (?)' : ''}
       ${topicIds.length ? 'OR topic_id IN (?)' : ''}
       ORDER BY created_at DESC`,
      [
        subjectId,
        ...(moduleIds.length ? [moduleIds] : []),
        ...(topicIds.length ? [topicIds] : []),
      ]
    );

    const lecturesByTopic = new Map();
    for (const lec of lectures) {
      if (!lecturesByTopic.has(lec.topic_id)) lecturesByTopic.set(lec.topic_id, []);
      lecturesByTopic.get(lec.topic_id).push(lec);
    }

    const notesByTopic = new Map();
    const notesByModule = new Map();
    const subjectNotes = [];
    for (const note of notesRows) {
      if (note.topic_id) {
        if (!notesByTopic.has(note.topic_id)) notesByTopic.set(note.topic_id, []);
        notesByTopic.get(note.topic_id).push(note);
      } else if (note.module_id) {
        if (!notesByModule.has(note.module_id)) notesByModule.set(note.module_id, []);
        notesByModule.get(note.module_id).push(note);
      } else {
        subjectNotes.push(note);
      }
    }

    const topicsByModule = new Map();
    for (const topic of topics) {
      if (!topicsByModule.has(topic.module_id)) topicsByModule.set(topic.module_id, []);
      topicsByModule.get(topic.module_id).push({
        ...topic,
        is_completed: Boolean(topic.is_completed),
        lectures: lecturesByTopic.get(topic.id) || [],
        notes: notesByTopic.get(topic.id) || [],
      });
    }

    const structuredModules = modules.map((mod) => ({
      ...mod,
      lecture_hours: Number(mod.lecture_hours || 0),
      notes: notesByModule.get(mod.id) || [],
      topics: topicsByModule.get(mod.id) || [],
    }));

    res.json({
      subject,
      subjectNotes,
      modules: structuredModules,
    });
  } catch (err) {
    next(err);
  }
});

// Toggle topic completion status
router.patch('/topics/:id/progress', async (req, res, next) => {
  try {
    const topicId = Number(req.params.id);
    const { is_completed } = req.body || {};
    const val = is_completed ? 1 : 0;
    await pool.query('UPDATE topics SET is_completed = ? WHERE id = ?', [val, topicId]);
    res.json({ id: topicId, is_completed: Boolean(val) });
  } catch (err) {
    next(err);
  }
});

// List published quizzes
router.get('/quizzes', async (req, res, next) => {
  try {
    const { semester_id, subject_id } = req.query;
    let where = 'WHERE q.is_published = 1';
    const params = [];
    if (semester_id) {
      where += ' AND q.semester_id = ?';
      params.push(Number(semester_id));
    }
    if (subject_id) {
      where += ' AND q.subject_id = ?';
      params.push(Number(subject_id));
    }

    const [rows] = await pool.query(
      `
      SELECT
        q.*,
        sem.name AS semester_name,
        sub.name AS subject_name,
        sub.accent_color AS subject_color,
        m.name AS module_name,
        COUNT(qq.id) AS question_count
      FROM quizzes q
      LEFT JOIN semesters sem ON sem.id = q.semester_id
      LEFT JOIN subjects sub ON sub.id = q.subject_id
      LEFT JOIN modules m ON m.id = q.module_id
      LEFT JOIN quiz_questions qq ON qq.quiz_id = q.id
      ${where}
      GROUP BY q.id
      ORDER BY q.created_at DESC
      `,
      params
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Get single quiz for taking (without correct answers)
router.get('/quizzes/:id', async (req, res, next) => {
  try {
    const quizId = Number(req.params.id);
    const [quizRows] = await pool.query(
      `SELECT q.*, sem.name AS semester_name, sub.name AS subject_name, m.name AS module_name
       FROM quizzes q
       LEFT JOIN semesters sem ON sem.id = q.semester_id
       LEFT JOIN subjects sub ON sub.id = q.subject_id
       LEFT JOIN modules m ON m.id = q.module_id
       WHERE q.id = ? AND q.is_published = 1`,
      [quizId]
    );
    if (quizRows.length === 0) {
      return res.status(404).json({ error: 'Quiz not found' });
    }
    const [questions] = await pool.query(
      `SELECT id, quiz_id, question_text, option_a, option_b, option_c, option_d, sort_order
       FROM quiz_questions WHERE quiz_id = ? ORDER BY sort_order ASC, id ASC`,
      [quizId]
    );
    res.json({ quiz: quizRows[0], questions });
  } catch (err) {
    next(err);
  }
});

// Submit quiz answers and return graded results
router.post('/quizzes/:id/submit', async (req, res, next) => {
  try {
    const quizId = Number(req.params.id);
    const { answers = {} } = req.body || {};
    const [questions] = await pool.query(
      `SELECT id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation
       FROM quiz_questions WHERE quiz_id = ? ORDER BY sort_order ASC, id ASC`,
      [quizId]
    );
    if (questions.length === 0) {
      return res.status(404).json({ error: 'No questions found for this quiz' });
    }

    let score = 0;
    const breakdown = questions.map((q) => {
      const selected = String(answers[q.id] || '').toUpperCase();
      const isCorrect = selected === q.correct_option;
      if (isCorrect) score += 1;
      return {
        question_id: q.id,
        question_text: q.question_text,
        selected_option: selected || null,
        correct_option: q.correct_option,
        is_correct: isCorrect,
        explanation: q.explanation || '',
      };
    });

    res.json({
      quiz_id: quizId,
      total: questions.length,
      score,
      percentage: Math.round((score / questions.length) * 100),
      breakdown,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
