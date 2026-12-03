const { pool } = require('./db');

const SUBJECT_PALETTE = [
  '#059669', // emerald
  '#0284C7', // sky blue
  '#D97706', // amber
  '#7C3AED', // violet
  '#DC2626', // crimson
  '#0D9488', // teal
];

/**
 * Inserts or replaces a subject's modules/topics/lectures inside a MySQL transaction.
 */
async function importSubjectCurriculum({
  semesterId,
  subjectName,
  subjectCode = '',
  description = '',
  accentColor = '',
  modulesList,
  replaceExisting = false,
}) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let subjectId;
    const [existing] = await conn.query(
      'SELECT id FROM subjects WHERE semester_id = ? AND name = ?',
      [semesterId, subjectName]
    );

    if (existing.length > 0) {
      subjectId = existing[0].id;
      if (replaceExisting) {
        await conn.query('DELETE FROM modules WHERE subject_id = ?', [subjectId]);
      }
    } else {
      const [countRows] = await conn.query(
        'SELECT COUNT(*) AS cnt FROM subjects WHERE semester_id = ?',
        [semesterId]
      );
      const sortOrder = countRows[0].cnt + 1;
      const color = accentColor || SUBJECT_PALETTE[(sortOrder - 1) % SUBJECT_PALETTE.length];
      const [ins] = await conn.query(
        'INSERT INTO subjects (semester_id, name, code, description, accent_color, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
        [semesterId, subjectName, subjectCode, description, color, sortOrder]
      );
      subjectId = ins.insertId;
    }

    const [modCountRows] = await conn.query(
      'SELECT COUNT(*) AS cnt FROM modules WHERE subject_id = ?',
      [subjectId]
    );
    let modOrder = modCountRows[0].cnt;

    let topicsCount = 0;
    let lecturesCount = 0;

    for (const mod of modulesList) {
      modOrder += 1;
      const [modIns] = await conn.query(
        'INSERT INTO modules (subject_id, name, lecture_hours, sort_order) VALUES (?, ?, ?, ?)',
        [subjectId, mod.name, mod.lecture_hours || 0, modOrder]
      );
      const moduleId = modIns.insertId;

      let topicOrder = 0;
      for (const topic of mod.topics) {
        topicOrder += 1;
        const [topIns] = await conn.query(
          'INSERT INTO topics (module_id, title, sort_order) VALUES (?, ?, ?)',
          [moduleId, topic.title, topicOrder]
        );
        const topicId = topIns.insertId;
        topicsCount += 1;

        for (const lec of topic.lectures) {
          await conn.query(
            'INSERT INTO lectures (topic_id, option_number, title, channel, duration, youtube_url, youtube_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
              topicId,
              lec.option_number,
              lec.title,
              lec.channel || '',
              lec.duration || '',
              lec.youtube_url || '',
              lec.youtube_id || '',
            ]
          );
          lecturesCount += 1;
        }
      }
    }

    await conn.commit();
    return {
      subjectId,
      subjectName,
      modulesCount: modulesList.length,
      topicsCount,
      lecturesCount,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { importSubjectCurriculum, SUBJECT_PALETTE };
