const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = 4001;
const CLIENT_ID = 'app_a';
const CLIENT_SECRET = 'secret_app_a';
const REDIRECT_URI = `http://localhost:${PORT}/callback`;
const IDP_AUTH_URL = 'http://localhost:4000/auth';
const IDP_TOKEN_URL = 'http://localhost:4000/token';
const IDP_CERTS_URL = 'http://localhost:4000/certs';
const IDP_LOGOUT_URL = 'http://localhost:4000/logout';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve static assets from public-app
app.use(express.static(path.join(__dirname, 'public-app')));

// Cache for IdP public key
let idpPublicKey = null;

// Helper: Log event to Developer Console (Port 3000)
function logEvent(type, message, details = {}) {
  const logMsg = {
    timestamp: new Date().toISOString(),
    server: 'Client App A',
    type,
    message,
    details
  };
  console.log(`[App A] [${type}] ${message}`, JSON.stringify(details));
  
  fetch('http://localhost:3000/api/logs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(logMsg)
  }).catch(() => {});
}

// Fetch the central IdP's public key dynamically
async function getIdpPublicKey() {
  if (idpPublicKey) return idpPublicKey;

  logEvent('INFO', 'Fetching central IdP public key...');
  try {
    const response = await fetch(IDP_CERTS_URL);
    const data = await response.json();
    const keyObj = data.keys.find(k => k.kid === 'sso-key-1');
    if (keyObj && keyObj.pem) {
      idpPublicKey = keyObj.pem;
      logEvent('INFO', 'Successfully retrieved and cached IdP public key.');
      return idpPublicKey;
    }
    throw new Error('Key not found in certs response');
  } catch (err) {
    logEvent('ERROR', 'Failed to retrieve IdP public key', { error: err.message });
    throw err;
  }
}

// Middleware: Require OIDC authentication
async function requireAuth(req, res, next) {
  const sessionCookie = req.cookies.app_a_session;

  if (sessionCookie) {
    try {
      // The session cookie contains the decoded user profile
      req.user = JSON.parse(sessionCookie);
      return next();
    } catch (e) {
      logEvent('ERROR', 'Failed to parse local session cookie', { error: e.message });
      res.clearCookie('app_a_session');
    }
  }

  // Not authenticated locally: Initiate redirect to central IdP
  const state = crypto.randomBytes(16).toString('hex');
  
  // Set state cookie to prevent CSRF attacks
  res.cookie('app_a_oauth_state', state, { httpOnly: true, maxAge: 300000 }); // 5 mins

  const authRedirectUrl = `${IDP_AUTH_URL}?client_id=${CLIENT_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&state=${state}`;
  
  logEvent('REDIRECT_TO_IDP', 'User unauthenticated. Redirecting browser to central IdP...', {
    destination: authRedirectUrl,
    state
  });

  res.redirect(authRedirectUrl);
}

// 1. Guest Landing Page (Root Route)
app.get('/', (req, res) => {
  const sessionCookie = req.cookies.app_a_session;
  if (sessionCookie) {
    return res.redirect('/dashboard');
  }
  // Serve public-app/index.html with placeholders replaced
  res.sendFile(path.join(__dirname, 'public-app', 'index.html'));
});

// 2. Callback Endpoint (/callback)
app.get('/callback', async (req, res) => {
  const { code, state } = req.query;
  const stateCookie = req.cookies.app_a_oauth_state;

  logEvent('CALLBACK_RECEIVED', 'Received OAuth callback with auth code', { code, state, expectedState: stateCookie });

  // 1. Verify CSRF State
  if (!state || state !== stateCookie) {
    logEvent('ERROR', 'CSRF State mismatch! Possible attack blocked.', { state, expectedState: stateCookie });
    return res.status(403).send('State validation failed (CSRF check). Please try logging in again.');
  }

  // Clear state cookie
  res.clearCookie('app_a_oauth_state');

  if (!code) {
    logEvent('ERROR', 'No authorization code received in callback');
    return res.status(400).send('Authorization code was not provided.');
  }

  try {
    // 2. Exchange authorization code for token
    logEvent('TOKEN_EXCHANGE', 'Calling IdP /token endpoint back-channel...', { code });
    
    const tokenResponse = await fetch(IDP_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        redirect_uri: REDIRECT_URI
      })
    });

    if (!tokenResponse.ok) {
      const errData = await tokenResponse.json();
      throw new Error(errData.error_description || errData.error || 'Token exchange failed');
    }

    const tokenData = await tokenResponse.json();
    const { id_token, access_token } = tokenData;

    logEvent('TOKEN_RECEIVED', 'Received JWT ID Token from IdP. Commencing verification...', {
      hasIdToken: !!id_token,
      hasAccessToken: !!access_token
    });

    // 3. Verify JWT ID Token using IdP Public Key
    const publicKeyPem = await getIdpPublicKey();
    const decodedToken = jwt.verify(id_token, publicKeyPem, {
      algorithms: ['RS256'],
      audience: CLIENT_ID,
      issuer: 'http://localhost:4000'
    });

    logEvent('TOKEN_VERIFIED', 'JWT Token verified successfully! Local session established.', {
      sub: decodedToken.sub,
      name: decodedToken.name,
      role: decodedToken.role
    });

    // 4. Establish local session cookie
    const localSessionData = {
      profile: decodedToken,
      id_token: id_token,
      access_token: access_token
    };

    res.cookie('app_a_session', JSON.stringify(localSessionData), {
      httpOnly: true,
      maxAge: 3600000 // 1 hour
    });

    res.redirect('/dashboard');
  } catch (err) {
    logEvent('ERROR', 'Authentication callback failed', { error: err.message });
    res.status(500).send(`Authentication failed: ${err.message}`);
  }
});

// 3. Authenticated Dashboard Route (/dashboard)
app.get('/dashboard', requireAuth, (req, res) => {
  // Serves public-app/dashboard.html
  res.sendFile(path.join(__dirname, 'public-app', 'dashboard.html'));
});

// 4. API endpoint to fetch session information dynamically for the dashboard UI
app.get('/api/session', (req, res) => {
  const sessionCookie = req.cookies.app_a_session;
  if (!sessionCookie) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  res.json(JSON.parse(sessionCookie));
});

// 5. Logout Endpoint (/logout)
app.get('/logout', (req, res) => {
  logEvent('LOGOUT', 'Initiating logout for Client App A...');
  
  // Clear local app session cookie
  res.clearCookie('app_a_session');

  // Redirect to Central Identity Provider logout, which then redirects user back to App A homepage
  const centralLogoutUrl = `${IDP_LOGOUT_URL}?redirect_uri=${encodeURIComponent('http://localhost:4001/')}`;
  logEvent('REDIRECT_TO_LOGOUT', 'Cleared local session. Redirecting browser to IdP central logout.', { centralLogoutUrl });

  res.redirect(centralLogoutUrl);
});

app.listen(PORT, () => {
  console.log(`[App A] Client Portal listening at http://localhost:${PORT}`);
});
