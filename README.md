# 🌾Village_Service — Rural Complaint & e-Governance Portal

A simple, bilingual (Hindi & English) web app that helps villagers submit complaints, track progress, and read Panchayat notices—while giving the Panchayat admin a clean dashboard to manage everything.

---

## ✨ Key Features

### For Citizens
- **Bilingual (Hindi / English):** Switch languages anytime across the entire app, forms, badges, and receipts.
- **Installable App (PWA):** Add it directly to your phone's home screen. Updates happen automatically in the background without stale caches.
- **Notice Board:** View the latest Panchayat announcements with time/date tags, read-more toggle, and WhatsApp share button.
- **Easy Complaint Filing & Tracking:**
  - **Mobile Verification:** Uses Firebase Phone OTP (with an optional dev OTP mode for local testing).
  - **AI Helpers:** Speak in Hindi/Hinglish to auto-fill the form, or upload a photo (JPG/PNG/WebP up to 5 MB) so Gemini AI can write the description for you.
  - **No Duplicate Spam:** Shows similar open complaints in the same ward so citizens can simply click **+1 Support** instead of filing again.
  - **GPS Check:** Gently flags complaints based on distance from the village center (1.3 km radius).
  - **QR Receipt & Live Tracker:** Gives a `GR-XXXX` tracking ID with a QR code and tracks progress step by step (*Pending → Under Review → Scheduled → Forwarded → Resolved / Rejected*).
- **Village Directory:** Quick contact list for the Sarpanch and all 7 Ward Panch members.
- **Private Help & Support (`?`):** Bilingual floating button with 4 quick FAQs and a technical issue form. Sends an alert straight to the support email (`#HELP-XXXX`) without showing anyone's personal phone or email.

### For Admin (`/admin/dashboard`)
- **Secure Login:** JWT stored only for the current browser tab (`sessionStorage`), plus a 2FA PIN, login rate limiting, and email password reset.
- **Manage Complaints:** Filter by ward/status, sort by newest or most supported, view photos and GPS flags, update status/remarks, and auto-send bilingual Resolution/Rejection emails.
- **Analytics & PDF Reports:** Interactive 7-ward heatmap, Recharts graphs, and downloadable monthly PDF reports.
- **Manage Notices:** Create, edit, and delete public Panchayat notices.

---

## ⚙️ Tech Stack

| Part | Tools Used |
| :--- | :--- |
| **Frontend** | React 18, Vite 5, Tailwind CSS 3, React Router v6, Axios, Lucide React, React Hot Toast |
| **PWA & Extras** | `vite-plugin-pwa`, `qrcode.react`, `canvas-confetti`, `jspdf`, `html2canvas`, Recharts, Vercel Analytics |
| **Backend** | Node.js, Express 4, Mongoose 8, `express-rate-limit`, `express-validator`, CORS |
| **Database & Images** | MongoDB, Cloudinary, Multer |
| **Auth & Security** | Firebase Phone Auth (Client + Admin SDK), JWT, bcryptjs |
| **AI & Email** | Google Gemini API, Nodemailer SMTP (optional Brevo HTTP API) |

---

## 🗂️ Project Structure

```text
VILLAEGE-WEB/
├── backend/
│   ├── config/          # Database setup
│   ├── controllers/     # Complaints, AI, notices, directory, admin, support
│   ├── middleware/      # Auth, Firebase verify, rate limits, file upload, errors
│   ├── models/          # MongoDB schemas (Admin, Complaint, Directory, Notice)
│   ├── routes/          # API routes (/api/*)
│   ├── scripts/         # Seed scripts (admin & directory)
│   ├── utils/           # Tracking ID, geofence, email templates
│   └── server.js        # App entry point
├── frontend/
│   ├── public/          # App icons & static assets
│   └── src/
│       ├── api/         # Axios setup & API calls
│       ├── components/  # UI, forms, tracker, HelpModal, admin charts/heatmap
│       ├── context/     # Auth & Language contexts
│       ├── pages/       # CitizenHome, AdminLogin, AdminDashboard, Password Reset
│       ├── utils/       # Status helpers
│       ├── App.jsx
│       └── main.jsx     # PWA auto-update listener
└── vercel.json          # Build, cache headers & routing config

### 🚀 Quick Local Setup
You need: Node.js 18+, MongoDB (local or Atlas), Cloudinary account, and Firebase Phone Auth (or dev OTP mode).

1. Backend
Bash
cd backend
cp .env.example .env   # Fill in your keys
npm install
npm run seed:admin     # Optional: one-time admin seed
npm run seed:directory # Optional: one-time directory seed
npm run dev            # Runs on http://localhost:5000

2. Frontend
Bash
cd frontend
cp .env.example .env   # Fill in your keys
npm install
npm run dev            # Runs on http://localhost:3000 (proxies /api to 5000)
Production build:

Bash
npm run build --prefix frontend
🔐 Environment Variables
Backend (backend/.env)
Code snippet
PORT=5000
MONGODB_URI=mongodb://localhost:27017/gramseva
JWT_SECRET=your_super_secret_jwt_key_change_this
FRONTEND_URL=http://localhost:5173

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Email (SMTP / Optional Brevo API)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-gmail-app-password
EMAIL_FROM="ग्राम पंचायत सहरी पोर्टल <no-reply@gramseva.in>"
ADMIN_EMAIL=admin@gramseva.in
SUPPORT_ALERT_EMAIL=your-support-email@example.com
BREVO_API_KEY=your_optional_brevo_key

# Gemini AI
GEMINI_API_KEY=your_gemini_api_key_here

# Village Geofence
VILLAGE_CENTER_LAT=27.303300
VILLAGE_CENTER_LNG=76.939014
VILLAGE_RADIUS_KM=1.3

# Firebase Admin SDK
FIREBASE_PROJECT_ID=your_firebase_project_id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@your_project.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYOUR_PRIVATE_KEY_HERE\n-----END PRIVATE KEY-----\n"

# Dev OTP (keep false in production)
ALLOW_DEV_OTP=false
Frontend (frontend/.env)
VITE_API_URL

VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID

VITE_ALLOW_DEV_OTP (false in production)
