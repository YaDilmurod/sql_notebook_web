const { Client } = require('pg');
const client = new Client({
  connectionString: 'postgres://read_user:711v5xCMSErr!@10.7.9.41:5432/analytic_db',
  connectionTimeoutMillis: 5000
});

async function run() {
  try {
    await client.connect();
    
    // 1. Check all service types in the service_types table
    console.log("--- Checking Service Types in Catalog ---");
    const typesRes = await client.query(`
      SELECT service_type_id, name FROM akfa_medline.service_types;
    `);
    typesRes.rows.forEach(r => {
      console.log(`Type ID: ${r.service_type_id} | Name: "${r.name}"`);
    });

    // 2. Search for lab-related services in services catalog
    console.log("\n--- Checking Lab-related Services in Catalog ---");
    const labServicesRes = await client.query(`
      SELECT s.service_id, s.service_code, s.service_name, st.name as type_name
      FROM akfa_medline.services s
      JOIN akfa_medline.service_types st USING (service_type_id)
      WHERE st.name ILIKE '%лаб%' OR s.service_name ILIKE '%лаб%'
      LIMIT 10;
    `);
    console.log(JSON.stringify(labServicesRes.rows, null, 2));

  } catch(e) {
    console.error("Error:", e.message);
  } finally {
    await client.end();
  }
}
run();
