const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = 4000;

// Enable CORS so client applications can query endpoints if needed
app.use(cors({
  origin: ['http://localhost:4001', 'http://localhost:4002'],
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve static login assets
app.use(express.static(path.join(__dirname, 'public-idp')));

// Generate in-memory RSA keypair for JWT signing/verification
console.log('[IdP] Generating RSA 2048-bit keypair for secure token signing...');
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs1', format: 'pem' }
});
console.log('[IdP] RSA Keypair generated successfully.');

// In-memory databases
const sessions = new Map();   // sessionId -> userProfile
const authCodes = new Map();  // code -> { clientId, userId, redirectUri, expiresAt }

// Allowed Clients and their secrets
const CLIENTS = {
  'app_a': { secret: 'secret_app_a', name: 'App A (Client Portal)' },
  'app_b': { secret: 'secret_app_b', name: 'App B (HR Analytics)' }
};

// Hardcoded Demo User
const DEMO_USER = {
  id: 'usr_1001',
  username: 'admin',
  password: 'password123',
  profile: {
    sub: 'usr_1001',
    name: 'Alex Admin',
    email: 'alex.admin@sso-demo.local',
    role: 'SuperAdministrator',
    department: 'Engineering',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&h=150&q=80'
  }
};

// Helper: Log SSO event to a centralized stream for the Developer Console (Port 3000)
function logEvent(type, message, details = {}) {
  const logMsg = {
    timestamp: new Date().toISOString(),
    server: 'Identity Provider',
    type,
    message,
    details
  };
  console.log(`[IdP] [${type}] ${message}`, JSON.stringify(details));
  
  // Forward log to Developer Console if running
  // We'll post it to the console's log ingestion endpoint
  fetch('http://localhost:3000/api/logs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(logMsg)
  }).catch(() => {
    // Console server might not be running yet, ignore silently
  });
}

// 1. Expose public cert endpoint so SPs can fetch the public key to verify JWT signature
app.get('/certs', (req, res) => {
  logEvent('INFO', 'Public keys (certs) requested');
  res.json({
    keys: [
      {
        kid: 'sso-key-1',
        kty: 'RSA',
        alg: 'RS256',
        use: 'sig',
        pem: publicKey
      }
    ]
  });
});

// 2. Authentication Endpoint (/auth)
app.get('/auth', (req, res) => {
  const { client_id, redirect_uri, state, response_type } = req.query;

  logEvent('AUTH_REQUEST', 'Authentication request received', { client_id, redirect_uri, state });

  // Validate parameters
  if (!client_id || !redirect_uri) {
    logEvent('ERROR', 'Missing client_id or redirect_uri', { client_id, redirect_uri });
    return res.status(400).send('Missing client_id or redirect_uri parameters.');
  }

  if (!CLIENTS[client_id]) {
    logEvent('ERROR', 'Invalid client_id', { client_id });
    return res.status(400).send('Unauthorized client application.');
  }

  // Check if user has an active central session (SSO Session Cookie)
  const sessionId = req.cookies.sso_session_id;
  const sessionUser = sessions.get(sessionId);

  if (sessionId && sessionUser) {
    logEvent('SSO_HIT', `Active central session found for user: ${sessionUser.name}. Skipping login screen!`, { sessionId, username: sessionUser.name });
    
    // Generate authorization code
    const code = crypto.randomBytes(16).toString('hex');
    const expiresAt = Date.now() + 5 * 60 * 1000; // 5 min expiry

    authCodes.set(code, {
      clientId: client_id,
      userId: sessionUser.id,
      redirectUri: redirect_uri,
      expiresAt
    });

    logEvent('AUTH_CODE_ISSUED', 'Authorization code issued via active session redirect', { code, client_id });

    // Redirect user's browser back to SP callback
    const redirectUrl = new URL(redirect_uri);
    redirectUrl.searchParams.append('code', code);
    if (state) redirectUrl.searchParams.append('state', state);

    return res.redirect(redirectUrl.toString());
  }

  // No active session, redirect to login page (serve static login.html with query parameters)
  logEvent('SSO_MISS', 'No active session. Displaying login form.', { client_id });
  
  // We redirect to login.html passing the parameters in the query string
  res.redirect(`/login.html?client_id=${encodeURIComponent(client_id)}&redirect_uri=${encodeURIComponent(redirect_uri)}&state=${encodeURIComponent(state || '')}`);
});

