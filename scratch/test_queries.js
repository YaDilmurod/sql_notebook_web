const fs = require('fs');

async function testQueries() {
  const projectData = JSON.parse(fs.readFileSync('/Users/didi/Desktop/personal/projects/sql_notebook_web/backend/projects/project_medline_payments_0cd5373e-f984-4115-8d17-14d0a1f3bd6d.json', 'utf8'));
  
  let pgQuery = '';
  let duckQuery = '';
  
  for (const cell of projectData.cells) {
    if (cell.id === 'b265d1e1-0ab2-478e-99a7-d0b81ad141ae') pgQuery = cell.content;
    if (cell.id === 'c2f631f7-d2ab-4147-9bdb-cb2a7deb30c8') duckQuery = cell.content;
  }
  
  console.log("Testing PG Query...");
  try {
    const res = await fetch('http://localhost:3003/execute', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ query: pgQuery, cellId: 'test_pg', connectionId: 'postgres||2||postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db' })
    });
    const data = await res.json();
    console.log("PG Results:");
    console.log(JSON.stringify(data.rows, null, 2));
  } catch (e) {
    console.error("PG Error:", e);
  }
  
  console.log("\\nTesting DuckDB Query...");
  try {
    await fetch('http://localhost:3003/execute-duckdb', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ query: 'INSTALL spatial;', cellId: 'test_duck' })
    });
    await fetch('http://localhost:3003/execute-duckdb', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ query: 'LOAD spatial;', cellId: 'test_duck' })
    });

    const res = await fetch('http://localhost:3003/execute-duckdb', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ query: duckQuery, cellId: 'test_duck' })
    });
    const data = await res.json();
    console.log("DuckDB Results:");
    console.log(JSON.stringify(data.rows, null, 2));
  } catch (e) {
    console.error("DuckDB Error:", e);
  }
}

testQueries();
