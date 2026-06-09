const fs = require('fs');
const file = 'backend/projects/project_medline_warehouse_e6e0e283-d94a-4e52-8522-187e6a9d08db.json';
const data = JSON.parse(fs.readFileSync(file, 'utf8'));

data.cells.forEach(cell => {
    if (cell.type === 'sql') {
        
        // Replace rooms
        cell.content = cell.content.replace(
            /WITH latest_room_cdates AS \([\s\S]*?latest_rooms AS \([\s\S]*?AND r\.cdate = lrc\.max_cdate\n\)/g,
`WITH latest_rooms AS (
    SELECT * FROM (
        SELECT *, ROW_NUMBER() OVER(PARTITION BY room_id ORDER BY cdate DESC, rec_id DESC) as rn
        FROM akfa_medline.rooms
    ) sub WHERE rn = 1
)`
        );

        cell.content = cell.content.replace(
            /latest_room_cdates AS \([\s\S]*?latest_rooms AS \([\s\S]*?AND r\.cdate = lrc\.max_cdate\n\)/g,
`latest_rooms AS (
    SELECT * FROM (
        SELECT *, ROW_NUMBER() OVER(PARTITION BY room_id ORDER BY cdate DESC, rec_id DESC) as rn
        FROM akfa_medline.rooms
    ) sub WHERE rn = 1
)`
        );

        // Replace departments
        cell.content = cell.content.replace(
            /latest_department_cdates AS \([\s\S]*?latest_departments AS \([\s\S]*?AND d\.cdate = ldc\.max_cdate\n\)/g,
`latest_departments AS (
    SELECT * FROM (
        SELECT *, ROW_NUMBER() OVER(PARTITION BY department_id ORDER BY cdate DESC, rec_id DESC) as rn
        FROM akfa_medline.departments
    ) sub WHERE rn = 1
)`
        );

        // Replace store items in expenses (WITH at start)
        cell.content = cell.content.replace(
            /WITH latest_store_item_dates AS \([\s\S]*?latest_store_items AS \([\s\S]*?AND s\.date_in = lsid\.max_date_in\n\)/g,
`WITH latest_store_items AS (
    SELECT * FROM (
        SELECT *, ROW_NUMBER() OVER(PARTITION BY product_id, batch ORDER BY date_in DESC, rec_id DESC) as rn
        FROM akfa_medline.store_items
    ) sub WHERE rn = 1
)`
        );

        // Replace store_items query logic (the max cdate per req_date)
        if (cell.name === 'store_items') {
            cell.content = cell.content.replace(
                /latest_cdates AS \([\s\S]*?GROUP BY req_date\n\)\nSELECT([\s\S]*?)FROM akfa_medline\.store_items s\nINNER JOIN latest_cdates lc \n    ON s\.req_date = lc\.req_date \n    AND s\.cdate = lc\.max_cdate/g,
`latest_store_items AS (
    SELECT * FROM (
        SELECT *, DENSE_RANK() OVER(PARTITION BY req_date ORDER BY cdate DESC) as rnk
        FROM akfa_medline.store_items
    ) sub WHERE rnk = 1
)
SELECT$1FROM latest_store_items s`
            );
        }
    }
});

fs.writeFileSync(file, JSON.stringify(data, null, 2));
console.log('All CTEs refactored to use window functions!');
