# SSO Interactive Playground & OIDC Sandbox

An interactive, visual Single Sign-On (SSO) playground and multi-server sandbox built using **Node.js, Express, and RS256 Asymmetric Cryptography**.

This project is designed to explain the mechanics of **OpenID Connect (OIDC) / OAuth 2.0 Authorization Code Flow** and **Single Logout (SLO)** through both a visual simulation board and a real, runnable multi-server setup.

---

## 🚀 Key Features

* **Visual OIDC Simulator (Port 3000)**: A step-by-step graphical flow tracker showing how browser cookies, authorization codes, and JWT tokens move between the Browser, the Client Apps, and the Identity Provider.
* **Real Multi-Server Architecture**: Runs 4 separate servers concurrently on different local ports to demonstrate real-world domain/port isolation.
* **RS256 Signature Verification**: The Identity Provider (IdP) generates a 2048-bit RSA key pair on boot. Client apps fetch public keys dynamically via a `/certs` endpoint to verify JWTs offline.
* **Single Logout (SLO)**: Demonstrates how logging out of one client application invalidates the central cookie, cascading logout states across all active apps.
* **JWT Token Inspector**: Decodes OIDC ID tokens into Header, Payload, and Signature with color-coding to explain token structures.

---

## 🛠️ Port Mapping & Directory Layout

When launched, the sandbox starts four server processes:

| Port | Component | Purpose |
|---|---|---|
| **3000** | **Developer Console** | The centralized dashboard, visual simulator, and log stream aggregator. |
| **4000** | **Identity Provider (IdP)** | The central authentication server (OIDC Issuer). |
| **4001** | **Client App A** | Independent project planning portal (OIDC Client). |
| **4002** | **Client App B** | Independent HR analytics portal (OIDC Client). |

---

## 💻 Getting Started

### Prerequisites
* **Node.js** (v18.0.0 or higher)

### Setup & Run
1. Clone the repository and install the dependencies:
   ```bash
   npm install
   ```

2. Start all sandbox servers concurrently:
   ```bash
   npm start
   ```

3. Open your browser and navigate to the Developer Console:
   **[http://localhost:3000](http://localhost:3000)**

---

## 🔑 Test Credentials
When challenged by the central Login screen (port 4000), use the following pre-configured credentials:
* **Username**: `admin`
* **Password**: `password123`

---

## 📖 The 10-Step SSO Lifecycle (Authorization Code Flow)

1. **Visit Client App A**: Browser requests App A page. App A checks for local session cookie (`app_a_session`). None is found.
2. **Redirect to IdP**: App A redirects the browser to the central IdP auth endpoint (`/auth`) with query parameters identifying Client ID, Redirect URI, and a CSRF State.
3. **Login Challenge**: The IdP checks for its central session cookie. None is found, so it prompts the user for credentials.
4. **Auth Code Issued**: Upon verification, the IdP sets a central session cookie (`sso_session_id`) in the browser, generates a one-time Authorization Code, and redirects back to App A's callback URL.
5. **Back-Channel Exchange**: App A receives the code and requests tokens from the IdP (`/token`) using a secure server-to-server POST call (passing its Client Secret). The browser never sees this exchange.
6. **Local Session Created**: App A verifies the JWT token signature using the IdP's public certificate, sets a local `app_a_session` cookie, and logs the user in.
7. **Visit Client App B**: The user opens App B. App B checks for a local session cookie. Since local cookies are isolated, it is missing. App B redirects the browser to the IdP.
8. **SSO Hit!**: The browser hits the IdP. Because the browser has the active central cookie (`sso_session_id`), the IdP recognizes the user immediately and skips the login screen, redirecting straight back to App B callback with a code.
9. **App B Logged In**: App B exchanges the code back-channel, verifies the token, and creates a local `app_b_session` cookie. The user logs in instantly without entering a password twice.
10. **Single Logout**: Logging out of App A clears the local App A cookie and calls the IdP `/logout` endpoint to clear the central session cookie. Reloading App B forces it to re-authenticate, logging the user out globally.

---

## 🔒 Security Concepts Demonstrated
* **Front-Channel vs Back-Channel Isolation**: Keeps client secrets and JWT tokens off the browser during code exchange.
* **Asymmetric Key Cryptography**: Utilizes RSA private-signing/public-verification to keep signing keys secure.
* **CSRF Mitigation**: Mitigates redirect hijacking using state tokens.
* **One-Time Codes**: Destroys codes immediately on verification to block replay attacks.
