# SQL Notebook Web

An interactive SQL Notebook web application built with a React frontend and a Hono (Node.js) backend proxy. It enables developers to query, analyze, and visualize PostgreSQL databases locally with a clean notebook-style interface.

---

## 🚀 Getting Started

You can set up and start both the frontend and backend servers directly from the root workspace using standard `npm` commands.

### 1. Installation

Install all root dependencies as well as backend/frontend sub-package dependencies automatically:

```bash
npm install
```

> [!NOTE]
> Running `npm install` at the root automatically triggers a `postinstall` script that installs the dependencies inside both `/backend` and `/frontend` directories. You don't need to manually run `npm install` in the subfolders.

### 2. Run the Servers

Launch both frontend and backend development servers concurrently with a single command:

```bash
npm start
```

* **Frontend:** Runs locally on [http://localhost:5123](http://localhost:5123)
* **Backend:** Runs locally on [http://localhost:3003](http://localhost:3003)

To stop both servers, simply press `Ctrl + C` in your terminal. All child processes will be terminated cleanly.

---

## 📁 Codebase Directory Structure

* **`/frontend`**: The React + TypeScript user interface. Renders SQL cells, charts (ECharts), schema trees, and privilege views.
* **`/backend`**: The Hono proxy server. Handles PostgreSQL connections, query execution, metadata loading, and schema parsing.
* **`/docs`**: General document reference guides.
* **`/scripts`**: Automation and validation scripts (bugs, type safety, security, performance).
* **`/reports`**: Reports compiled by static code analysis tools.
