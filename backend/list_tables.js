const { Client } = require('pg');
const client = new Client({
  connectionString: 'postgres://read_user:711v5xCMSErr!@10.7.9.41:5432/analytic_db',
  connectionTimeoutMillis: 5000
});

async function run() {
  try {
    await client.connect();
    // Get all tables in akfa_medline schema
    const tablesRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'akfa_medline' 
      ORDER BY table_name;
    `);
    
    console.log("=== TABLES IN SCHEMA akfa_medline ===");
    for (const row of tablesRes.rows) {
      console.log(`- ${row.table_name}`);
      const columnsRes = await client.query(`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_schema = 'akfa_medline' AND table_name = $1
        ORDER BY ordinal_position;
      `, [row.table_name]);
      
      for (const col of columnsRes.rows) {
        console.log(`    * ${col.column_name} (${col.data_type})`);
      }
    }
  } catch(e) {
    console.error("Error:", e.message);
  } finally {
    await client.end();
  }
}
run();
