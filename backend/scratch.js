const fs = require('fs');
const { Client } = require('pg');
const connString = "postgres://read_user:711v5xCMSErr!@10.7.9.41:5432/analytic_db";

async function test() {
  const jsonStr = fs.readFileSync('projects/project_medline_0cd5373e-f984-4115-8d17-14d0a1f3bd6d.json', 'utf8');
  const project = JSON.parse(jsonStr);
  const cell = project.cells.find(c => c.name === 'fifo_allocation');
  
  if (!cell) throw new Error('fifo_allocation cell not found');

  const client = new Client({ connectionString: connString });
  await client.connect();

  try {
    const startTime = Date.now();
    let res = await client.query(cell.content + ' LIMIT 5');
    console.log(`Execution successful in ${Date.now() - startTime}ms`);
    console.log("Sample rows:", res.rows);
  } catch (err) {
    console.error("SQL Error:", err.message);
  } finally {
    await client.end();
  }
}
test();
