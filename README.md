# StudyGrid (`bithub-lectures`)

A semester-wise syllabus, dual-lecture video study platform, notes repository, and quiz portal backed by **MySQL**, **Node.js / Express**, and **React + TypeScript**.

---

## Features

- **Semester & Subject Explorer**: Browse subjects organized by semester with module counts, total lecture hours, notes counts, and live topic completion progress.
- **Focused Study Room**:
  - Embedded YouTube lecture player with **Theater Mode** and **Previous / Next Topic** navigation.
  - **Dual Lecture Switcher**: Every syllabus topic supports two curated lecture options (**Lecture Option 1** and **Lecture Option 2**) showing each video's title, channel, duration, and one-click switching.
  - **Curriculum Sidebar**: Collapsible module accordions, live topic search/filter, and persistent completion checkboxes.
  - **Notes & Attachments**: View markdown notes, open external resource links, or download attached PDFs/documents scoped to a topic, module, or subject.
- **Quizzes**: Filterable quiz hub by semester and subject, timed MCQ runner, instant scoring, and per-question explanations.
- **Admin Control Panel** (`/admin`):
  - Protected by JWT authentication (default seeded credentials: `admin` / `admin`).
  - **Bulk Excel Import**: Upload one or multiple `.xlsx` study guides at once into any existing or new semester, plus a downloadable `.xlsx` template.
  - **Curriculum Manager**: Add/delete semesters, subjects, modules, and topics with dual lecture links.
  - **Notes Manager**: Upload files (`uploads/`) or attach markdown/link notes to any subject or module.
  - **Quiz Builder**: Create quizzes and add MCQ questions (`A`–`D`, correct option, explanation).

---

## Tech Stack

- **Backend**: Node.js, Express, `mysql2`, `xlsx` (SheetJS), `multer`, `bcryptjs`, `jsonwebtoken`
- **Database**: MySQL 8.4 (`study_platform`)
- **Frontend**: React 19, TypeScript, Vite, `react-router-dom`, `lucide-react`

---

## Project Structure

```text
├── server/
│   ├── index.js            # Express server + static SPA serving
│   ├── db.js               # MySQL pool, schema creation & default admin seed
│   ├── auth.js             # JWT login & middleware
│   ├── excelParser.js      # Parses .xlsx study guides & extracts YouTube IDs
│   ├── importService.js    # Transactional MySQL curriculum importer
│   ├── seed.js             # Seeds Semester 2 subjects & starter quiz
│   └── routes/
│       ├── public.js       # Semesters, subjects, curriculum, progress, quizzes
│       └── admin.js        # Protected CRUD, file uploads, bulk Excel import
├── client/                 # Vite + React + TypeScript frontend
├── start-app.ps1           # Starts local MySQL (if stopped) + Express server
├── .env.example            # Environment variable template
└── *.xlsx                  # Semester 2 Excel study guides
```

---

## Database Schema (MySQL)

`server/db.js` automatically creates these tables on startup:
- `admins` — Admin login accounts (`username`, `password_hash`)
- `semesters` — Semesters (`Semester 2`, etc.)
- `subjects` — Subjects linked to a semester
- `modules` — Syllabus modules with `lecture_hours`
- `topics` — Topic-wise syllabus items with `is_completed` tracking
- `lectures` — Dual lecture options (`option_number` 1 or 2, `title`, `channel`, `duration`, `youtube_url`, `youtube_id`)
- `notes` — File uploads, markdown notes, or links attached to subjects/modules/topics
- `quizzes` & `quiz_questions` — Timed MCQ assessments

---

## Getting Started

### 1. Configure Environment
Copy `.env.example` to `.env` and update your MySQL credentials if needed:
```env
HOST=localhost
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=study_platform
JWT_SECRET=change_this_secret
```

### 2. Install Dependencies & Build Frontend
```powershell
npm install
npm --prefix client install
npm --prefix client run build
```

### 3. Create Database & Seed Semester 2
Make sure MySQL is running and create the database:
```sql
CREATE DATABASE IF NOT EXISTS study_platform CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```
Then run the seeder to import the `.xlsx` study guides in the project root:
```powershell
node server/seed.js
```

### 4. Start the Application
```powershell
node server/index.js
```
(Or on Windows with local `mysql-data/`, run `.\start-app.ps1`.)

Open **`http://localhost:3000`** in your browser.
Admin panel: **`http://localhost:3000/admin`** (username: `admin`, password: `admin`).

---

## Bulk Importing Other Semesters (`.xlsx` Format)

In **Admin Panel → Bulk Excel Import**, upload one or multiple `.xlsx` files (each filename becomes a subject name). Expected columns:

| Column | Required | Notes |
|---|---|---|
| `Module` | Yes | Module / Unit name |
| `Lecture Hours` (or `Hours`) | No | Numeric hours for the module |
| `Topic` | Yes | Syllabus topic description |
| `Video 1 Title`, `Video 1 Channel`, `Video 1 Duration`, `Video 1 Link` | No | Lecture Option 1 |
| `Video 2 Title`, `Video 2 Channel`, `Video 2 Duration`, `Video 2 Link` | No | Lecture Option 2 |
