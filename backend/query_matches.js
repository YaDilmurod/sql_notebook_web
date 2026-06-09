const { Client } = require('pg');
const client = new Client({
  connectionString: 'postgres://read_user:711v5xCMSErr!@10.7.9.41:5432/analytic_db',
  connectionTimeoutMillis: 5000
});

async function run() {
  try {
    await client.connect();
    const query = `
      WITH latest_goods AS (
          SELECT DISTINCT ON (material_id) *
          FROM akfa_medline.goods
          ORDER BY material_id, cdate DESC, rec_id DESC
      ),
      latest_cdates AS (
          SELECT req_date, MAX(cdate) as max_cdate
          FROM akfa_medline.store_items
          GROUP BY req_date
      ),
      latest_store_items AS (
          SELECT s.* 
          FROM akfa_medline.store_items s
          INNER JOIN latest_cdates lc 
              ON s.req_date = lc.req_date 
              AND s.cdate = lc.max_cdate
      )
      SELECT 
          COUNT(*) as total_inventory_rows,
          SUM(CASE WHEN s.product_name = g.name AND s.group_name = g.group_name THEN 1 ELSE 0 END) as fully_matching_rows,
          SUM(CASE WHEN s.product_name != g.name OR s.group_name != g.group_name THEN 1 ELSE 0 END) as mismatched_rows,
          COUNT(DISTINCT s.product_id) as total_distinct_products,
          COUNT(DISTINCT CASE WHEN s.product_name = g.name AND s.group_name = g.group_name THEN s.product_id END) as matching_distinct_products,
          COUNT(DISTINCT CASE WHEN s.product_name != g.name OR s.group_name != g.group_name THEN s.product_id END) as mismatched_distinct_products
      FROM latest_store_items s
      LEFT JOIN latest_goods g ON s.product_id = g.material_id
      WHERE s.qty > 0
    `;
    const res = await client.query(query);
    console.log(JSON.stringify(res.rows[0], null, 2));
  } catch(e) {
    console.error(e.message);
  } finally {
    await client.end();
  }
}
run();
