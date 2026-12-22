---
paths:
  - "src/server/**/*.ts"
  - "src/app/**/actions.ts"
  - "src/app/**/route.ts"
---

# Server code

- Start server modules with `import "server-only"`.
- Parse every argument that comes from a browser with Zod, including ids.
- Call `authorize(user, permission, scope)` before reading or writing. Hiding a button is not a permission check.
- Load scope (event and competition ids) from the database, never from the request.
- Throw `AppError` for messages people should see. Anything else becomes a generic message.
- Return plain objects from services, not Mongoose documents.
