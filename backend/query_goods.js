const { Client } = require('pg');
const client = new Client({
  connectionString: 'postgres://read_user:711v5xCMSErr!@10.7.9.41:5432/analytic_db',
  connectionTimeoutMillis: 5000
});
async function run() {
  try {
    await client.connect();
    const res = await client.query('SELECT * FROM akfa_medline.goods LIMIT 1;');
    console.log(JSON.stringify(res.fields.map(f => f.name), null, 2));
  } catch(e) {
    console.error(e.message);
  } finally {
    await client.end();
  }
}
run();
