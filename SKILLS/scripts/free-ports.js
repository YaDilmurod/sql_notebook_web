const { execSync } = require('child_process');

const ports = [3003, 5123];

console.log(`Checking for processes using ports: ${ports.join(', ')}`);

const isWin = process.platform === 'win32';

for (const port of ports) {
  try {
    let pids = [];
    if (isWin) {
      // Windows implementation using netstat
      const stdout = execSync(`netstat -ano`, { encoding: 'utf8' });
      const lines = stdout.split('\n');
      for (const line of lines) {
        // Look for lines that have the port and are in LISTENING state
        if (line.includes(`:${port}`) && line.includes('LISTENING')) {
          const parts = line.trim().split(/\s+/);
          const pid = parts[parts.length - 1];
          if (pid && !isNaN(pid) && !pids.includes(pid)) {
            pids.push(pid);
          }
        }
      }
    } else {
      // Unix implementation using lsof
      const stdout = execSync(`lsof -t -i:${port}`, { encoding: 'utf8' }).trim();
      if (stdout) {
        pids = stdout.split('\n').map(pid => pid.trim()).filter(Boolean);
      }
    }

    for (const pid of pids) {
      console.log(`Port ${port} is occupied by PID ${pid}. Killing process...`);
      try {
        process.kill(Number(pid), 'SIGKILL');
        console.log(`Successfully killed PID ${pid}.`);
      } catch (killErr) {
        // Fallback to shell command kill/taskkill if process.kill fails
        try {
          if (isWin) {
            execSync(`taskkill /F /PID ${pid}`);
          } else {
            execSync(`kill -9 ${pid}`);
          }
          console.log(`Successfully killed PID ${pid} via shell.`);
        } catch (shellKillErr) {
          console.error(`Failed to kill PID ${pid}:`, shellKillErr.message);
        }
      }
    }
  } catch (err) {
    // lsof and netstat exit codes can be non-zero when no processes are found, which is normal.
  }
}

console.log('Ports are free and ready!');
