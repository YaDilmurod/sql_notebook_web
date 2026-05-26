# SQL Notebook Web Testing & Verification Guide

This guide details the testing infrastructure, analysis scripts, and E2E browser verification methods established for the codebase.

---

## 🧪 Static Analysis & Code Quality Checks

We have a set of automated analysis tools located in the `scripts/` folder. These can be run individually or orchestrated together.

### Orchestrated Run
To run all code quality scanners and generate a unified report:
```bash
bash scripts/run-all-analyzers.sh
```
This runs all checkers sequentially and compiles a detailed markdown report at `reports/code_quality_report.md` capturing type checking, linting, security, and performance.

### Individual Checkers
| Checker | Command | Purpose |
| :--- | :--- | :--- |
| **Lint & Bug Scanner** | `node scripts/check-bugs.js` | Runs ESLint and aggregates warnings/errors into an overview table. |
| **Type Safety Checker** | `node scripts/check-types.js` | Runs TypeScript compilation (`tsc`) on frontend and backend. |
| **Security Auditor** | `node scripts/check-security.js` | Checks dependencies (`npm audit`) and performs static regex scan for flaws (SQL injections, shell execution, hardcoded credentials). |
| **Performance Profiler** | `node scripts/check-performance.js` | Benchmarks API latency and measures frontend asset bundle sizes. |

---

## 🌐 E2E Browser Testing & DevTools Connection Hook

For end-to-end user interface testing and verification via browser subagents or MCP clients, use the remote-debugging protocol.

### Step 1: Start Chrome with Remote Debugging
Start a Chrome instance with remote debugging enabled on port `9222`:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --remote-debugging-port=9222 \
  --user-data-dir="/Users/didi/Library/Application Support/Google/ChromeDevTools"
```

### Step 2: Establish the DevTools Connection Hook
> [!IMPORTANT]
> The browser MCP / DevTools client connects to Chrome by reading the active websocket endpoint from the default Chrome profile path. When starting Chrome with a custom directory, this file must be linked or manually written to the default directory so the client can hook into it.

Write the `DevToolsActivePort` file at:
`/Users/didi/Library/Application Support/Google/Chrome/DevToolsActivePort`

It must contain the debugging port and the active `/devtools/browser/` WebSocket UUID path:
```text
9222
/devtools/browser/<websocket-uuid-retrieved-from-chrome-startup-logs>
```

### Step 3: Run Browser Verification
Invoke the browser subagent (`/browser`) with the following validation prompt:
> Please visit http://localhost:5123 in the browser to verify the application is running correctly. Verify that the homepage loads, check the browser console logs for any errors, and perform a basic sanity test of the UI.

This validates:
1. **Initial Page Load:** Dismissal of workspace onboarding modals.
2. **Database Setup:** Wizard initialization (`Quick Setup Local DB` connecting to `sql_notebook_test`).
3. **Data Retrieval:** Row rendering and column profiles on SQL queries.
4. **Interactive Filters:** Column filtering state and UI badges.
5. **Rich Text Preview:** Information cell edits and live HTML preview.
