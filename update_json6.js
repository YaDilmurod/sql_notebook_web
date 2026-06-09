const fs = require('fs');
const file = 'backend/projects/project_medline_warehouse_e6e0e283-d94a-4e52-8522-187e6a9d08db.json';
const data = JSON.parse(fs.readFileSync(file, 'utf8'));

data.cells.forEach(cell => {
    if (cell.type === 'sql') {
        
        // Revert rooms
        cell.content = cell.content.replace(
/WITH latest_rooms AS \(\n    SELECT \* FROM \(\n        SELECT \*, ROW_NUMBER\(\) OVER\(PARTITION BY room_id ORDER BY cdate DESC, rec_id DESC\) as rn\n        FROM akfa_medline\.rooms\n    \) sub WHERE rn = 1\n\)/g,
`WITH latest_rooms AS (
    SELECT DISTINCT ON (room_id) *
    FROM akfa_medline.rooms
    ORDER BY room_id, cdate DESC, rec_id DESC
)`
        );

        cell.content = cell.content.replace(
/latest_rooms AS \(\n    SELECT \* FROM \(\n        SELECT \*, ROW_NUMBER\(\) OVER\(PARTITION BY room_id ORDER BY cdate DESC, rec_id DESC\) as rn\n        FROM akfa_medline\.rooms\n    \) sub WHERE rn = 1\n\)/g,
`latest_rooms AS (
    SELECT DISTINCT ON (room_id) *
    FROM akfa_medline.rooms
    ORDER BY room_id, cdate DESC, rec_id DESC
)`
        );

        // Revert departments
        cell.content = cell.content.replace(
/latest_departments AS \(\n    SELECT \* FROM \(\n        SELECT \*, ROW_NUMBER\(\) OVER\(PARTITION BY department_id ORDER BY cdate DESC, rec_id DESC\) as rn\n        FROM akfa_medline\.departments\n    \) sub WHERE rn = 1\n\)/g,
`latest_departments AS (
    SELECT DISTINCT ON (department_id) *
    FROM akfa_medline.departments
    ORDER BY department_id, cdate DESC, rec_id DESC
)`
        );

        // Revert store items in expenses
        cell.content = cell.content.replace(
/WITH latest_store_items AS \(\n    SELECT \* FROM \(\n        SELECT \*, ROW_NUMBER\(\) OVER\(PARTITION BY product_id, batch ORDER BY date_in DESC, rec_id DESC\) as rn\n        FROM akfa_medline\.store_items\n    \) sub WHERE rn = 1\n\)/g,
`WITH latest_store_items AS (
    SELECT DISTINCT ON (product_id, batch) *
    FROM akfa_medline.store_items
    ORDER BY product_id, batch, date_in DESC, rec_id DESC
)`
        );

        // Modify store_items query logic
        if (cell.name === 'store_items') {
            cell.content = cell.content.replace(
/latest_store_items AS \(\n    SELECT \* FROM \(\n        SELECT \*, DENSE_RANK\(\) OVER\(PARTITION BY req_date ORDER BY cdate DESC\) as rnk\n        FROM akfa_medline\.store_items\n    \) sub WHERE rnk = 1\n\)/g,
`latest_cdates AS (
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
)`
            );
        }
    }
});

fs.writeFileSync(file, JSON.stringify(data, null, 2));
console.log('Restored DISTINCT ON and updated store_items CTE logic!');
