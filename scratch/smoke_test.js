const fs = require('fs');

async function testBackend() {
  const BACKEND_URL = 'http://localhost:3003';
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log('✅ ' + message);
      passed++;
    } else {
      console.error('❌ ' + message);
      failed++;
    }
  }

  console.log('--- Testing DuckDB Execution ---');
  
  // Test 1: Simple SELECT
  try {
    const res = await fetch(`${BACKEND_URL}/execute-duckdb`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ query: "SELECT 1 AS a, 'hello' AS b;", cellId: 'test1' })
    });
    const data = await res.json();
    assert(data.rows && data.rows[0].a === 1, 'Simple SELECT works');
  } catch (e) {
    assert(false, 'Simple SELECT failed: ' + e.message);
  }

  // Test 2: Invalid Query
  try {
    const res = await fetch(`${BACKEND_URL}/execute-duckdb`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ query: "SELECT * FROM definitely_does_not_exist;", cellId: 'test2' })
    });
    const data = await res.json();
    assert(data.error && data.error.includes('definitely_does_not_exist'), 'Invalid query returns proper error string');
  } catch (e) {
    assert(false, 'Invalid query handling failed: ' + e.message);
  }

  // Test 3: Auto-loaded spatial via st_read
  try {
    const query = `SELECT "№ счета (пациент)" FROM st_read('/Users/didi/Desktop/personal/projects/sql_notebook_web/accuracy_data_reports.xlsx', layer='услуги') LIMIT 1`;
    const res = await fetch(`${BACKEND_URL}/execute-duckdb`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ query: query, cellId: 'test3' })
    });
    const data = await res.json();
    assert(data.rows && data.rows.length === 1, 'Auto-loaded spatial st_read works without INSTALL/LOAD');
  } catch (e) {
    assert(false, 'Auto-loaded spatial st_read failed: ' + e.message);
  }

  console.log('\\n--- Testing FS Autocomplete ---');

  // Test 4: Absolute path directory reading
  try {
    const res = await fetch(`${BACKEND_URL}/api/fs/suggest?path=/Users/didi/Desktop/personal/projects/sql_notebook_web/backend/src`);
    const data = await res.json();
    assert(data.suggestions && data.suggestions.find(s => s.name === 'index.ts'), 'Absolute path suggestions working');
  } catch (e) {
    assert(false, 'Absolute path suggestions failed: ' + e.message);
  }

  // Test 5: Bare filename finding (Global Find Fallback)
  try {
    const res = await fetch(`${BACKEND_URL}/api/fs/suggest?path=accuracy_data`);
    const data = await res.json();
    const hasMatch = data.suggestions && data.suggestions.some(s => s.name.includes('accuracy_data_reports.xlsx'));
    assert(hasMatch, 'Bare filename fast local search (find fallback) works');
  } catch (e) {
    assert(false, 'Bare filename fast local search failed: ' + e.message);
  }

  // Test 6: Short bare filename (should not run find)
  try {
    const res = await fetch(`${BACKEND_URL}/api/fs/suggest?path=ab`);
    const data = await res.json();
    // It should just return whatever is in cwd matching "ab" or be empty
    assert(data.suggestions !== undefined, 'Short bare filename gracefully handles (no crash)');
  } catch (e) {
    assert(false, 'Short bare filename failed: ' + e.message);
  }

  console.log(`\\nTest Summary: ${passed} passed, ${failed} failed`);
}

testBackend();
