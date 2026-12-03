const XLSX = require('xlsx');

/**
 * Extracts a 11-char YouTube video ID from standard watch, short youtu.be, embed, or shorts URLs.
 */
function extractYouTubeId(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/live\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const match = trimmed.match(re);
    if (match && match[1]) return match[1];
  }
  return '';
}

/**
 * Normalizes Excel duration values:
 * - Strings like "11:53" or "1:04:10" stay as-is.
 * - Excel serial numbers (fraction of day) or Date objects (from cellDates: true) are formatted cleanly.
 *   Note: In several sheets, mm:ss was entered as hh:mm (e.g. 06:46 -> 06:46:00). We format HH:MM if seconds==0 and hours<24, or total minutes:seconds.
 */
function formatDuration(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'string') return val.trim();
  if (val instanceof Date && !isNaN(val.getTime())) {
    const h = val.getUTCHours();
    const m = val.getUTCMinutes();
    const s = val.getUTCSeconds();
    if (s === 0) {
      return `${h}:${String(m).padStart(2, '0')}`;
    }
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  if (typeof val === 'number' && !isNaN(val)) {
    // Excel serial time: fraction of a 24-hour day
    const totalMinutes = Math.round(val * 24 * 60);
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return `${hrs}:${String(mins).padStart(2, '0')}`;
  }
  return String(val).trim();
}

function normalizeHeader(h) {
  return String(h || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Parses an Excel buffer or file path into grouped modules -> topics -> lectures.
 */
function parseStudyGuideWorkbook(bufferOrPath, isBuffer = false) {
  const wb = isBuffer
    ? XLSX.read(bufferOrPath, { type: 'buffer', cellDates: true })
    : XLSX.readFile(bufferOrPath, { cellDates: true });

  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('Workbook has no sheets');
  }
  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  if (rows.length < 2) {
    throw new Error('Spreadsheet must contain a header row and at least one topic row');
  }

  const headers = rows[0].map(normalizeHeader);
  const colIndex = (candidates) => {
    for (const c of candidates) {
      const idx = headers.indexOf(c);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idxModule = colIndex(['module', 'unit', 'chapter']);
  const idxHours = colIndex(['lecture hours', 'hours', 'duration (hrs)', 'hrs']);
  const idxTopic = colIndex(['topic', 'syllabus topic', 'topics']);

  const idxV1Title = colIndex(['video 1 title', 'lecture 1 title']);
  const idxV1Channel = colIndex(['video 1 channel', 'lecture 1 channel']);
  const idxV1Duration = colIndex(['video 1 duration', 'lecture 1 duration']);
  const idxV1Link = colIndex(['video 1 link', 'video 1 url', 'lecture 1 link']);

  const idxV2Title = colIndex(['video 2 title', 'lecture 2 title']);
  const idxV2Channel = colIndex(['video 2 channel', 'lecture 2 channel']);
  const idxV2Duration = colIndex(['video 2 duration', 'lecture 2 duration']);
  const idxV2Link = colIndex(['video 2 link', 'video 2 url', 'lecture 2 link']);

  if (idxModule === -1 || idxTopic === -1) {
    throw new Error('Missing required "Module" or "Topic" column in spreadsheet');
  }

  const modulesMap = new Map();
  const modulesList = [];
  let lastModuleName = '';
  let lastHours = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((cell) => String(cell || '').trim() === '')) continue;

    const rawModule = String(row[idxModule] || '').trim();
    const moduleName = rawModule || lastModuleName || 'General Module';
    lastModuleName = moduleName;

    const rawHours = idxHours !== -1 ? parseFloat(row[idxHours]) : NaN;
    const hours = !isNaN(rawHours) ? rawHours : lastHours;
    if (!isNaN(rawHours)) lastHours = rawHours;

    const topicTitle = String(row[idxTopic] || '').trim();
    if (!topicTitle) continue;

    if (!modulesMap.has(moduleName)) {
      const modObj = {
        name: moduleName,
        lecture_hours: hours || 0,
        topics: [],
      };
      modulesMap.set(moduleName, modObj);
      modulesList.push(modObj);
    }

    const lectures = [];
    const v1Link = idxV1Link !== -1 ? String(row[idxV1Link] || '').trim() : '';
    const v1Title = idxV1Title !== -1 ? String(row[idxV1Title] || '').trim() : '';
    if (v1Link || v1Title) {
      lectures.push({
        option_number: 1,
        title: v1Title || 'Lecture Option 1',
        channel: idxV1Channel !== -1 ? String(row[idxV1Channel] || '').trim() : '',
        duration: idxV1Duration !== -1 ? formatDuration(row[idxV1Duration]) : '',
        youtube_url: v1Link,
        youtube_id: extractYouTubeId(v1Link),
      });
    }

    const v2Link = idxV2Link !== -1 ? String(row[idxV2Link] || '').trim() : '';
    const v2Title = idxV2Title !== -1 ? String(row[idxV2Title] || '').trim() : '';
    if (v2Link || v2Title) {
      lectures.push({
        option_number: 2,
        title: v2Title || 'Lecture Option 2',
        channel: idxV2Channel !== -1 ? String(row[idxV2Channel] || '').trim() : '',
        duration: idxV2Duration !== -1 ? formatDuration(row[idxV2Duration]) : '',
        youtube_url: v2Link,
        youtube_id: extractYouTubeId(v2Link),
      });
    }

    modulesMap.get(moduleName).topics.push({
      title: topicTitle,
      lectures,
    });
  }

  return modulesList;
}

module.exports = {
  extractYouTubeId,
  formatDuration,
  parseStudyGuideWorkbook,
};
