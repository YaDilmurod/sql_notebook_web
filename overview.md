# Codebase Overview

Here is a quick overview of the components in the codebase and the purpose of the startup script:

## 🖥️ Frontend (`/frontend`)
- **What it is:** The user-facing web application built with React, TypeScript, and Vite.
- **Role:** It renders the interactive SQL Notebook interface, handles your SQL editor cells (and auto-suggestions), displays visual database tables, and renders dynamic charts using Apache ECharts.
- **Port:** Runs locally on http://localhost:5123.

## ⚙️ Backend (`/backend`)
- **What it is:** The server-side application built with Hono (Node.js) and TypeScript.
- **Role:** It manages the connections to your PostgreSQL databases, executes SQL statements safely (including wrapping queries for sorting, filtering, and page limit operations), performs metadata analysis for schema navigation, and executes server-side aggregations for charts.
- **Port:** Runs locally on http://localhost:3003.

## 🚀 Start Script (`npm start`)
- **What it is:** The root-level execution command defined in the project's root `package.json`.
- **Role:** It launches both the frontend and backend development servers concurrently in a single terminal. It handles console outputs side-by-side with color-coded prefixes and ensures clean termination of all child processes when stopping the server (e.g., using Ctrl + C).

## ℹ️ Information Cell Formatting
The Information Cell is used for rich text descriptions, documentation, and metadata in your notebook. It supports basic Markdown styling which is converted to live HTML inside the editor and preview:

* **Headings**:
  * `# Title` (rendered as `<h1>`)
  * `## Subtitle` (rendered as `<h2>`)
  * `### Section` (rendered as `<h3>`)
* **List formatting**:
  * `- item`, `* item`, or `+ item` (rendered as list items `<li>` inside `<ul>`)
* **Bold text**:
  * `**text**` (rendered as `<strong>`)
* **Paragraphs and breaks**:
  * Multi-line text block separation and single line spacing (rendered as `<p>` and `<br>`).

### Editor Commands & Shortcuts
While editing an Information Cell, you can use the **Slash Commands menu** by typing `/` to insert formatting blocks quickly:
* `/h1` - Heading 1
* `/h2` - Heading 2
* `/h3` - Heading 3
* `/list` - Bulleted list
* `/bold` - Bold text

Alternatively, you can use the built-in rich-text toolbar at the top of the active cell or standard keyboard shortcuts (e.g., `Ctrl+B` or `Cmd+B` to make selected text bold).
