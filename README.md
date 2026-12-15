# SafeMe: Offline Rescue

A lightweight, 100% software-only emergency communication and safety platform built with plain HTML5, CSS3, and ES6+ Vanilla JavaScript—requiring zero build tools, zero package managers, and zero backend dependencies.

## Features

- **Public Landing Page (`index.html`)**:
  - Custom SVG signal-shield branding and responsive navigation (`360px` mobile to desktop).
  - **Interactive SafeMe Offline Rescue Simulator**:
    - Collective victim count selector (`1 Person`, `2–5 People`, `6–15 People`)
    - Real browser GPS coordinate lock with automatic fallback coordinates if denied or unavailable
    - One-tap SOS status trigger (`Need Evacuation`, `Need Medicine/Water`, `I Am Safe`)
    - Real ISO/IEC 18004 scannable QR code generator on `<canvas>` for offline courier relay
    - Real `3200 Hz` Web Audio API **Rubble Whistle** rescue beacon
    - Direct SOS packet saving into versioned `localStorage`
  - **Scroll-Responsive 3D Mesh Network (`js/motion.js`)**:
    - Powered by Three.js (`r170` via single CDN `<script>` tag) with WebGPU preference where supported and automatic WebGL fallback.
    - Respects `prefers-reduced-motion` and pauses rendering when the browser tab is hidden.
  - **Dynamic Solutions & Microblog**: Seeded and persisted in `localStorage` with interactive detail modals.
- **Command Admin Dashboard (`admin.html`)**:
  - Demonstration-mode login (`admin@safeme.demo` / `safeme2026`) with a prominent security notice.
  - Live Incoming SOS Packet Monitor with triage (`Active` / `Resolved`), delete, clear queue, and cross-tab sync.
  - Full CRUD for **Products & SDK Tiers** and **Safety Updates Microblog**.
  - **Reset Demo Data** button to restore defaults.

## Project Structure

```text
safeme-offline-rescue/
├── index.html
├── admin.html
├── vercel.json
├── netlify.toml
├── .nojekyll
├── README.md
├── css/
│   └── style.css
└── js/
    ├── storage.js
    ├── motion.js
    ├── sos-simulator.js
    ├── app.js
    └── admin.js
```

## Run Locally

### Option 1: Open Directly in a Browser
Double-click `index.html` (or open it via `File -> Open File...` in Chrome, Edge, Firefox, or Safari). All scripts use relative paths and classic script loading so everything works immediately without CORS issues or build steps.

### Option 2: Local Static Server (Recommended for Testing Geolocation)
Many browsers restrict `navigator.geolocation` on `file://` URLs and allow it on `http://localhost`:

```bash
# Python 3
python -m http.server 8080

# OR Node.js (one-off)
npx serve .
```

Then visit `http://localhost:8080` and `http://localhost:8080/admin.html`.

## Deployment Instructions

### 1. Vercel
1. Install or log in to Vercel (dashboard or CLI).
2. Import the repository or upload the project folder.
3. Keep **Framework Preset** as `Other` and leave **Build Command** and **Output Directory** empty (Vercel reads `vercel.json`, which enables `"cleanUrls": true` with zero build step).
4. Click **Deploy**.

### 2. Netlify
1. Log in to Netlify and choose **Add new site -> Deploy manually** (drag and drop the extracted folder) or **Import an existing project** from Git.
2. Netlify reads `netlify.toml` automatically (`publish = "."`, no build command) and applies the configured security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`).
3. Click **Deploy site**.

### 3. GitHub Pages
1. Push all files (including `.nojekyll` and relative `./` asset paths) to your GitHub repository.
2. Open your repository on GitHub and go to **Settings -> Pages**.
3. Under **Build and deployment -> Source**, select **Deploy from a branch**.
4. Choose your branch (e.g., `main`) and folder **`/ (root)`**, then click **Save**.
5. Wait 1–2 minutes for GitHub Pages to publish at `https://<username>.github.io/<repo>/`.
