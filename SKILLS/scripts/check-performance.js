const fs = require('fs');
const path = require('path');
const http = require('http');

const projectRoot = path.resolve(__dirname, '../..');
const frontendDistDir = path.join(projectRoot, 'frontend', 'dist', 'assets');
const reportsDir = path.join(projectRoot, 'reports');

if (!fs.existsSync(reportsDir)) {
  fs.mkdirSync(reportsDir, { recursive: true });
}

console.log('Running performance benchmarks and asset size checks...');

const perfReport = {
  frontendAssets: [],
  backendLatency: []
};

// 1. Measure Frontend Bundle Sizes
if (fs.existsSync(frontendDistDir)) {
  const files = fs.readdirSync(frontendDistDir);
  files.forEach(file => {
    const filePath = path.join(frontendDistDir, file);
    const stat = fs.statSync(filePath);
    const sizeKb = (stat.size / 1024).toFixed(2);
    
    let type = 'other';
    if (file.endsWith('.js')) type = 'JavaScript';
    else if (file.endsWith('.css')) type = 'CSS';
    
    perfReport.frontendAssets.push({
      file,
      type,
      sizeKb: parseFloat(sizeKb)
    });
  });
} else {
  console.warn('Frontend build assets not found. Run "npm run build" in frontend first.');
}

// 2. Measure Backend Latencies
function measureEndpoint(url, pathName) {
  return new Promise((resolve) => {
    const start = process.hrtime();
    const req = http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        const diff = process.hrtime(start);
        const ms = (diff[0] * 1000 + diff[1] / 1000000).toFixed(2);
        resolve({
          endpoint: pathName,
          status: res.statusCode,
          latencyMs: parseFloat(ms),
          success: res.statusCode === 200
        });
      });
    });
    
    req.on('error', (err) => {
      resolve({
        endpoint: pathName,
        success: false,
        error: err.message
      });
    });
  });
}

async function runLatencyBenchmarks() {
  const endpoints = [
    { url: 'http://localhost:3003/', path: '/' },
    { url: 'http://localhost:3003/projects', path: '/projects' },
    { url: 'http://localhost:3003/saved-connections', path: '/saved-connections' }
  ];

  for (const ep of endpoints) {
    const result = await measureEndpoint(ep.url, ep.path);
    perfReport.backendLatency.push(result);
  }

  fs.writeFileSync(
    path.join(reportsDir, 'performance.json'),
    JSON.stringify(perfReport, null, 2),
    'utf-8'
  );

  console.log('Performance benchmarks completed.');
}

runLatencyBenchmarks();
