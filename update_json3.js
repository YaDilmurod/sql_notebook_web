const fs = require('fs');
const file = 'backend/projects/project_medline_warehouse_e6e0e283-d94a-4e52-8522-187e6a9d08db.json';
const data = JSON.parse(fs.readFileSync(file, 'utf8'));

const oldLogic = `latest_rooms AS (
    SELECT DISTINCT ON (room_id) *
    FROM akfa_medline.rooms
    ORDER BY room_id, cdate DESC, rec_id DESC
)`;

const replacement = `latest_room_cdates AS (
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
)`;

data.cells.forEach(cell => {
    if (cell.type === 'sql' && cell.content.includes(oldLogic)) {
        cell.content = cell.content.replace(oldLogic, replacement);
    }
});

fs.writeFileSync(file, JSON.stringify(data, null, 2));
console.log('Updated latest_rooms in JSON');
