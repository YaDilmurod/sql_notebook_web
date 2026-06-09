const { Client } = require('pg');
const connString = "postgres://read_user:711v5xCMSErr!@10.7.9.41:5432/analytic_db";

async function test() {
  const client = new Client({ connectionString: connString });
  await client.connect();

  const query = `
    WITH active_expense_batches AS (
        SELECT DISTINCT material_id, batch 
        FROM akfa_medline.expenses_goods 
        WHERE qty_units > 0
    ),
    latest_store_items AS (
        SELECT DISTINCT ON (material_id, batch) s.*
        FROM akfa_medline.mart_store_items s
        INNER JOIN active_expense_batches a 
            ON s.material_id = a.material_id 
            AND s.batch = a.batch
        ORDER BY material_id, batch, date_in DESC
    ),
    latest_goods AS (
        SELECT DISTINCT ON (material_id) *
        FROM akfa_medline.goods
        WHERE material_id IN (SELECT DISTINCT material_id FROM active_expense_batches)
        ORDER BY material_id, cdate DESC, rec_id DESC
    ),
    latest_departments AS (
        SELECT DISTINCT ON (department_id) *
        FROM akfa_medline.departments
        ORDER BY department_id, cdate DESC, rec_id DESC
    )
    SELECT 
        e.material_id, 
        e.material_name AS expense_material_name,
        g.name AS goods_material_name,
        g.group_name AS goods_group_name,
        s.material_name AS warehouse_material_name,
        s.group_name AS warehouse_category,
        e.batch,
        e.qty_units AS expense_qty, 
        e.price,
        e.patient_id, 
        e.is_paid, 
        d1.department_name AS expense_department,
        e.exec_protocol_id,
        e.docum_date AS expense_date,
        s.date_in AS warehouse_received_date,
        s.contractor_id AS supplier_id,
        s.expiry_date,
        s.room_name AS warehouse_room,
        s.department_name AS warehouse_department
    FROM akfa_medline.expenses_goods e
    LEFT JOIN latest_store_items s 
        ON e.material_id = s.material_id 
        AND e.batch = s.batch
    LEFT JOIN latest_goods g ON e.material_id = g.material_id
    LEFT JOIN latest_departments d1 USING(department_id)
    WHERE e.qty_units > 0
    LIMIT 10;
  `;

  try {
    const startTime = Date.now();
    console.log("Executing optimized query 2 with goods join...");
    const res = await client.query(query);
    console.log(`Executed successfully in ${Date.now() - startTime}ms!`);
    console.log("Sample row:", res.rows[0]);
  } catch (err) {
    console.error("SQL Error:", err.message);
  } finally {
    await client.end();
  }
}
test();
