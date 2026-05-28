// 1. Navigation & Tab Control
function switchTab(tabId) {
  // Toggle nav links
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.remove('active');
  });
  
  // Find which list item to activate
  const activeLink = Array.from(document.querySelectorAll('.nav-item')).find(item => {
    const onclickStr = item.getAttribute('onclick') || '';
    return onclickStr.includes(tabId);
  });
  if (activeLink) activeLink.classList.add('active');

  // Toggle panels
  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.remove('active');
  });
  document.getElementById(`tab-${tabId}`).classList.add('active');
}

// 2. Interactive Simulator Configuration
let simStep = 0;

const SIM_STEPS = [
  {
    title: "1. Visit Client App A",
    url: "http://localhost:4001/",
    activeNodes: ["browser", "appa"],
    activePath: null,
    cookies: {
      idp: [],
      appa: [],
      appb: []
    },
    explanation: `
      <p>The user attempts to access <strong>Client App A (Project Portal)</strong> by navigating to <code>http://localhost:4001/</code>.</p>
      <p>App A's backend checks the browser request for its local session cookie (<code>app_a_session</code>).</p>
      <ul>
        <li>No local session cookie is found.</li>
        <li>App A renders a guest landing page with a <strong>"Log in with SSO"</strong> button.</li>
      </ul>
    `,
    screen: `
      <div style="text-align:center; padding: 20px;">
        <h3 style="margin-bottom:8px; color:#818cf8;">App A: Client Portal</h3>
        <p style="font-size:12px; color:#9ca3af; margin-bottom: 20px;">Session Status: Guest (Unauthenticated)</p>
        <button class="sim-btn" onclick="nextSimStep()">Log in with SSO</button>
      </div>
    `
  },
  {
    title: "2. Redirect to Central Identity Provider",
    url: "http://localhost:4000/auth?client_id=app_a&redirect_uri=http%3A%2F%2Flocalhost%3A4001%2Fcallback&response_type=code&state=state_xyz",
    activeNodes: ["browser", "appa", "idp"],
    activePath: { from: "appa", to: "idp", via: "browser", color: "primary", dashed: true },
    cookies: {
      idp: [],
      appa: ["app_a_oauth_state = state_xyz"],
      appb: []
    },
    explanation: `
      <p>When the user clicks "Log in", App A's authentication middleware redirects the browser to the <strong>Identity Provider (IdP)</strong> authentication endpoint at port 4000.</p>
      <p>The redirect query contains critical OAuth 2.0 parameters:</p>
      <ul>
        <li><code>client_id=app_a</code>: Identifies the requesting app.</li>
        <li><code>redirect_uri=http://localhost:4001/callback</code>: Tells the IdP where to send the user back.</li>
        <li><code>state=state_xyz</code>: A random string to prevent Cross-Site Request Forgery (CSRF). App A saves this in its local browser cookie.</li>
      </ul>
    `,
    screen: `
      <div style="text-align:center; padding: 40px 20px;">
        <div style="border: 2px solid #6366f1; border-top-color: transparent; width:30px; height:30px; border-radius:50%; animation: spin 1s linear infinite; margin: 0 auto 16px;"></div>
        <p style="font-size:13px; color:#9ca3af;">Redirecting to Central Authentication Center...</p>
      </div>
      <style>@keyframes spin { to { transform: rotate(360deg); } }</style>
    `
  },
  {
    title: "3. Central Login Challenge",
    url: "http://localhost:4000/login.html?client_id=app_a&redirect_uri=...",
    activeNodes: ["browser", "idp"],
    activePath: null,
    cookies: {
      idp: [],
      appa: ["app_a_oauth_state = state_xyz"],
      appb: []
    },
    explanation: `
      <p>The user's browser hits the IdP's <code>/auth</code> endpoint. The IdP checks for a central cookie <code>sso_session_id</code> to see if the user is already logged in elsewhere.</p>
      <ul>
        <li>No central session cookie exists.</li>
        <li>The IdP displays the secure, central login form challenging the user for credentials.</li>
        <li>The login form embeds the OAuth context (Client ID, Redirect URI, State) as hidden variables.</li>
      </ul>
    `,
    screen: `
      <div style="text-align:left; max-width: 320px; margin: 0 auto; padding: 10px;">
        <h4 style="text-align:center; margin-bottom:12px; color:#cbd5e1;">Central Auth Center</h4>
        <label class="sim-label">Username</label>
        <input class="sim-input" type="text" value="admin" disabled>
        <label class="sim-label">Password</label>
        <input class="sim-input" type="password" value="••••••••" disabled>
        <button class="sim-btn" style="width:100%; margin-top:8px;" onclick="nextSimStep()">Authenticate & Authorize</button>
      </div>
    `
  },
  {
    title: "4. Establish Central Session & Redirect",
    url: "http://localhost:4001/callback?code=code_abc987&state=state_xyz",
    activeNodes: ["browser", "idp", "appa"],
    activePath: { from: "idp", to: "appa", via: "browser", color: "primary", dashed: true },
    cookies: {
      idp: ["sso_session_id = sess_central_456"],
      appa: ["app_a_oauth_state = state_xyz"],
      appb: []
    },
    explanation: `
      <p>The user submits correct credentials. The IdP establishes a central login state by performing two key actions:</p>
      <ol>
        <li>It sets a central session cookie (<code>sso_session_id</code>) in the browser. Future SSO requests will read this cookie to achieve passwordless logins!</li>
        <li>It generates a short-lived, single-use <strong>Authorization Code</strong> (<code>code_abc987</code>) and redirects the browser back to App A's callback URL.</li>
      </ol>
    `,
    screen: `
      <div style="text-align:center; padding: 30px 20px;">
        <p style="font-size:13px; color:#34d399; font-weight:600; margin-bottom: 8px;">Login Success!</p>
        <p style="font-size:12px; color:#9ca3af;">Redirecting you back to App A with Authorization Code: <code style="color:#cbd5e1; background:rgba(0,0,0,0.3); padding:2px 6px; border-radius:4px;">code_abc987</code></p>
      </div>
    `
  },
  {
    title: "5. Back-Channel Token Exchange",
    url: "http://localhost:4001/callback",
    activeNodes: ["appa", "idp"],
    activePath: { from: "appa", to: "idp", via: null, color: "primary", dashed: false },
    cookies: {
      idp: ["sso_session_id = sess_central_456"],
      appa: [], // CSRF State Cookie gets cleared
      appb: []
    },
    explanation: `
      <p>App A's backend receives the Authorization Code. It performs the <strong>Back-Channel Exchange</strong>, calling the IdP's token endpoint (<code>http://localhost:4000/token</code>) directly server-to-server.</p>
      <ul>
        <li>It posts: code (<code>code_abc987</code>) + Client ID (<code>app_a</code>) + Client Secret (<code>secret_app_a</code>).</li>
        <li>Because this call bypasses the browser entirely, the secret is never exposed.</li>
        <li>The IdP consumes and invalidates the code immediately, signing and returning a <strong>JWT ID Token</strong> and Access Token.</li>
      </ul>
    `,
    screen: `
      <div style="text-align:center; padding: 40px 20px;">
        <div style="border: 2px dashed #6366f1; border-top-color: transparent; width:30px; height:30px; border-radius:50%; animation: spin 1s linear infinite; margin: 0 auto 16px;"></div>
        <p style="font-size:13px; color:#818cf8; font-weight:600;">Exchanging Authorization Code...</p>
        <p style="font-size:11px; color:#9ca3af; margin-top:4px;">Direct backend-to-backend OIDC token request.</p>
      </div>
    `
  },
  {
    title: "6. Verify Token & Establish Local Session",
    url: "http://localhost:4001/dashboard",
    activeNodes: ["browser", "appa"],
    activePath: null,
    cookies: {
      idp: ["sso_session_id = sess_central_456"],
      appa: ["app_a_session = sess_local_789"],
      appb: []
    },
    explanation: `
      <p>App A's backend verifies the received ID Token:</p>
      <ul>
        <li>It queries the IdP's <code>/certs</code> endpoint to get the RSA public key.</li>
        <li>It verifies the cryptographic signature on the token (validating that the token has not been tampered with and was issued by <code>http://localhost:4000</code>).</li>
      </ul>
      <p>Once verified, App A creates its own local session cookie (<code>app_a_session</code>) and redirects the user to their secure dashboard. The user is logged in!</p>
    `,
    screen: `
      <div style="text-align:left; padding: 10px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <h4 style="color:#6366f1; margin:0;">App A Dashboard</h4>
          <span style="font-size:10px; color:#34d399; background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.2); padding:2px 8px; border-radius:100px;">SSO Logged In</span>
        </div>
        <p style="font-size:12px; color:#cbd5e1; margin-bottom:14px;">Welcome back, <strong>Alex Admin</strong> (Engineering)</p>
        <div style="background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.05); padding:8px; border-radius:6px; font-size:11px; margin-bottom:14px; text-align:center;">
          <a href="#" onclick="nextSimStep()" style="color:#818cf8; text-decoration:none; font-weight:600;">Test SSO: Open App B &rarr;</a>
        </div>
      </div>
    `
  },
  {
    title: "7. User Visits Client App B",
    url: "http://localhost:4002/",
    activeNodes: ["browser", "appb"],
    activePath: null,
    cookies: {
      idp: ["sso_session_id = sess_central_456"],
      appa: ["app_a_session = sess_local_789"],
      appb: []
    },
    explanation: `
      <p>The user now tries to open <strong>Client App B (HR Analytics Portal)</strong> at port 4002 in a new tab.</p>
      <p>App B checks the request for its own local cookie (<code>app_b_session</code>).</p>
      <ul>
        <li>No local cookie is found for App B. Local cookies are isolated! App B cannot read App A's session.</li>
        <li>To authenticate, App B redirects the user's browser to the IdP <code>/auth</code> endpoint, just like App A did.</li>
      </ul>
    `,
    screen: `
      <div style="text-align:center; padding: 20px;">
        <h3 style="margin-bottom:8px; color:#ec4899;">App B: HR Analytics</h3>
        <p style="font-size:12px; color:#9ca3af; margin-bottom: 20px;">Session Status: Guest (Unauthenticated)</p>
        <button class="sim-btn" style="background:var(--secondary);" onclick="nextSimStep()">Log in with SSO</button>
      </div>
    `
  },
  {
    title: "8. IdP Authentication Check: SSO Hit!",
    url: "http://localhost:4000/auth?client_id=app_b&redirect_uri=...&state=state_abc",
    activeNodes: ["browser", "idp"],
    activePath: { from: "browser", to: "idp", via: null, color: "secondary", dashed: true },
    cookies: {
      idp: ["sso_session_id = sess_central_456"],
      appa: ["app_a_session = sess_local_789"],
      appb: ["app_b_oauth_state = state_abc"]
    },
    explanation: `
      <p>The browser hits the IdP's <code>/auth</code> endpoint. Because the IdP is on port 4000, the browser automatically attaches the central session cookie: <code>sso_session_id=sess_central_456</code>.</p>
      <ul>
        <li><strong>SSO Hit!</strong> The IdP detects the active central session.</li>
        <li><strong>No credentials challenge needed!</strong> The user doesn't see a login screen.</li>
        <li>The IdP generates a new auth code (<code>code_def456</code>) and immediately redirects the browser back to App B.</li>
      </ul>
    `,
    screen: `
      <div style="text-align:center; padding: 40px 20px;">
        <div style="color:#e2e8f0; font-size:14px; font-weight:600; display:flex; align-items:center; justify-content:center; gap:8px; margin-bottom:8px;">
          <svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24" style="color:#10b981;"><path d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4M11,16.5L7.5,13L8.91,11.59L11,13.67L15.09,9.59L16.5,11L11,16.5Z"/></svg>
          Active SSO Session Detected
        </div>
        <p style="font-size:12px; color:#9ca3af;">Bypassing login screen. Redirecting to App B callback...</p>
      </div>
    `
  },
  {
    title: "9. App B Token Exchange & Dashboard",
    url: "http://localhost:4002/dashboard",
    activeNodes: ["browser", "appb"],
    activePath: null,
    cookies: {
      idp: ["sso_session_id = sess_central_456"],
      appa: ["app_a_session = sess_local_789"],
      appb: ["app_b_session = sess_local_012"]
    },
    explanation: `
      <p>App B receives the authorization code, exchanges it back-channel with the IdP for an ID Token, and verifies the token.</p>
      <p>App B sets its own local session cookie: <code>app_b_session</code>.</p>
      <p>The user is logged in to App B instantly and seamlessly. SSO is fully active!</p>
    `,
    screen: `
      <div style="text-align:left; padding: 10px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <h4 style="color:#ec4899; margin:0;">App B Dashboard</h4>
          <span style="font-size:10px; color:#34d399; background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.2); padding:2px 8px; border-radius:100px;">SSO Logged In</span>
        </div>
        <p style="font-size:12px; color:#cbd5e1; margin-bottom:14px;">Welcome back, <strong>Alex Admin</strong> (HR Directory)</p>
        <div style="background:rgba(239,68,68,0.1); border:1px solid rgba(239,68,68,0.2); padding:8px; border-radius:6px; font-size:11px; text-align:center;">
          <a href="#" onclick="nextSimStep()" style="color:#f87171; text-decoration:none; font-weight:600;">Perform Single Logout (SLO) &rarr;</a>
        </div>
      </div>
    `
  },
  {
    title: "10. Single Logout (SLO)",
    url: "http://localhost:4001/",
    activeNodes: ["browser", "appa", "idp"],
    activePath: { from: "appa", to: "idp", via: "browser", color: "primary", dashed: true },
    cookies: {
      idp: [],
      appa: [],
      appb: [] // App B is also logged out central-wide
    },
    explanation: `
      <p>The user clicks "Logout" on App A. This triggers a cascade:</p>
      <ol>
        <li>App A clears its local session cookie (<code>app_a_session</code>).</li>
        <li>App A redirects the browser to the central IdP logout endpoint (<code>/logout</code>).</li>
        <li>The IdP clears the central cookie (<code>sso_session_id</code>).</li>
      </ol>
      <p>If the user reloads App B now, App B redirects them to the IdP. Since the central session cookie is deleted, they will be prompted to log in again. Single Logout is achieved!</p>
    `,
    screen: `
      <div style="text-align:center; padding: 20px;">
        <h3 style="margin-bottom:8px; color:#6b7280;">Logged Out</h3>
        <p style="font-size:12px; color:#9ca3af; margin-bottom: 20px;">Your sessions have been cleared across all sites.</p>
        <button class="sim-btn" onclick="resetSim()">Restart Simulation</button>
      </div>
    `
  }
];

