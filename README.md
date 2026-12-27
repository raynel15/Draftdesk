# Draftdesk
A small document editor with rich text, file import and sharing.

## Run
Requires Node 22.13 or newer. There are no dependencies to install.

    npm start      # http://localhost:3000
    npm test

## Try the sharing flow
1. As Alice, create a document, format it and click Save.
2. Share it with Ben.
3. Switch to Ben. It appears under "Shared with me".

## Supported uploads
`.txt` and `.md` only, up to 200 KB. Each file becomes a new document.
Markdown support: headings 1-3, flat lists, bold and italic. `.docx` is not supported.

## Deploy (for example, Render)
1. Push this folder to GitHub.
2. Create a new Web Service from the repo and choose the Docker runtime.
3. To keep data across restarts and redeploys, attach a persistent disk at `/data`
   and set `DB_PATH=/data/data.db`. Without a disk, data is lost when the instance restarts.

## Limitations
- Login is mocked. Anyone can pick any user, so do not store real data.
- Shared users can edit but cannot rename or share. Access cannot be revoked yet.
- No real-time collaboration. A stale save is rejected instead of overwriting.
