const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ALLOWED = new Set(['b','strong','i','em','u','h1','h2','h3','p','div','br','ul','ol','li']);

// Keeps allowed tags with all attributes removed; everything else becomes text or is dropped.
const sanitize = (html) => String(html).split(/(<\/?[a-zA-Z][^<>]*>)/).map((part, i) => {
  if (i % 2 === 0) return part.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const [, slash, name] = part.match(/^<(\/?)([a-zA-Z0-9]+)/);
  const tag = name.toLowerCase();
  return ALLOWED.has(tag) ? `<${slash}${tag}>` : '';
}).join('');

// Converts plain text, or a small Markdown subset, into editor HTML.
function toHtml(text, markdown) {
  let list = null, out = '';
  const close = () => { if (list) out += `</${list}>`; list = null; };
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (markdown) {
      line = line.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
      const item = raw.match(/^\s*([-*]|\d+\.)\s+/);
      if (item) {
        const type = /\d/.test(item[1]) ? 'ol' : 'ul';
        if (list !== type) { close(); out += `<${type}>`; list = type; }
        out += `<li>${toHtml(raw.slice(item[0].length), true).replace(/^<p>|<\/p>$/g, '')}</li>`;
        continue;
      }
    }
    close();
    const head = markdown && line.match(/^(#{1,3})\s+(.*)/);
    out += head ? `<h${head[1].length}>${head[2]}</h${head[1].length}>` : `<p>${line || '<br>'}</p>`;
  }
  close();
  return out;
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function cleanTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title || title.length > 120) throw new HttpError(400, 'Title must be 1 to 120 characters.');
  return title;
}

async function readJson(req) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size <= 300_000) chunks.push(c); }
  if (size > 300_000) throw new HttpError(413, 'That is too large. The limit is about 200 KB.');
  try { return JSON.parse(Buffer.concat(chunks).toString() || '{}') || {}; }
  catch { throw new HttpError(400, 'Invalid JSON.'); }
}

function createApp(dbPath) {
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS docs (id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL, content TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS shares (doc_id INTEGER REFERENCES docs(id), user_id INTEGER REFERENCES users(id),
      PRIMARY KEY (doc_id, user_id));
    INSERT OR IGNORE INTO users VALUES (1,'Alice'), (2,'Ben'), (3,'Carla');`);
  const q = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);

  // 404 (not 403) for documents the user cannot see, so their existence is not revealed.
  function access(id, user) {
    const [doc] = q(`SELECT d.*, u.name AS owner FROM docs d JOIN users u ON u.id = d.owner_id
      WHERE d.id = ? AND (d.owner_id = ? OR EXISTS
      (SELECT 1 FROM shares WHERE doc_id = d.id AND user_id = ?))`, id, user, user);
    if (!doc) throw new HttpError(404, 'Document not found.');
    return doc;
  }
  const create = (user, title, content) => ({ id: Number(run(
    'INSERT INTO docs (owner_id, title, content) VALUES (?, ?, ?)', user, title, content).lastInsertRowid) });

  async function api(req, url) {
    const m = req.method, p = url.pathname;
    if (m === 'GET' && p === '/api/users') return q('SELECT * FROM users');
    const user = Number(req.headers['x-user']);
    if (!q('SELECT 1 FROM users WHERE id = ?', user).length) throw new HttpError(401, 'Choose a user.');

    if (p === '/api/docs' && m === 'GET') return q(`SELECT d.id, d.title, d.owner_id, u.name AS owner
      FROM docs d JOIN users u ON u.id = d.owner_id
      WHERE d.owner_id = ? OR d.id IN (SELECT doc_id FROM shares WHERE user_id = ?)
      ORDER BY d.id DESC`, user, user);
    if (p === '/api/docs' && m === 'POST') return create(user, 'Untitled document', '');
    if (p === '/api/import' && m === 'POST') {
      const { filename, text } = await readJson(req);
      const file = String(filename || '').match(/^(.*)\.(txt|md)$/i);
      if (!file || typeof text !== 'string') throw new HttpError(400, 'Only .txt and .md files are supported.');
      return create(user, cleanTitle(file[1].slice(0, 120) || 'Imported'),
        toHtml(text, file[2].toLowerCase() === 'md'));
    }

    const match = p.match(/^\/api\/docs\/(\d+)(\/share)?$/);
    if (!match) throw new HttpError(404, 'Not found.');
    const id = Number(match[1]);
    if (m === 'GET' && !match[2]) {
      const doc = access(id, user);
      doc.sharedWith = q('SELECT u.id, u.name FROM shares s JOIN users u ON u.id = s.user_id WHERE doc_id = ?', id);
      return doc;
    }
    if (m === 'PUT' && !match[2]) {
      const body = await readJson(req);
      const doc = access(id, user);
      const title = cleanTitle(body.title);
      if (title !== doc.title && doc.owner_id !== user) throw new HttpError(403, 'Only the owner can rename.');
      if (typeof body.content !== 'string') throw new HttpError(400, 'Content is required.');
      if (body.version !== doc.version) throw new HttpError(409, 'Someone else saved first. Copy your changes, then reopen.');
      run('UPDATE docs SET title = ?, content = ?, version = version + 1 WHERE id = ?', title, sanitize(body.content), id);
      return { version: doc.version + 1 };
    }
    if (m === 'POST' && match[2]) {
      const { userId } = await readJson(req);
      if (access(id, user).owner_id !== user) throw new HttpError(403, 'Only the owner can share.');
      if (userId === user || !q('SELECT 1 FROM users WHERE id = ?', Number(userId)).length)
        throw new HttpError(400, 'Choose another user.');
      run('INSERT OR IGNORE INTO shares VALUES (?, ?)', id, Number(userId));
      return { ok: true };
    }
    throw new HttpError(405, 'Method not allowed.');
  }

  const server = http.createServer(async (req, res) => {
    const send = (status, type, body) => { res.writeHead(status, { 'content-type': type }); res.end(body); };
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/') return send(200, 'text/html; charset=utf-8',
        fs.readFileSync(path.join(__dirname, 'public/index.html')));
      send(200, 'application/json', JSON.stringify(await api(req, url)));
    } catch (e) {
      if (!e.status) console.error(e);
      send(e.status || 500, 'application/json', JSON.stringify({ error: e.status ? e.message : 'Server error.' }));
    }
  });
  server.on('close', () => db.close());
  return server;
}

module.exports = { createApp, sanitize };
if (require.main === module) {
  const port = process.env.PORT || 3000;
  createApp(process.env.DB_PATH || 'data.db').listen(port, () => console.log(`http://localhost:${port}`));
}