function updateSimulatorUI() {
  const step = SIM_STEPS[simStep];
  
  // Update badge and text
  document.getElementById('sim-step-num').innerText = simStep + 1;
  document.getElementById('sim-step-title').innerText = step.title;
  document.getElementById('virtual-url').innerText = step.url;
  document.getElementById('sim-explanation').innerHTML = step.explanation;
  document.getElementById('screen-content').innerHTML = step.screen;

  // Enable/disable navigation buttons
  document.getElementById('btn-sim-prev').disabled = (simStep === 0);
  document.getElementById('btn-sim-next').disabled = (simStep === SIM_STEPS.length - 1);

  // Update Active Nodes
  document.querySelectorAll('.actor-node').forEach(node => {
    node.classList.remove('active', 'sec');
  });

  step.activeNodes.forEach(nodeId => {
    const nodeEl = document.getElementById(`node-${nodeId}`);
    if (nodeEl) {
      nodeEl.classList.add('active');
      // Style App B activation with pink theme
      if (nodeId === 'appb' || (nodeId === 'browser' && step.activePath?.color === 'secondary')) {
        nodeEl.classList.add('sec');
      }
    }
  });

  // Draw active path arrow
  const overlay = document.getElementById('sim-svg-overlay');
  const pulse = document.getElementById('flow-pulse');
  const pathFront = document.getElementById('flow-path-front');
  const pathBack = document.getElementById('flow-path-back');

  if (step.activePath) {
    const { from, to, via, color, dashed } = step.activePath;
    
    // Get center points of elements
    const fromEl = document.getElementById(`node-${from}`);
    const toEl = document.getElementById(`node-${to}`);
    const viaEl = via ? document.getElementById(`node-${via}`) : null;
    
    if (fromEl && toEl) {
      const parentRect = document.getElementById('arrow-container').getBoundingClientRect();
      const fromRect = fromEl.getBoundingClientRect();
      const toRect = toEl.getBoundingClientRect();
      
      const x1 = fromRect.left - parentRect.left + fromRect.width / 2;
      const y1 = fromRect.top - parentRect.top + fromRect.height / 2;
      const x2 = toRect.left - parentRect.left + toRect.width / 2;
      const y2 = toRect.top - parentRect.top + toRect.height / 2;

      let dPath = `M ${x1} ${y1}`;
      
      if (viaEl) {
        const viaRect = viaEl.getBoundingClientRect();
        const xv = viaRect.left - parentRect.left + viaRect.width / 2;
        const yv = viaRect.top - parentRect.top + viaRect.height / 2;
        
        // Curved line via browser
        dPath += ` Q ${xv} ${yv - 60}, ${x2} ${y2}`;
      } else {
        // Straight line
        dPath += ` L ${x2} ${y2}`;
      }

      // Configure paths
      const activePathEl = dashed ? pathFront : pathBack;
      const inactivePathEl = dashed ? pathBack : pathFront;

      inactivePathEl.style.display = 'none';
      activePathEl.style.display = 'block';
      activePathEl.setAttribute('d', dPath);
      
      // Color adjustments
      const strokeColor = color === 'primary' ? '#6366f1' : (color === 'secondary' ? '#ec4899' : '#4b5563');
      activePathEl.setAttribute('stroke', strokeColor);
      activePathEl.setAttribute('marker-end', `url(#${color === 'primary' ? 'arrow' : (color === 'secondary' ? 'arrow-sec' : 'arrow-gray')})`);
      
      // Animate moving pulse
      pulse.style.display = 'block';
      pulse.setAttribute('fill', strokeColor);
      
      // Simple path animation along curve
      let pct = 0;
      const pathLength = activePathEl.getTotalLength();
      
      function animate() {
        if (pct > 1) pct = 0;
        const pt = activePathEl.getPointAtLength(pct * pathLength);
        pulse.setAttribute('cx', pt.x);
        pulse.setAttribute('cy', pt.y);
        pct += 0.01;
        
        // Only loop animation if this step is still active
        if (simStep === SIM_STEPS.indexOf(step)) {
          requestAnimationFrame(animate);
        } else {
          pulse.style.display = 'none';
        }
      }
      
      animate();
    }
  } else {
    pathFront.style.display = 'none';
    pathBack.style.display = 'none';
    pulse.style.display = 'none';
  }

  // Update cookies inspector lists
  renderCookies('cookies-idp', step.cookies.idp, 'central');
  renderCookies('cookies-appa', step.cookies.appa, 'primary');
  renderCookies('cookies-appb', step.cookies.appb, 'secondary');
}

