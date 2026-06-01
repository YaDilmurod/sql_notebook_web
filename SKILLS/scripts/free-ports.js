const { execSync } = require('child_process');

const ports = [3003, 5123];

console.log(`Checking for processes using ports: ${ports.join(', ')}`);

for (const port of ports) {
  try {
    // Find PIDs listening on the port.
    // lsof -t -i :<port> returns only the PIDs, one per line.
    const stdout = execSync(`lsof -t -i:${port}`, { encoding: 'utf8' }).trim();
    if (stdout) {
      const pids = stdout.split('\n').map(pid => pid.trim()).filter(Boolean);
      for (const pid of pids) {
        console.log(`Port ${port} is occupied by PID ${pid}. Killing process...`);
        try {
          process.kill(Number(pid), 'SIGKILL');
          console.log(`Successfully killed PID ${pid}.`);
        } catch (killErr) {
          // Fallback to shell command kill -9 if process.kill fails
          try {
            execSync(`kill -9 ${pid}`);
            console.log(`Successfully killed PID ${pid} via shell.`);
          } catch (shellKillErr) {
            console.error(`Failed to kill PID ${pid}:`, shellKillErr.message);
          }
        }
      }
    }
  } catch (err) {
    // lsof exits with 1 if no process is listening on the port, which is normal and expected.
  }
}

console.log('Ports are free and ready!');
