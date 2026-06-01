const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '../..');
const frontendDir = path.join(projectRoot, 'frontend');
const backendDir = path.join(projectRoot, 'backend');
const reportsDir = path.join(projectRoot, 'reports');

if (!fs.existsSync(reportsDir)) {
  fs.mkdirSync(reportsDir, { recursive: true });
}

console.log('Running security scanners and vulnerability audits...');

const securityReport = {
  summary: {
    frontendVulnerabilities: 0,
    backendVulnerabilities: 0,
    staticCodeFindings: 0
  },
  dependencies: {
    frontend: {},
    backend: {}
  },
  staticCodeFindings: []
};

// 1. Dependency Audits
function runAudit(dir, name) {
  try {
    const raw = execSync('npm audit --json', { cwd: dir, stdio: ['pipe', 'pipe', 'ignore'] }).toString();
    const parsed = JSON.parse(raw);
    securityReport.dependencies[name] = parsed.metadata || {};
    const total = (parsed.metadata && parsed.metadata.vulnerabilities && parsed.metadata.vulnerabilities.total) || 0;
    securityReport.summary[`${name}Vulnerabilities`] = total;
  } catch (err) {
    // npm audit exits with non-zero if vulnerabilities are found
    try {
      if (err.stdout) {
        const parsed = JSON.parse(err.stdout.toString());
        securityReport.dependencies[name] = parsed.metadata || {};
        const total = (parsed.metadata && parsed.metadata.vulnerabilities && parsed.metadata.vulnerabilities.total) || 0;
        securityReport.summary[`${name}Vulnerabilities`] = total;
      } else {
        securityReport.dependencies[name] = { error: err.message };
      }
    } catch (parseErr) {
      securityReport.dependencies[name] = { error: 'Failed to parse audit output: ' + err.message };
    }
  }
}

runAudit(frontendDir, 'frontend');
runAudit(backendDir, 'backend');

// 2. Static Code Analysis (Regex Scanning)
const rules = [
  {
    id: 'SEC-SQL-INJECTION',
    name: 'Potential SQL Injection / Dynamic SQL Concatenation',
    description: 'Avoid interpolating variables or concatenating string inputs directly inside SQL statements. Use parameterized queries instead.',
    regex: /(?:\.prepare|\.query|\.exec)\s*\(\s*(?:`[^`]*\$\{[^}]+\}[^`]*`|"[^"]*"\s*\+\s*\w+|'[^']*'\s*\+\s*\w+|\w+\s*\+\s*["'`])/g
  },
  {
    id: 'SEC-SHELL-EXECUTION',
    name: 'Command Injection / System Process Spawning',
    description: 'Spawning child processes or executing system shell commands with dynamic parameters can lead to command injection.',
    regex: /(?<!\.)\b(?:exec|execSync|spawn|spawnSync|fork)\s*\(/g
  },
  {
    id: 'SEC-HARDCODED-SECRET',
    name: 'Potential Hardcoded Secret / Credential',
    description: 'Found variables that look like API keys, secrets, or passwords assigned to string literals.',
    regex: /\b(?:password|passwd|secret|api_key|token|private_key)\s*[:=]\s*['"`][a-zA-Z0-9_\-\.\+=]{8,}['"`]/gi
  },
  {
    id: 'SEC-WILDCARD-CORS',
    name: 'Loose CORS Wildcard Configuration',
    description: 'Wildcard CORS headers (* or unrestricted regex) allow any domain to access API routes.',
    regex: /cors\s*\(\s*\{\s*origin\s*:\s*['"']\*['"']/g
  }
];

function scanDirectory(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      // Exclude node_modules, .git, build, dist, reports, scripts, and chrome profile directories
      if (!['node_modules', '.git', 'dist', 'build', 'reports', 'scripts', '.system_generated', '.chrome_profile'].includes(file)) {
        scanDirectory(fullPath);
      }
    } else if (stat.isFile() && /\.(js|ts|tsx|jsx)$/.test(file)) {
      const content = fs.readFileSync(fullPath, 'utf-8');
      const lines = content.split('\n');

      rules.forEach(rule => {
        // Reset lastIndex for safety
        rule.regex.lastIndex = 0;
        let match;
        
        // Scan line by line for precise line numbers
        lines.forEach((lineText, lineIdx) => {
          rule.regex.lastIndex = 0;
          if (rule.regex.test(lineText)) {
            // Ignore some false positives
            if (lineText.includes('// eslint-disable-next-line') || lineText.includes('// ignore-security')) {
              return;
            }

            const relPath = path.relative(projectRoot, fullPath);
            securityReport.staticCodeFindings.push({
              ruleId: rule.id,
              ruleName: rule.name,
              description: rule.description,
              file: relPath,
              line: lineIdx + 1,
              codeSnippet: lineText.trim()
            });
          }
        });
      });
    }
  }
}

scanDirectory(projectRoot);
securityReport.summary.staticCodeFindings = securityReport.staticCodeFindings.length;

fs.writeFileSync(
  path.join(reportsDir, 'security.json'),
  JSON.stringify(securityReport, null, 2),
  'utf-8'
);

console.log(`Security scan completed. Found ${securityReport.summary.frontendVulnerabilities} frontend vulnerabilities, ${securityReport.summary.backendVulnerabilities} backend vulnerabilities, and ${securityReport.summary.staticCodeFindings} static analysis warnings.`);