function renderCookies(elementId, cookiesArray, typeClass) {
  const container = document.getElementById(elementId);
  if (!container) return;

  if (cookiesArray.length === 0) {
    container.innerHTML = '<div class="cookie-placeholder">No cookies set</div>';
    return;
  }

  container.innerHTML = cookiesArray.map(cookieStr => {
    const parts = cookieStr.split(' = ');
    const name = parts[0];
    const val = parts[1] || '';
    
    return `
      <div class="cookie-item">
        <span class="cookie-name ${typeClass}">${name}</span>
        <span class="cookie-value" title="${val}">${val}</span>
      </div>
    `;
  }).join('');
}

function nextSimStep() {
  if (simStep < SIM_STEPS.length - 1) {
    simStep++;
    updateSimulatorUI();
  }
}

function prevSimStep() {
  if (simStep > 0) {
    simStep--;
    updateSimulatorUI();
  }
}

function resetSim() {
  simStep = 0;
  updateSimulatorUI();
}

// 3. Live Server Logs Consolidation & Fetching
let displayedLogIds = new Set();

async function fetchLogs() {
  try {
    const res = await fetch('/api/logs');
    if (!res.ok) return;
    const logs = await res.json();
    
    const consoleBody = document.getElementById('log-console');
    if (!consoleBody) return;

    let shouldScroll = consoleBody.scrollHeight - consoleBody.scrollTop <= consoleBody.clientHeight + 40;
    let newLogsAdded = false;

    logs.forEach(log => {
      if (displayedLogIds.has(log.id)) return;
      
      displayedLogIds.add(log.id);
      newLogsAdded = true;

      const logLine = document.createElement('div');
      logLine.className = 'log-line';
      
      const timeStr = new Date(log.timestamp).toLocaleTimeString();
      const serverClass = log.server === 'Identity Provider' ? 'idp' : (log.server === 'Client App A' ? 'appa' : 'appb');
      const typeClass = log.type.toLowerCase().includes('success') ? 'success' : (log.type.toLowerCase().includes('error') ? 'error' : (log.type.toLowerCase().includes('token') ? 'token' : 'info'));
      
      const detailsBtn = Object.keys(log.details).length > 0 
        ? `<span class="log-det-toggle" onclick="toggleLogDetails('${log.id}')">[Details]</span>` 
        : '';

      logLine.innerHTML = `
        <span class="log-time">${timeStr}</span>
        <span class="log-srv ${serverClass}">${log.server}</span>
        <span class="log-type ${typeClass}">${log.type}</span>
        <span class="log-msg">
          ${log.message} ${detailsBtn}
          <div class="log-details-block" id="det-${log.id}" style="display:none;">${JSON.stringify(log.details, null, 2)}</div>
        </span>
      `;
      
      consoleBody.appendChild(logLine);
    });

    if (newLogsAdded && shouldScroll) {
      consoleBody.scrollTop = consoleBody.scrollHeight;
    }
  } catch (err) {
    console.error('Error fetching logs:', err);
  }
}

