# SQL Notebook Backend Documentation

This backend is a lightweight proxy built with **Hono** (Node.js runtime). Its sole purpose is to securely execute SQL queries against a local PostgreSQL database on behalf of the React frontend.

## Architecture

- **Stateless HTTP:** The backend communicates with the frontend via standard HTTP POST requests.
- **Stateful Connection:** It maintains a single global `PostgresDriver` instance in memory for the active user session.
- **Result Cache:** It caches query results in memory (`resultStore`) so that subsequent charting or profiling requests don't need to re-execute the original SQL or send large payloads over the network.

## API Endpoints

All endpoints accept and return JSON.

### `POST /connect`
Establishes a connection to PostgreSQL.
**Request:** `{ "connectionString": "postgresql://user:pass@localhost:5432/db" }`
**Response:** `{ "success": true, "dbName": "db", "driverType": "postgres" }`

### `POST /disconnect`
Closes the active database connection and clears the result cache.
**Request:** `{}`
**Response:** `{ "success": true }`

### `POST /execute`
Executes a SQL query. If it's a `SELECT` statement, it uses a cursor to return up to `maxRows`. Supports sorting, filtering, and data profiling by dynamically wrapping the original query.
**Request:** `{ "query": "SELECT * FROM users", "cellName": "cell_1", "maxRows": 500, "sortColumn": "name", "sortDirection": "asc", "filterExpr": "id > 10", "profile": false }`
**Response:**
```json
{
  "rows": [{ "id": 1, "name": "Alice" }],
  "fields": [{ "name": "id" }, { "name": "name" }],
  "rowCount": 1,
  "elapsedMs": 15,
  "hasMore": false,
  "totalRowCount": 1
}
```

### `POST /cancel`
Cancels the currently executing query (using `pg_cancel_backend()`).
**Request:** `{}`
**Response:** `{ "success": true }`

### `POST /schema-load`
Fetches the database schema (tables and columns) for the sidebar explorer.
**Request:** `{}`
**Response:** `{ "tables": [...], "elapsedMs": 12 }`

### `POST /chart-aggregate`
Runs a `GROUP BY` aggregation query on a previously cached result set.
**Request:** `{ "datasetKey": "cell_1", "xCol": "status", "yCol": "amount", "aggFn": "sum" }`
**Response:** `{ "rows": [...], "elapsedMs": 5 }`

## Development

Run the backend locally:
```bash
npm install
npm run dev
```
The server runs on `http://localhost:3003`.