// 3. Login Verification Endpoint (/login)
app.post('/login', (req, res) => {
  const { username, password, client_id, redirect_uri, state } = req.body;

  logEvent('LOGIN_ATTEMPT', `Login attempt for username: ${username}`, { username, client_id });

  if (username !== DEMO_USER.username || password !== DEMO_USER.password) {
    logEvent('LOGIN_FAILED', 'Invalid credentials entered', { username });
    return res.redirect(`/login.html?client_id=${encodeURIComponent(client_id)}&redirect_uri=${encodeURIComponent(redirect_uri)}&state=${encodeURIComponent(state || '')}&error=Invalid credentials`);
  }

  logEvent('LOGIN_SUCCESS', `User authenticated successfully: ${DEMO_USER.profile.name}`, { username });

  // 1. Establish central session
  const newSessionId = 'sess_' + crypto.randomBytes(32).toString('hex');
  sessions.set(newSessionId, DEMO_USER.profile);

  // 2. Set central SSO cookie (shared across subdomains/localhost)
  res.cookie('sso_session_id', newSessionId, {
    httpOnly: true,
    path: '/',
    maxAge: 3600000 // 1 hour
  });

  // 3. Generate one-time Authorization Code
  const code = crypto.randomBytes(16).toString('hex');
  const expiresAt = Date.now() + 5 * 60 * 1000; // 5 min expiry

  authCodes.set(code, {
    clientId: client_id,
    userId: DEMO_USER.id,
    redirectUri: redirect_uri,
    expiresAt
  });

  logEvent('AUTH_CODE_ISSUED', 'Authorization code issued after login', { code, client_id });

  // 4. Redirect browser back to client application's callback
  const redirectUrl = new URL(redirect_uri);
  redirectUrl.searchParams.append('code', code);
  if (state) redirectUrl.searchParams.append('state', state);

  res.redirect(redirectUrl.toString());
});

// 4. Token Exchange Endpoint (/token)
app.post('/token', (req, res) => {
  const { code, client_id, client_secret, redirect_uri } = req.body;

  logEvent('TOKEN_REQUEST', 'Token exchange request received', { code, client_id });

  // Validate Client Credentials
  const client = CLIENTS[client_id];
  if (!client || client.secret !== client_secret) {
    logEvent('ERROR', 'Client authentication failed', { client_id });
    return res.status(401).json({ error: 'invalid_client' });
  }

  // Validate Authorization Code
  const authCodeData = authCodes.get(code);
  if (!authCodeData) {
    logEvent('ERROR', 'Authorization code not found or already used', { code });
    return res.status(400).json({ error: 'invalid_grant', description: 'Authorization code is invalid or has been used.' });
  }

  // Check Expiration
  if (authCodeData.expiresAt < Date.now()) {
    authCodes.delete(code);
    logEvent('ERROR', 'Authorization code expired', { code });
    return res.status(400).json({ error: 'invalid_grant', description: 'Authorization code has expired.' });
  }

  // Check matching client ID and redirect URI
  if (authCodeData.clientId !== client_id || authCodeData.redirectUri !== redirect_uri) {
    authCodes.delete(code);
    logEvent('ERROR', 'Authorization code parameters mismatch', { code, client_id, redirect_uri });
    return res.status(400).json({ error: 'invalid_grant', description: 'Parameter mismatch.' });
  }

  // One-time use: Delete code immediately!
  authCodes.delete(code);
  logEvent('TOKEN_CODE_USED', 'Authorization code consumed and invalidated', { code });

  // Create JWT ID Token
  const idTokenPayload = {
    ...DEMO_USER.profile,
    iss: 'http://localhost:4000',
    aud: client_id,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600 // 1 hour expiry
  };

  // Sign token using RS256 Private Key
  const idToken = jwt.sign(idTokenPayload, privateKey, {
    algorithm: 'RS256',
    keyid: 'sso-key-1'
  });

  // Generate an arbitrary Access Token
  const accessToken = 'at_' + crypto.randomBytes(32).toString('hex');

  logEvent('TOKEN_ISSUED', 'Successfully issued ID Token (JWT) and Access Token', {
    clientId: client_id,
    userId: DEMO_USER.id,
    aud: client_id
  });

  res.json({
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: 3600,
    id_token: idToken
  });
});

// 5. Single Logout Endpoint (/logout)
app.get('/logout', (req, res) => {
  const { redirect_uri } = req.query;
  const sessionId = req.cookies.sso_session_id;

  logEvent('LOGOUT_REQUEST', 'Central logout request received', { sessionId, redirect_uri });

  if (sessionId) {
    sessions.delete(sessionId);
    res.clearCookie('sso_session_id');
    logEvent('LOGOUT_SUCCESS', 'Central SSO session cleared', { sessionId });
  }

  if (redirect_uri) {
    res.redirect(redirect_uri);
  } else {
    res.send('You have been logged out of the central SSO server.');
  }
});

// Start IdP Server
app.listen(PORT, () => {
  console.log(`[IdP] Central SSO Identity Provider listening at http://localhost:${PORT}`);
});