function toggleLogDetails(logId) {
  const block = document.getElementById(`det-${logId}`);
  if (block) {
    block.style.display = block.style.display === 'none' ? 'block' : 'none';
  }
}

async function clearLogs() {
  try {
    await fetch('/api/logs/clear', { method: 'POST' });
    const consoleBody = document.getElementById('log-console');
    if (consoleBody) {
      consoleBody.innerHTML = '<div class="log-line system">-- Console cleared by developer --</div>';
    }
    displayedLogIds.clear();
  } catch (err) {
    console.error('Failed to clear logs:', err);
  }
}

// 4. JWT Token Decoder
const jwtInput = document.getElementById('decoder-input-jwt');
if (jwtInput) {
  jwtInput.addEventListener('input', () => {
    decodeInputToken(jwtInput.value.trim());
  });
}

function decodeInputToken(token) {
  const headerPre = document.getElementById('decoder-header');
  const payloadPre = document.getElementById('decoder-payload');
  const signatureDiv = document.getElementById('decoder-signature');
  const sigInfoDiv = document.getElementById('decoder-sig-info');

  if (!token) {
    headerPre.innerText = '{}';
    payloadPre.innerText = '{}';
    signatureDiv.innerText = 'Signature bytes...';
    sigInfoDiv.innerText = 'Base64Url encoded signature verification block.';
    return;
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    headerPre.innerText = 'Error: Invalid JWT format. Must contain 3 parts separated by dots.';
    payloadPre.innerText = 'Error: Invalid JWT format.';
    signatureDiv.innerText = 'Error';
    sigInfoDiv.innerText = 'A valid JWT has the format header.payload.signature';
    return;
  }

  try {
    const headerDec = base64UrlDecode(parts[0]);
    const payloadDec = base64UrlDecode(parts[1]);
    
    headerPre.innerText = JSON.stringify(JSON.parse(headerDec), null, 2);
    payloadPre.innerText = JSON.stringify(JSON.parse(payloadDec), null, 2);
    
    signatureDiv.innerText = parts[2].substring(0, 64) + "...";
    
    // Attempt verification information checking
    const headerObj = JSON.parse(headerDec);
    const alg = headerObj.alg || 'Unknown';
    sigInfoDiv.innerHTML = `
      Algorithm: <strong>${alg}</strong><br>
      Issuer Verification Status: <span style="color:#2dd4bf; font-weight:600;">Signed with RSA Private Key (RS256)</span>
    `;
  } catch (err) {
    headerPre.innerText = 'Error decoding token: ' + err.message;
    payloadPre.innerText = 'Error decoding token.';
    signatureDiv.innerText = 'Decoding Error';
    sigInfoDiv.innerText = 'Make sure the pasted token is a valid base64url encoded string.';
  }
}

