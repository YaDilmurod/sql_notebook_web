const fs = require('fs');
const file = 'backend/projects/project_medline_warehouse_e6e0e283-d94a-4e52-8522-187e6a9d08db.json';
const data = JSON.parse(fs.readFileSync(file, 'utf8'));

const cell = data.cells.find(c => c.name === 'store_items');

cell.content = `WITH latest_rooms AS (
    SELECT DISTINCT ON (room_id) *
    FROM akfa_medline.rooms
    ORDER BY room_id, cdate DESC, rec_id DESC
),
latest_store_items AS (
    SELECT DISTINCT ON (product_id, batch, room_id, req_date) *
    FROM akfa_medline.store_items
    ORDER BY product_id, batch, room_id, req_date, cdate DESC, rec_id DESC
)
SELECT 
    s.product_id AS material_id, 
    s.product_name AS material_name,
    s.group_name,
    s.qty, 
    s.unit,  
    s.amount, 
    s.room_id,  
    r.room_name,
    r.department_name,
    s.date_in, 
    s.expiry_date, 
    s.contractor_id, 
    s.req_date
FROM latest_store_items s
LEFT JOIN latest_rooms r ON s.room_id = r.room_id
WHERE s.qty > 0`;

fs.writeFileSync(file, JSON.stringify(data, null, 2));
console.log('Updated store_items in JSON');
