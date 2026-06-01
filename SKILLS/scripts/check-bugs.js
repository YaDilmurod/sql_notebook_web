const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '../..');
const frontendDir = path.join(projectRoot, 'frontend');
const reportsDir = path.join(projectRoot, 'reports');

if (!fs.existsSync(reportsDir)) {
  fs.mkdirSync(reportsDir, { recursive: true });
}

console.log('Running ESLint on frontend...');

// Run ESLint with JSON formatting in frontend/
exec('npx eslint --format json .', { cwd: frontendDir, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
  let results = [];
  try {
    // ESLint exits with code 1 when there are lint errors, which triggers err
    // but stdout still contains the valid JSON results.
    results = JSON.parse(stdout);
  } catch (parseErr) {
    console.error('Failed to parse ESLint JSON output:', parseErr);
    if (stdout) console.error('Raw stdout:', stdout.slice(0, 1000));
    if (stderr) console.error('Raw stderr:', stderr);
    process.exit(1);
  }

  const issues = [];
  let errorCount = 0;
  let warningCount = 0;

  results.forEach(file => {
    if (file.messages && file.messages.length > 0) {
      const relPath = path.relative(projectRoot, file.filePath);
      file.messages.forEach(msg => {
        if (msg.severity === 2) errorCount++;
        else if (msg.severity === 1) warningCount++;

        issues.push({
          file: relPath,
          line: msg.line,
          column: msg.column,
          severity: msg.severity === 2 ? 'ERROR' : 'WARNING',
          message: msg.message,
          ruleId: msg.ruleId
        });
      });
    }
  });

  const reportData = {
    summary: {
      totalFilesWithIssues: results.filter(f => f.messages.length > 0).length,
      totalErrors: errorCount,
      totalWarnings: warningCount,
    },
    issues: issues
  };

  fs.writeFileSync(
    path.join(reportsDir, 'bugs.json'),
    JSON.stringify(reportData, null, 2),
    'utf-8'
  );

  console.log(`Linter bug check completed. Found ${errorCount} errors, ${warningCount} warnings.`);
});
