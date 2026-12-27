# Architecture note
**Shape:** one Node process serves a single HTML page and a JSON API, backed by SQLite
(`users`, `docs`, `shares`). Both HTTP and SQLite are built into Node, so setup is one command.

**Prioritized**
- A complete flow: create, format, save, share, reopen.
- Access rules enforced on the server, covered by an API test.
- Stored HTML is sanitized against a tag allowlist, because shared content is an XSS risk.
- Version checks, so two editors cannot silently overwrite each other.

**Traded off**
- `contenteditable` with `execCommand` (deprecated but widely supported) instead of an editor
  library. With more time: TipTap or ProseMirror.
- Mocked auth instead of accounts and sessions.
- No framework or build step. A larger product would justify React or Laravel.

**Next:** real login, revoking access, view-only role, autosave, `.docx` import.
