const fs = require('fs');
const file = 'backend/projects/project_medline_warehouse_e6e0e283-d94a-4e52-8522-187e6a9d08db.json';
const data = JSON.parse(fs.readFileSync(file, 'utf8'));

data.cells.forEach(cell => {
    if (cell.type === 'sql') {
        cell.content = cell.content.replace(/WITH latest_rooms AS \([\s\S]*?ORDER BY room_id, cdate DESC, rec_id DESC\n\)/, 
`WITH latest_room_cdates AS (
    SELECT room_id, MAX(cdate) as max_cdate
    FROM akfa_medline.rooms
    GROUP BY room_id
),
latest_rooms AS (
    SELECT r.* 
    FROM akfa_medline.rooms r
    INNER JOIN latest_room_cdates lrc 
        ON r.room_id = lrc.room_id 
        AND r.cdate = lrc.max_cdate
)`);

        cell.content = cell.content.replace(/latest_rooms AS \([\s\S]*?ORDER BY room_id, cdate DESC, rec_id DESC\n\)/, 
`latest_room_cdates AS (
    SELECT room_id, MAX(cdate) as max_cdate
    FROM akfa_medline.rooms
    GROUP BY room_id
),
latest_rooms AS (
    SELECT r.* 
    FROM akfa_medline.rooms r
    INNER JOIN latest_room_cdates lrc 
        ON r.room_id = lrc.room_id 
        AND r.cdate = lrc.max_cdate
)`);

        cell.content = cell.content.replace(/WITH latest_store_items AS \([\s\S]*?ORDER BY product_id, batch, date_in DESC, rec_id DESC\n\)/,
`WITH latest_store_item_dates AS (
    SELECT product_id, batch, MAX(date_in) as max_date_in
    FROM akfa_medline.store_items
    GROUP BY product_id, batch
),
latest_store_items AS (
    SELECT s.* 
    FROM akfa_medline.store_items s
    INNER JOIN latest_store_item_dates lsid 
        ON s.product_id = lsid.product_id 
        AND s.batch = lsid.batch 
        AND s.date_in = lsid.max_date_in
)`);

        cell.content = cell.content.replace(/latest_departments AS \([\s\S]*?ORDER BY department_id, cdate DESC, rec_id DESC\n\)/,
`latest_department_cdates AS (
    SELECT department_id, MAX(cdate) as max_cdate
    FROM akfa_medline.departments
    GROUP BY department_id
),
latest_departments AS (
    SELECT d.* 
    FROM akfa_medline.departments d
    INNER JOIN latest_department_cdates ldc 
        ON d.department_id = ldc.department_id 
        AND d.cdate = ldc.max_cdate
)`);
    }
});

fs.writeFileSync(file, JSON.stringify(data, null, 2));
console.log('All DISTINCT ON replaced successfully!');
