# Kitroom

Kitroom is a fictional IT asset management and employee service desk application. Organisations use it to
track equipment, issue it to employees, handle internal support requests and share documents.

> **Security notice: this application is intentionally vulnerable.**
>
> Kitroom was written as a sample target for application security testing and education. It contains
> deliberate security weaknesses throughout the codebase. It must only be run locally, in an isolated
> environment you control. **Never deploy it to production, never expose it to the internet or a shared
> network, and never enter real credentials or real data into it.** All organisations, people, equipment
> and documents in the seed data are fictional.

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

Kitroom needs **Node.js 22.13 or newer**. There are no native modules to compile.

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
└── README.md
```

## Running it locally

```bash
# 1. Install dependencies
npm run install:all

# 2. Create the database and load the fictional seed data
npm run setup

# 3. Start the API (http://127.0.0.1:4000)
npm run dev:backend

# 4. In a second terminal, start the web interface (http://127.0.0.1:5173)
npm run dev:frontend
```

Both servers bind to `127.0.0.1` by default. The API prints a warning banner on start-up and creates the
database automatically if it does not exist. Run `npm run setup` again at any time to reset everything to
the original seed data.

### Demo accounts

Every seeded account uses the password `kitroom-demo`.

| Organisation            | Role          | Email                                 |
| ----------------------- | ------------- | ------------------------------------- |
| Harbourline Freight     | Administrator | `priya.raman@harbourline.example`     |
| Harbourline Freight     | Service desk  | `tomas.keller@harbourline.example`    |
| Harbourline Freight     | Employee      | `dana.whitlock@harbourline.example`   |
| Pinecrest Dental Group  | Administrator | `sam.okafor@pinecrestdental.example`  |
| Pinecrest Dental Group  | Employee      | `ben.castillo@pinecrestdental.example` |
| Lumen & Oak Architects  | Administrator | `hugo.lindqvist@lumenoak.example`     |

To register a new account, use an organisation name and join code from `backend/seeds/organizations.json`.

### Configuration

Defaults work without any configuration. To override them, set the environment variables listed in
`.env.example` before starting the API. Values in that file are placeholders.

## Tests

```bash
npm test                              # backend and frontend tests
npm --prefix backend run test:unit       # unit tests
npm --prefix backend run test:api        # API integration tests
npm --prefix backend run test:workflows  # end-to-end business workflows
npm --prefix backend run typecheck
```

Tests run against an in-memory database and a temporary storage directory. They do not touch your local
data and make no external network requests.

## Building

```bash
npm run build
```

This compiles the API to `backend/dist` and the web interface to `frontend/dist`. The build output is for
local inspection only.

## Downloading the source

A versioned source archive, `kitroom-v1.0.0-source.zip`, is published alongside this repository together
with a `kitroom-v1.0.0-source.zip.sha256` checksum file. After downloading both files into the same
directory, verify the archive before extracting it:

```bash
sha256sum -c kitroom-v1.0.0-source.zip.sha256
unzip kitroom-v1.0.0-source.zip
```

The archive contains source code, configuration, migrations and seed data only. It does not contain
dependencies, build output or database files.

## Security testing disclaimer

Kitroom is intentionally insecure and is provided solely for authorised, local security testing and
education. Use it only on a machine and network you control. Do not deploy it, do not reuse its code in
real applications, and do not use it to test systems you are not authorised to test. The authors accept
no responsibility for misuse.

## Licence

Kitroom is released under the [MIT Licence](LICENSE). The licence covers reuse of the code for security
testing and education; it does not make the code safe to deploy. See the security testing disclaimer above.
