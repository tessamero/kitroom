# Kitroom

Kitroom is a fictional IT asset management and employee service desk application. Organisations use it to
track equipment, issue it to employees, handle internal support requests and share documents.

> **Security notice: this application is intentionally vulnerable.**
>
> Kitroom was written as a sample target for application security testing and education. It contains
> deliberate security weaknesses throughout the codebase. **Never deploy it to production, never expose it
> to the internet or a shared network, and never enter real credentials or real data into it.** All
> organisations, people, equipment and documents in the seed data are fictional.

## Using this repository

This repository is a sample target for static application security testing (SAST) and software composition
analysis (SCA) tools such as Checkmarx. Scan it, then review the source files here alongside the scan
results. You do not need to install dependencies or run the application to do this.

## What it does

- Registration, sign-in, password recovery, profiles and account settings
- Organisations and departments, with employee, service desk (manager) and administrator roles
- Equipment inventory with filtering, sorting, import, assignment, return and assignment history
- Support requests with status workflow, replies, internal notes and file attachments
- Document library with categories and sharing levels
- Search across equipment, requests, employees and documents
- Reports with grouping and filters, saved reports, print view and CSV exports
- Administration area for accounts, roles, departments and message templates
- Notification preferences, including signatures and a webhook
- Activity history
- A JSON REST API under `/api`

## Technology

| Layer    | Technology                                                         |
| -------- | ------------------------------------------------------------------ |
| Frontend | React, TypeScript, Vite, hand-written responsive CSS               |
| Backend  | Node.js, Express, TypeScript                                       |
| Database | SQLite through Node's built-in `node:sqlite` module, SQL migrations |
| Tests    | Node's built-in test runner (`node:test`) with `tsx`               |

## Repository layout

```
kitroom/
├── backend/
│   ├── migrations/        SQL schema migrations, applied in order
│   ├── seeds/             Fictional seed data (JSON)
│   ├── src/
│   │   ├── db/            Connection, migration runner, seeding, query helpers
│   │   ├── middleware/    Authentication, CORS, request logging, error handling
│   │   ├── routes/        REST API routes
│   │   ├── services/      Business logic
│   │   ├── utils/         Shared helpers
│   │   ├── app.ts         Express application
│   │   └── server.ts      Entry point
│   ├── storage/           Uploaded files (created at runtime, not committed)
│   └── tests/             Unit, API and workflow tests
├── frontend/
│   ├── src/
│   │   ├── api/           API client
│   │   ├── components/    Layout and shared UI
│   │   ├── lib/           Routing, formatting and data-loading helpers
│   │   └── pages/         Application pages
│   └── index.html
├── .env.example
├── LICENSE
├── package.json
└── README.md
```

## Running it (optional)

Running the application is not needed to review scan results. If you do want to run it, use Node.js 22.13
or newer on an isolated machine: `npm run install:all`, `npm run setup`, then `npm run dev:backend` and
`npm run dev:frontend`. Both servers bind to `127.0.0.1`. Every seeded account uses the password
`kitroom-demo`; see `backend/seeds/users.json`.

## Security testing disclaimer

Kitroom is intentionally insecure and is provided solely for authorised, local security testing and
education. Use it only on a machine and network you control. Do not deploy it, do not reuse its code in
real applications, and do not use it to test systems you are not authorised to test. The authors accept
no responsibility for misuse.

## Licence

Kitroom is released under the [MIT Licence](LICENSE). The licence covers reuse of the code for security
testing and education; it does not make the code safe to deploy. See the security testing disclaimer above.
