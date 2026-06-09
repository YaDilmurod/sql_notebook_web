const query = `INSTALL spatial;
LOAD spatial;
SELECT * FROM st_layers('/Users/didi/Desktop/personal/projects/sql_notebook_web/accuracy_data_reports.xlsx');`;

async function run() {
  const res = await fetch('http://localhost:3003/execute-duckdb', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({ query: query, cellId: 'test_duck' })
  });
  const data = await res.json();
  console.log(JSON.stringify(data, null, 2));
}
run();
