# Submission

## Included
- Source: `server.js`, `public/index.html`, `package.json`, `Dockerfile`
- Test: `test.js`
- `README.md`, `ARCHITECTURE.md`, `AI_WORKFLOW.md`, `SUBMISSION.md`
- `VIDEO_URL.txt`

## Access
- Live URL: https://draftdesk-2lg4.onrender.com/
- Test accounts: Alice, Ben, Carla. Pick one from the dropdown; no password.
- Local run: `npm start`, then open http://localhost:3000 (Node 22.13+)

## Working
Create, rename, edit, save and reopen; bold, italic, underline, headings, lists;
`.txt`/`.md` import; sharing with owned and shared lists; SQLite persistence.
The API tests cover sharing, permissions, saved formatting, stale saves and sanitizing.

## Incomplete or not included
No real authentication, access revoking, view-only role, `.docx`, autosave or
real-time collaboration.

## With another 2-4 hours
1. Revoke access and add a view-only role.
2. Autosave.
3. `.docx` import.

Hosted on a free instance: the first load may take about a minute, and data resets when the service restarts or sleeps. Persistence across restarts works locally.