# AI Study Assistant

A beginner-friendly full-stack app for turning study notes into summaries, explanations, quizzes, and flashcards. This repository starts with the frontend/backend foundation; study features will be added one at a time.

## Project structure

```text
ai-study-assistant/
|-- backend/
|   |-- src/
|   |   |-- config/
|   |   |-- middleware/
|   |   |-- models/User.js
|   |   |-- models/StudyNote.js
|   |   |-- routes/auth.js
|   |   |-- routes/health.js
|   |   |-- routes/notes.js
|   |   `-- server.js
|   |-- .env.example
|   `-- package.json
|-- frontend/
|   |-- src/
|   |   |-- components/AuthPage.jsx
|   |   |-- components/NotesWorkspace.jsx
|   |   |-- App.jsx
|   |   |-- index.css
|   |   `-- main.jsx
|   |-- index.html
|   `-- package.json
|-- .gitignore
└-- README.md
```

## Requirements

- Node.js 20.19+ or 22.12+ (required by Tailwind CSS 4 and Mongoose 9)
- npm
- MongoDB Community Server locally, or a MongoDB Atlas connection string

AI study actions use the Gemini API. Set `GEMINI_API_KEY` in `backend/.env`; keep secrets out of frontend code and never commit them.

## Run locally

1. In `backend`, copy `.env.example` to `.env`, set `MONGODB_URI`, set `JWT_SECRET` to a random value of at least 32 characters, and set `GEMINI_API_KEY`. `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite`. To generate a JWT secret with Node.js, run:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

2. In a terminal, install and start the backend:

   ```powershell
   cd backend
   npm install
   npm run dev
   ```

3. In a second terminal, install and start the frontend:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

4. Open the local URL printed by Vite. The page checks the backend at `http://localhost:5000/api/health`.

The backend also starts without `MONGODB_URI` so the health endpoint can be tried before MongoDB is configured. It logs that database-backed features are unavailable until the URI is set.

## Current setup

- React + Vite frontend styled with Tailwind CSS
- Express API with a health endpoint
- MongoDB connection with connection status included in the health response
- Student registration and login with bcrypt password hashing and JWTs in HTTP-only cookies
- Protected session lookup and sign-out endpoints
- Authenticated PDF, TXT, and DOCX uploads (up to 10 MB) with extracted document text stored in MongoDB
- Document-based summaries, Q&A, important questions, MCQ quizzes, revision notes, explanations, and flashcards via Gemini
- Per-document chat history stored in MongoDB
- Environment-variable and local-secret files excluded from Git

The authentication API is available at `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, and `/api/auth/logout`. Study notes use `GET /api/notes` to list and recover processing for the signed-in user's uploads, `POST /api/notes` to upload a document, `POST /api/notes/:id/ai` to run a study action, and `GET /api/notes/:id/chat` to retrieve its chat history.
