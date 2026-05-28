const { spawn } = require('child_process');
const path = require('path');

// ANSI color escape codes for beautiful terminal logs
const COLORS = {
  console: '\x1b[36m', // Cyan
  idp: '\x1b[33m',     // Yellow
  appa: '\x1b[35m',    // Magenta
  appb: '\x1b[95m',    // Light pink
  system: '\x1b[32m',  // Green
  reset: '\x1b[0m'
};

const processes = [];

// Helper to start a child process and format its outputs
function startServer(scriptName, name, color) {
  const scriptPath = path.join(__dirname, scriptName);
  
  console.log(`${COLORS.system}[System] Spawning ${name} (${scriptName})...${COLORS.reset}`);
  
  const child = spawn('node', [scriptPath], {
    stdio: ['ignore', 'pipe', 'pipe']
  });

  child.stdout.on('data', (data) => {
    const text = data.toString().trim();
    if (text) {
      // Split by newline to format multiple lines properly
      text.split('\n').forEach(line => {
        console.log(`${color}[${name}] ${line}${COLORS.reset}`);
      });
    }
  });

  child.stderr.on('data', (data) => {
    const text = data.toString().trim();
    if (text) {
      text.split('\n').forEach(line => {
        console.error(`${color}[${name}] [ERROR] ${line}${COLORS.reset}`);
      });
    }
  });

  child.on('close', (code) => {
    console.log(`${COLORS.system}[System] ${name} exited with code ${code}${COLORS.reset}`);
  });

  processes.push({ name, child });
  return child;
}

// 1. Start all 4 servers
const consoleServer = startServer('console-server.js', 'Developer Console', COLORS.console);
const idpServer = startServer('idp-server.js', 'Identity Provider', COLORS.idp);
const appAServer = startServer('app-a-server.js', 'Client App A', COLORS.appa);
const appBServer = startServer('app-b-server.js', 'Client App B', COLORS.appb);

// 2. Clean shutdown handler to prevent dangling processes on local ports
function cleanShutdown() {
  console.log(`\n${COLORS.system}[System] Shutting down all SSO servers...${COLORS.reset}`);
  
  processes.forEach(({ name, child }) => {
    console.log(`${COLORS.system}[System] Terminating ${name}...${COLORS.reset}`);
    child.kill('SIGINT'); // Send SIGINT to let child close cleanly
  });

  // Give processes a moment to close, then exit the launcher
  setTimeout(() => {
    console.log(`${COLORS.system}[System] All servers shut down. Goodbye!${COLORS.reset}`);
    process.exit(0);
  }, 1000);
}

// Listen for process termination events
process.on('SIGINT', cleanShutdown);
process.on('SIGTERM', cleanShutdown);

console.log(`
${COLORS.system}======================================================================
[System] Antigravity SSO Sandbox servers launched successfully!
[System] Access points:
[System]   - SSO Developer Console: http://localhost:3000  (Start Here!)
[System]   - Identity Provider:     http://localhost:4000
[System]   - Client Application A:  http://localhost:4001
[System]   - Client Application B:  http://localhost:4002
[System] Press Ctrl+C to terminate all servers.
======================================================================${COLORS.reset}
`);
