const express = require('express');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// Serve static assets for the console dashboard
app.use(express.static(path.join(__dirname, 'public')));

// In-memory array to store aggregated logs from IdP, App A, and App B
let logs = [];
const MAX_LOGS = 100;

// Log ingestion endpoint called by the other servers
app.post('/api/logs', (req, res) => {
  const logEntry = req.body;
  
  if (logEntry && logEntry.server && logEntry.type && logEntry.message) {
    logs.push({
      id: Date.now() + Math.random().toString(36).substring(2, 7),
      ...logEntry
    });
    
    // Cap log buffer size
    if (logs.length > MAX_LOGS) {
      logs.shift();
    }
    
    res.status(201).json({ status: 'ok' });
  } else {
    res.status(400).json({ error: 'Invalid log format' });
  }
});

// Fetch log stream
app.get('/api/logs', (req, res) => {
  res.json(logs);
});

// Clear log stream
app.post('/api/logs/clear', (req, res) => {
  logs = [];
  res.json({ status: 'ok', message: 'Logs cleared' });
});

app.listen(PORT, () => {
  console.log(`[Developer Console] Interactive SSO Playground running at http://localhost:${PORT}`);
});
