---
name: sql-notebook-web-skill
description: Understand the directory layouts, saved project configurations, and database connections in the SQL Notebook Web codebase.
---

# SQL Notebook Web Skill Guide

This skill guide provides the essential architectural knowledge of the SQL Notebook Web codebase. It explains the project layout, user workspace directories, connection management, and execution lifecycles.

---

## 1. Directory Structure & Architecture

The codebase is split into three main parts:

```
sql_notebook_web/
├── frontend/             # React application (Vite, TypeScript, Tailwind)
│   ├── src/
│   │   ├── components/   # UI components (Notebook, Cells, Outputs, Table grid)
│   │   ├── hooks/        # State managers (useSchemaManager, useProjectManager)
│   │   └── api/          # Hono backend API client wrapper
│   └── package.json
├── backend/              # Node.js backend proxy built with Hono
│   ├── src/
│   │   ├── drivers/      # Postgres drivers and execution engines
│   │   ├── engines/      # Schema/Constraint parser & Chart aggregators
│   │   ├── services/     # Project metadata and connection storage services
│   │   └── index.ts      # Hono HTTP API routes & entrypoint
│   ├── projects/         # UUID-named JSON files storing user projects
│   ├── connections.db    # SQLite database storing saved database connections
│   └── package.json
└── SKILLS/               # Reusable agent skills & documentation (this folder)
    ├── scripts/          # Code quality, benchmarking, and helper scripts
    └── references/       # Developer reference guides and wikis
```

---

## 2. Project Directory & Workspace Storage

### User Projects
User projects (containing cell contents, names, configurations, and outputs) are stored in the backend under:
`backend/projects/<project-uuid>.json`

- Files are standard JSON objects mapping to the `Project` interface.
- Modified files are updated via the Hono POST `/projects/:id` endpoint.
- Inside the workspace root, `.sqlnb` files (such as `debts_trans.sqlnb`) represent notebook files that use this exact same structure.

### Saved Connections
Database connection definitions (name, driver type, connection strings) are stored locally in a SQLite database:
`backend/connections.db`

- This database is accessed by `backend/src/services/connection-store.ts`.
- Connections are retrieved, updated, and deleted using standard CRUD endpoints under `/saved-connections`.

---

## 3. Database Connection & Lifecycle

### Connection Lifecycle
1. **Connection Block**: The frontend establishes connections by making a POST request to `/connect` with the target `connectionString`.
2. **Global Driver State**: The backend initializes a singleton instance of `PostgresDriver` (`globalDriver`) in `backend/src/index.ts`.
3. **Execution Routing**: When queries are sent to `/execute`, the backend executes them via the `globalDriver`.
4. **Schema Cache Loading**: Upon connecting, the frontend calls POST `/schema-load`, which fetches schema tables, columns, PK OIDs, and FK constraints, caching them in the frontend `apiClient` to drive the sidebar schema explorer and table rendering.

---

## 4. Query Execution & Metadata Mapping

### Select vs Statement Execution
Queries submitted to `/execute` are split by the Hono router:
- **SELECT queries**: Executed using cursors via `globalDriver.executeSelect(query, maxRows)`. Cursors are fetched up to `maxRows + 1` to detect if more records exist without overloading memory.
- **Statements (INSERT/UPDATE/DELETE/DDL)**: Executed directly via `globalDriver.executeStatement(query)` to return row counts or execution commands.

### PK and FK Icons Rendering
- PostgreSQL returns OIDs (`tableID`) and attribute numbers (`columnID`) for query result fields.
- The `<TableContainer>` component matches these OIDs againstcached primary keys and foreign keys fetched via `/schema-load` to render Key and FK link icons in the grid.
- **Fallback**: If OIDs are missing or 0 (such as for view previews or wrapped query executions), the grid uses name-based fallback matching, comparing column names directly against the schema cache.
