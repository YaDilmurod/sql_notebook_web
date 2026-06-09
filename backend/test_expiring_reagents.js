const { Client } = require('pg');
const client = new Client({
  connectionString: 'postgres://read_user:711v5xCMSErr!@10.7.9.41:5432/analytic_db',
  connectionTimeoutMillis: 5000
});

async function run() {
  try {
    await client.connect();
    
    // 1. Check date distribution
    console.log("--- Checking Expiry Date Distribution for Reagents ---");
    const distRes = await client.query(`
      SELECT 
          COUNT(*) as total_rows,
          SUM(CASE WHEN expiry_date IS NULL THEN 1 ELSE 0 END) as null_dates,
          SUM(CASE WHEN expiry_date < '1950-01-01' THEN 1 ELSE 0 END) as placeholder_dates,
          SUM(CASE WHEN expiry_date >= '1950-01-01' THEN 1 ELSE 0 END) as valid_dates
      FROM akfa_medline.store_items
      WHERE req_date = (SELECT MAX(req_date) FROM akfa_medline.store_items)
        AND group_name = 'Лаборатория'
        AND qty > 0;
    `);
    console.log(JSON.stringify(distRes.rows[0], null, 2));

    // 2. Query valid expiring items
    console.log("\n--- Querying Valid Expiring Reagents (excluding placeholder dates) ---");
    const query = `
      SELECT 
          product_id,
          product_name,
          batch,
          qty,
          unit,
          expiry_date,
          expiry_date - req_date AS days_until_expiry,
          warehouse,
          req_date
      FROM akfa_medline.store_items
      WHERE req_date = (SELECT MAX(req_date) FROM akfa_medline.store_items)
        AND group_name = 'Лаборатория'
        AND qty > 0
        AND expiry_date >= '2020-01-01' -- Ensure we get valid actual dates
      ORDER BY expiry_date ASC, product_name ASC
      LIMIT 10;
    `;
    const start = Date.now();
    const res = await client.query(query);
    console.log(`Query ran in ${Date.now() - start}ms.`);
    console.log(`Found ${res.rows.length} records:`);
    console.log(JSON.stringify(res.rows, null, 2));
    
  } catch(e) {
    console.error("Error:", e.message);
  } finally {
    await client.end();
  }
}
run();
