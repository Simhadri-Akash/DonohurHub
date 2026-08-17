# DonorHub

DonorHub is a full-stack donation and campaign crowdfunding platform built on the MERN stack. It lets donors browse and fund verified campaigns, lets creators launch and manage their own campaigns, and gives admins tools to review, verify, and moderate activity on the platform.

## Overview

DonorHub connects donors with fundraising campaigns across categories such as education, healthcare, disaster relief, and community welfare. Creators submit campaigns for admin review before they go live, donors contribute via Razorpay-processed payments, and campaign progress updates in real time across connected clients. The platform also includes withdrawal/payout workflows for campaign creators and an admin console for oversight.

## Features

- **Authentication & authorization** — JWT-based login/registration with role-based access control for `donor`, `creator`, and `admin` roles
- **Campaign management** — creators submit campaigns; admins review and verify them before they're publicly listed
- **Donations & payments** — Razorpay order creation, payment signature verification, and webhook handling; donation records stored with status and receipt tracking
- **Real-time updates** — Socket.io powers live donation/campaign updates, dashboard stats, and admin notifications
- **File uploads** — Cloudinary integration (via Multer) for campaign images and avatars
- **Email notifications** — Nodemailer-based transactional emails (SMTP/Gmail configurable)
- **Withdrawals/payouts** — creator withdrawal requests with a separate admin approval workflow
- **Admin dashboard** — analytics, campaign moderation, user management, activity logs, and fraud-related tracking endpoints
- **Blog module** — basic content management for platform blog posts
- **API security middleware** — Helmet for security headers, `express-rate-limit` on auth/campaign/stats endpoints, `express-validator` input validation, and configurable CORS

## Tech Stack

**Backend**
- Node.js, Express.js
- MongoDB with Mongoose
- Socket.io
- JWT (`jsonwebtoken`), `bcryptjs`
- Razorpay SDK
- Cloudinary SDK, Multer
- Nodemailer
- Helmet, `express-rate-limit`, `express-validator`, `cors`, `compression`, `morgan`

**Frontend**
- React 18 (Vite)
- React Router v6
- Axios
- Socket.io-client
- Tailwind CSS
- Recharts / Nivo (charts)
- React Hook Form, React Hot Toast

## Project Structure

```
DonorHub/
├── client/                 # React (Vite) frontend
│   └── src/
│       ├── components/     # UI components (including admin/wallet subfolders)
│       ├── context/        # AuthContext, SocketContext
│       ├── pages/          # Route pages (auth, campaigns, dashboard, admin, donations, ...)
│       ├── services/       # Axios API clients
│       └── hooks/          # Custom hooks (e.g. real-time dashboard hook)
├── server/                 # Express backend
│   ├── config/              # Database connection
│   ├── middleware/          # auth, validation, security, error handling, uploads
│   ├── models/              # Mongoose schemas (User, Campaign, Donation, Withdrawal, ...)
│   ├── routes/               # API routes (auth, campaigns, donations, admin, blogs, withdrawals, webhooks)
│   ├── services/             # Razorpay, Cloudinary uploads, email
│   ├── scripts/              # One-off maintenance scripts (migrations, reconciliation)
│   ├── socket.js             # Socket.io event handlers
│   └── server.js             # Express app entry point
└── README.md
```

> Note: the repository also contains an unrelated, unused top-level Next.js scaffold (`src/app`, `next.config.ts`) that is not part of the DonorHub application.

## Running Locally

**Prerequisites:** Node.js 18+, npm, a MongoDB instance (local or Atlas)

1. **Backend**
   ```bash
   cd server
   npm install
   cp .env.example .env   # fill in MongoDB URI, JWT secret, Razorpay/Cloudinary/email keys
   npm run dev
   ```

2. **Frontend**
   ```bash
   cd client
   npm install
   # configure client/.env (VITE_API_URL, VITE_SOCKET_URL, etc.)
   npm run dev
   ```

3. **Access**
   - Frontend: http://localhost:5173
   - Backend API: http://localhost:5000
   - Health check: http://localhost:5000/api/health

Razorpay, Cloudinary, and email credentials are required for those specific features to function; the server will start without them but related endpoints will return configuration errors.

## Project Status

Core Platform Completed · UI/UX Modernization in Progress

The core donation flow, campaign verification, payments, and admin tooling are implemented and functional in development. The project has not been verified as deployed to a production environment as part of this repository.

## Background

DonorHub was built as a full-stack learning project to gain hands-on experience with the MERN stack, third-party payment/media integrations (Razorpay, Cloudinary), and real-time features (Socket.io) in the context of web development and internship-oriented skill building.

## Future Improvements

- Add an automated test suite (backend `jest`/`supertest` are present as dependencies but no tests currently exist)
- Add a root `.env.example` and consolidate the duplicate email service modules on the backend
- Expand campaign verification into a more detailed audit trail
- Support recurring donations
- Add pagination/caching for admin analytics endpoints as data volume grows
