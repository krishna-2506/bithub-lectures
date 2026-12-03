const fs = require('fs');
const path = require('path');
const { pool, initDatabase } = require('./db');
const { parseStudyGuideWorkbook } = require('./excelParser');
const { importSubjectCurriculum } = require('./importService');

const SUBJECT_META = {
  'Basic Electrical Engineering': {
    code: 'EE101',
    description: 'DC/AC circuits, network theorems, transformers, and electrical machines.',
    accentColor: '#D97706',
  },
  'Biological Sciences for Engineers': {
    code: 'BS102',
    description: 'Origin of life, cellular organization, molecular biology, genetics, and bio-inspired engineering.',
    accentColor: '#059669',
  },
  'C Programming': {
    code: 'CS103',
    description: 'Algorithms, flowcharts, control structures, arrays, functions, pointers, and file handling in C.',
    accentColor: '#0284C7',
  },
  'Engineering Mathematics': {
    code: 'MA104',
    description: 'Ordinary differential equations, Laplace transforms, series solutions, and vector calculus.',
    accentColor: '#7C3AED',
  },
  'Engineering Physics': {
    code: 'PH105',
    description: 'Physical optics, lasers, fiber optics, quantum mechanics, and solid state physics.',
    accentColor: '#DC2626',
  },
};

async function seed() {
  await initDatabase();

  // 1. Ensure Semester 2 exists
  const [semRows] = await pool.query('SELECT id FROM semesters WHERE name = ?', ['Semester 2']);
  let semesterId;
  if (semRows.length > 0) {
    semesterId = semRows[0].id;
  } else {
    const [ins] = await pool.query(
      'INSERT INTO semesters (name, code, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?)',
      [
        'Semester 2',
        'SEM-2',
        'First-year B.Tech Semester 2 core curriculum with dual lecture options per syllabus topic.',
        2,
        1,
      ]
    );
    semesterId = ins.insertId;
  }

  // 2. Import all .xlsx study guides in the workspace root
  const rootDir = path.resolve(__dirname, '..');
  const files = fs.readdirSync(rootDir).filter((f) => f.toLowerCase().endsWith('.xlsx'));

  for (const file of files) {
    const subjectName = file.replace(/\s*-\s*YouTube Study Guide\.xlsx$/i, '').replace(/\.xlsx$/i, '').trim();
    const [existingSub] = await pool.query(
      'SELECT id FROM subjects WHERE semester_id = ? AND name = ?',
      [semesterId, subjectName]
    );
    if (existingSub.length > 0) {
      console.log(`[seed] Skipping existing subject: ${subjectName}`);
      continue;
    }

    const fullPath = path.join(rootDir, file);
    const modulesList = parseStudyGuideWorkbook(fullPath, false);
    const meta = SUBJECT_META[subjectName] || {};
    const result = await importSubjectCurriculum({
      semesterId,
      subjectName,
      subjectCode: meta.code || '',
      description: meta.description || `${subjectName} syllabus & curated video lectures.`,
      accentColor: meta.accentColor || '',
      modulesList,
    });
    console.log(
      `[seed] Imported ${result.subjectName}: ${result.modulesCount} modules, ${result.topicsCount} topics, ${result.lecturesCount} lectures`
    );
  }

  // 3. Seed a sample starter quiz if no quizzes exist yet
  const [quizRows] = await pool.query('SELECT id FROM quizzes LIMIT 1');
  if (quizRows.length === 0) {
    const [subRows] = await pool.query(
      'SELECT id FROM subjects WHERE semester_id = ? AND name = ?',
      [semesterId, 'Basic Electrical Engineering']
    );
    const subjectId = subRows.length > 0 ? subRows[0].id : null;

    const [qIns] = await pool.query(
      'INSERT INTO quizzes (semester_id, subject_id, title, description, time_limit_minutes, is_published) VALUES (?, ?, ?, ?, ?, ?)',
      [
        semesterId,
        subjectId,
        'Basic Electrical Engineering — Module I Diagnostic',
        'Quick concept check on electrical elements, source conversion, and KCL/KVL. Add more quizzes anytime from the Admin panel.',
        10,
        1,
      ]
    );
    const quizId = qIns.insertId;

    const sampleQuestions = [
      [
        'Which of the following is an active electrical element?',
        'Resistor',
        'Inductor',
        'Ideal Voltage Source',
        'Capacitor',
        'C',
        'Active elements can supply net energy to a circuit; voltage and current sources are active elements.',
        1,
      ],
      [
        'Kirchhoff’s Current Law (KCL) is a direct consequence of conservation of:',
        'Energy',
        'Charge',
        'Momentum',
        'Flux',
        'B',
        'KCL states that the algebraic sum of currents entering a node is zero, which follows from conservation of electric charge.',
        2,
      ],
      [
        'When converting a practical voltage source (V in series with R) to an equivalent current source, the parallel resistance is:',
        'R / 2',
        '2R',
        'R',
        '1 / R',
        'C',
        'Source transformation preserves the internal resistance R (moving it from series to parallel) with I = V / R.',
        3,
      ],
    ];

    for (const q of sampleQuestions) {
      await pool.query(
        'INSERT INTO quiz_questions (quiz_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [quizId, ...q]
      );
    }
    console.log('[seed] Seeded starter quiz: Basic Electrical Engineering — Module I Diagnostic');
  }

  console.log('[seed] Done.');
}

if (require.main === module) {
  seed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[seed] Failed:', err);
      process.exit(1);
    });
}

module.exports = { seed };