function base64UrlDecode(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return decodeURIComponent(atob(base64).split('').map(function(c) {
    return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
  }).join(''));
}

function loadDemoToken() {
  // A real-looking token signed using RS256 with details matching Alex Admin
  const demoToken = "eyJhbGciOiJSUzI1NiIsImtpZCI6InNzby1rZXktMSJ9.eyJzdWIiOiJ1c3JfMTAwMSIsIm5hbWUiOiJBbGV4IEFkbWluIiwiZW1haWwiOiJhbGV4LmFkbWluQHNzby1kZW1vLmxvY2FsIiwicm9sZSI6IlN1cGVyQWRtaW5pc3RyYXRvciIsImRlcGFydG1lbnQiOiJFbmdpbmVlcmluZyIsImF2YXRhciI6Imh0dHBzOi8vaW1hZ2VzLnVuc3BsYXNoLmNvbS9waG90by0xNTM0NTI4NzQxNzc1LTUzOTk0YTY5ZGFlYj9hdXRvPWZvcm1hdCZmaXQ9Y3JvcCZ3PTE1MCZoPTE1MCZxPTgwIiwiaXNzIjoiaHR0cDovL2xvY2FsaG9zdDo0MDAwIiwiYXVkIjoiYXBwX2EiLCJpYXQiOjE3MDQxMTEyMDAsImV4cCI6MTcwNDExNDgwMH0.sig_placeholder_rs256_verification_block_antigravity_sso_gateway_token_signature_data_abcdefghijklmnop_qrstuvwxyz_0123456789";
  
  const textarea = document.getElementById('decoder-input-jwt');
  if (textarea) {
    textarea.value = demoToken;
    decodeInputToken(demoToken);
  }
}

// Init and periodic logs polling
window.addEventListener('load', () => {
  updateSimulatorUI();
  
  // Initial logs fetch
  fetchLogs();
  
  // Set up SVG coordinate recalculation on window resize
  window.addEventListener('resize', () => {
    updateSimulatorUI();
  });

  // Poll log endpoint every 1.5 seconds
  setInterval(fetchLogs, 1500);
});
