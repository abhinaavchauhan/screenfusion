# 📱 ScreenFusion

<p align="center">
  <strong>Transform multiple smartphones into one massive, seamless virtual screen.</strong>
</p>

ScreenFusion is a modernized, highly scalable web application that allows friends to merge their mobile phone screens to watch synchronized movies together as if they were staring at a single ultra-wide display.

---

## ✨ Key Features
- **Dynamic Device Merging:** Automatically adjusts grid layouts (e.g., 2x2, 1x3, 4x4) depending on how many devices connect.
- **Sub-Millisecond Synchronization:** WebSockets provide aggressive playback correction, minimizing drift and ensuring all devices play on the exact same frame.
- **Client-Side Slicing:** Zero heavy server-side video computation. Video segments are rendered gracefully through CSS coordinate translation on the client.
- **PWA Ready:** Installable as a standalone application on iOS and Android for a premium, app-like experience.
- **Premium UI:** Featuring a deep, dark "Netflix-style" aesthetic driven by sleek Framer Motion micro-animations.
- **Local & Remote File Playback:** Stream from a direct MP4/HLS URL or upload local video files on the fly.

---

## 🔥 The Coolest Part: Zero-Cost Video Slicing
The absolute **best thing** about ScreenFusion is the math behind it. Instead of forcing a backend server to encode, crop, and stream 4 different video chunks in real-time (which would cost hundreds of dollars in cloud computing), **we send the exact same video to every phone**. 

We then apply a clever CSS trick: the video scales up exponentially (e.g., `400vw` wide), and each phone uses precise coordinate mathematics to act as a "window" viewing only *its* specific geographical slice of the playing movie. The result? Completely free, infinite scalability without any server-side video processing overhead!

---

## 🏗️ Architecture & System Design

ScreenFusion operates via a decoupled architecture featuring a lightweight real-time state server and a robust React frontend.

### 1. The Real-Time Backend
Built on **Node.js, Express, and Socket.IO**. 
- **State Management:** The backend holds minimal state—it tracks the `roomId`, active connections, and the master `currentTime`. It acts as a lightweight message broker.
- **Graceful Scaling:** Included native Redis support handles horizontally scaling Socket instances. It gracefully falls back to Memory Store for local development.
- **Host vs. Client Model:** The room creator acts as the "Host" sending aggressive timestamp updates to the server. The other devices act as "Clients", aggressively listening to these Socket broadcasts and correcting their video DOM's `currentTime`.

### 2. The Client-Side Slicing Algorithm
Instead of slicing video using a computationally heavy backend (which would skyrocket server costs and latency), the magic happens entirely in the browser using CSS:
- **Grid Mathematics:** The frontend calculates a dynamic matrix string (e.g. `Math.ceil(Math.sqrt(devicesCount))`) based on active users.
- **Coordinate Translation:** ScreenFusion forces the `<video>` container to expand exactly to the grid size (e.g., for a 2x2 grid, the video becomes `200vw` wide). 
- **View Masking:** Using positional offsets (`left: -c * 100vw`, `top: -r * 100vh`) and `overflow: hidden`, each smartphone naturally masks out the rest of the web player, displaying only its designated geographic fraction of the movie constraint.

### 3. Frontend Technology Stack
- **Framework:** React 18 + Vite
- **Styling:** Tailwind CSS + Framer Motion
- **Icons:** Lucide React
- **Networking:** Socket.IO Client

---

## 🚀 Getting Started

We have configured the project to start both the backend and frontend simultaneously with a single command via `concurrently`.

### Prerequisites
- Node.js Environment (v18+ recommended)
- Devices connected to the **same internal Wi-Fi network** (for testing across physical smartphones).

### Installation & Launching

1. **Install All Dependencies:**
   Install dependencies for the root environment, frontend, and backend with one command:
   ```bash
   npm run install:all
   ```

2. **Start the Application:**
   Boot up both servers dynamically:
   ```bash
   npm run dev
   ```

3. **Access the App:**
   - **Frontend:** Available at `http://localhost:3000`
   - **Backend Socket Server:** Running gracefully on `http://localhost:4000`
   *Note: To connect mobile devices, navigate to `http://<your-ipv4-address>:3000` on your phone browser.*

---

## 📂 Project Structure

```text
/
├── backend/                  # Node.js + Express WebSocket Server
│   ├── index.js              # Primary Socket handlers and Express routing
│   └── package.json          
│
├── frontend/                 # React + Vite Client Application
│   ├── public/               # PWA Icons and manifested assets
│   ├── src/
│   │   ├── lib/              # Utility configurations (Socket connection)
│   │   ├── pages/
│   │   │   ├── Home.tsx      # Landing page, upload logic, PWA installation
│   │   │   └── Room.tsx      # Grid logic, video slicing, and Socket syncing player
│   │   └── main.tsx          # Application entry point
│   ├── index.html            # Refined for SEO and Fonts
│   └── package.json          # Vite configured to --host on port 3000
│
└── package.json              # Root config managing workspace scripts
```

---

## 🚢 Deployment Guide

If you intend to host ScreenFusion on the cloud for global usage across different networks:

**Frontend (Vercel / Netlify)**
1. Host the `frontend` directory.
2. Ensure you configure the build command to `npm run build` using the **Vite** preset.
3. Supply an environment variable: `VITE_BACKEND_URL=https://<your-remote-backend-url>` so the sockets can properly connect outbound.

**Backend (Render / Railway)**
1. Host the `backend` directory.
2. Because this relies heavily on persistent WebSocket connections, standard serverless environments (like Vercel functions) won't work well without complicated polling. We recommend deploying as a standard web service container using Render or Railway. 

---

<p align="center">
  <i>Built to push the boundaries of browser-based spatial computing.</i>
</p>
