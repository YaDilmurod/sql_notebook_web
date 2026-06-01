const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '../..');
const frontendDir = path.join(projectRoot, 'frontend');
const backendDir = path.join(projectRoot, 'backend');
const reportsDir = path.join(projectRoot, 'reports');

if (!fs.existsSync(reportsDir)) {
  fs.mkdirSync(reportsDir, { recursive: true });
}

console.log('Running TypeScript type safety checks...');

function runTypeCheck(dir, name) {
  return new Promise((resolve) => {
    const cmd = name === 'frontend' ? 'npx tsc -b' : 'npx tsc --noEmit';
    exec(cmd, { cwd: dir, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      const output = (stdout + '\n' + stderr).trim();
      const errors = [];
      
      if (err) {
        // Parse tsc error output lines
        const lines = output.split('\n');
        lines.forEach(line => {
          if (line.trim() && !line.includes('error TS')) {
            // General message or header
          } else if (line.trim()) {
            errors.push({
              raw: line,
              // Try to parse standard format: filepath(line,col): error TSXXXX: Message
              parsed: parseTscLine(line)
            });
          }
        });
      }

      resolve({
        name,
        success: !err,
        errorCount: errors.length,
        errors
      });
    });
  });
}

function parseTscLine(line) {
  const match = line.match(/^([^(]+)\((\d+),(\d+)\):\s+error\s+(TS\d+):\s+(.*)$/);
  if (match) {
    return {
      file: match[1],
      line: parseInt(match[2], 10),
      column: parseInt(match[3], 10),
      code: match[4],
      message: match[5]
    };
  }
  return { message: line };
}

Promise.all([
  runTypeCheck(frontendDir, 'frontend'),
  runTypeCheck(backendDir, 'backend')
]).then(results => {
  const reportData = {
    summary: {
      frontendSuccess: results[0].success,
      frontendErrors: results[0].errorCount,
      backendSuccess: results[1].success,
      backendErrors: results[1].errorCount,
      totalErrors: results[0].errorCount + results[1].errorCount
    },
    details: results
  };

  fs.writeFileSync(
    path.join(reportsDir, 'types.json'),
    JSON.stringify(reportData, null, 2),
    'utf-8'
  );

  console.log(`Typecheck completed. Frontend errors: ${results[0].errorCount}, Backend errors: ${results[1].errorCount}.`);
});
