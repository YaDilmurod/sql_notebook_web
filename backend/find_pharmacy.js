const { Client } = require('pg');

// Trying the analyticuser connection string found in medline_payments
const connectionString = 'postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db';

const client = new Client({
  connectionString: connectionString,
  connectionTimeoutMillis: 10000
});

async function run() {
  try {
    await client.connect();
    console.log("SUCCESSFULLY CONNECTED WITH analyticuser!");

    console.log("=== SEARCHING DEPARTMENTS FOR PHARMACY KEYWORDS ===");
    const deptRes = await client.query(`
      SELECT department_id, department_name 
      FROM akfa_medline.departments 
      WHERE department_name ILIKE '%аптек%' 
         OR department_name ILIKE '%apte%'
         OR department_name ILIKE '%phar%'
      ORDER BY department_name;
    `);
    if (deptRes.rows.length === 0) {
      console.log("No departments found matching keywords.");
    } else {
      deptRes.rows.forEach(r => {
        console.log(`Department ID: ${r.department_id} | Name: "${r.department_name}"`);
      });
    }

    console.log("\n=== SEARCHING ROOMS FOR PHARMACY KEYWORDS ===");
    const roomRes = await client.query(`
      SELECT room_id, room_name, floor, department_id, department_name
      FROM akfa_medline.rooms 
      WHERE room_name ILIKE '%аптек%' 
         OR room_name ILIKE '%apte%'
         OR room_name ILIKE '%phar%'
         OR department_name ILIKE '%аптек%'
         OR department_name ILIKE '%apte%'
      ORDER BY room_name;
    `);
    if (roomRes.rows.length === 0) {
      console.log("No rooms found matching keywords.");
    } else {
      roomRes.rows.forEach(r => {
        console.log(`Room ID: ${r.room_id} | Name: "${r.room_name}" | Floor: ${r.floor} | Dept: "${r.department_name}" (ID: ${r.department_id})`);
      });
    }

    console.log("\n=== UNIQUE WAREHOUSE NAMES IN store_items ===");
    const whRes = await client.query(`
      SELECT DISTINCT warehouse 
      FROM akfa_medline.store_items 
      WHERE warehouse IS NOT NULL
      ORDER BY warehouse;
    `);
    whRes.rows.forEach(r => {
      console.log(`- "${r.warehouse}"`);
    });

  } catch(e) {
    console.error("Error:", e.message);
  } finally {
    await client.end();
  }
}
run();
