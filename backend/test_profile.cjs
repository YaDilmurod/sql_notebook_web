const http = require('http');

const data = JSON.stringify({
  query: 'SELECT 1 AS a, \'hello\' AS b UNION ALL SELECT 2, \'world\'',
  cellName: 'test_cell',
  profile: true
});

const req = http.request({
  hostname: 'localhost',
  port: 3000,
  path: '/execute',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
}, res => {
  let body = '';
  res.on('data', chunk => body += chunk);
  res.on('end', () => console.log(body));
});

req.on('error', e => console.error(e));
req.write(data);
req.end();
