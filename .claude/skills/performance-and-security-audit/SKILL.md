---
name: performance-and-security-audit
description: Checklist for auditing permissions, input validation, secrets, bundle size, queries and rendering in this project. Use before a release, after changing authentication or a server action, or when a page feels slow.
---

# Performance and security audit

## Security

1. List every exported Server Action and route handler. Each must reach `authorize()` with a scope read from the database.
2. Try each role against each action, and a scorekeeper against another competition.
3. Check that public responses contain no email address, no unpublished competition and no user data.
4. Search the client bundle: `grep -rE "MONGODB_URI|passwordHash" .next/static` must find nothing.
5. Check that errors shown to people come from `AppError`.
6. Run `npm audit --omit=dev`.

## Performance

1. Run `npm run build`. Only the 3D worker may load three.js, and only after the page is usable.
2. A public page view with a warm cache makes one small query for the revision.
3. Confirm that a hidden tab closes its live stream, and that a page without a stream still polls.
4. Check that new queries use an index with `.explain()`.

Report findings with file, line, how to reproduce, and how serious. Do not report what you have not confirmed.
