
# GigNova — Freelancing Marketplace

**Connecting Talent with Opportunities**

GigNova is a freelancing marketplace platform designed to connect clients who need work completed with freelancers who offer their skills and services.

The platform provides a common space where clients can explore freelance services, manage projects and payments, while freelancers can discover opportunities, communicate with clients and track their earnings.

---

## Table of Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [Project Architecture](#project-architecture)
- [Project Structure](#project-structure)
- [Installation and Setup](#installation-and-setup)
- [Backend API Overview](#backend-api-overview)
- [Testing](#testing)
- [External Services](#external-services)
- [Payment Integration](#payment-integration)
- [Future Enhancements](#future-enhancements)

---

## Features

### 1. User Authentication
- User registration and login
- User session management
- Protected routes
- Separate admin authentication

### 2. Freelance Marketplace
- Browse available gigs
- Search gigs by keywords
- Filter gigs by category and skills
- Sort gig listings
- Save favourite gigs
- View gig details

### 3. Freelancer Dashboard
- Freelancer dashboard
- Project management
- Earnings overview
- Payment history

### 4. Communication System
- Client and freelancer communication
- Project-based chat
- Support chat
- Chat translation functionality

### 5. Admin Dashboard
- Separate admin login
- Admin dashboard
- User management
- Payment history monitoring
- Support conversation management

### 6. Payment Management
- Mock Payment Gateway
- Success, Failure and Pending payment simulations
- Payment transaction history
- Backend payment APIs

**Important:** The current payment implementation is simulated for demonstration and evaluation. No real money is charged or transferred. It is not a live Razorpay integration.

---

## Technology Stack

| Category | Technology |
|---|---|
| Frontend | React |
| Programming Language | JavaScript |
| Markup | HTML5 |
| Styling | CSS3 |
| Build Tool | Vite |
| Routing | React Router |
| State Management | Redux Toolkit |
| Shared State | React Context API |
| Backend | Node.js |
| Backend Framework | Express.js |
| Database | MySQL |
| API Communication | REST APIs |
| Testing | Vitest |
| Component Testing | React Testing Library |
| Version Control | Git and GitHub |

---

## Project Architecture

GigNova follows a frontend-backend architecture.

### Frontend
- React components build the user interface.
- React Router manages navigation.
- Redux Toolkit manages saved gig state.
- React Context API manages shared application data.
- Fetch API communicates with backend endpoints.

### Backend
- Node.js runs the server.
- Express.js provides REST API endpoints.
- Authentication middleware protects selected routes.
- MySQL stores application data.
- Backend APIs handle users, administration, support and payment operations.

### Database
MySQL is used for persistent application data and backend operations.

---

## Project Structure

```text
GigNova/
│
├── public/
│
├── server/
│   ├── createAdmin.js
│   ├── db.js
│   ├── index.js
│   ├── store.js
│   └── package.json
│
├── src/
│   ├── context/
│   ├── redux/
│   ├── services/
│   ├── test/
│   ├── utils/
│   │
│   ├── App.jsx
│   ├── BrowseGigs.jsx
│   ├── Login.jsx
│   ├── signup.jsx
│   ├── PaymentCenter.jsx
│   ├── FreelancerEarnings.jsx
│   ├── AdminDashboard.jsx
│   ├── AdminLogin.jsx
│   ├── AdminRoute.jsx
│   └── SupportChat.jsx
│
├── PAYMENT_SETUP.md
├── package.json
├── package-lock.json
├── vite.config.js
└── README.md
```

---

## Installation and Setup

### Prerequisites

Install the following before running the project:

- Node.js
- npm
- MySQL Server
- Git

### Step 1: Clone the Repository

```bash
git clone https://github.com/taniyatechdev/GigNovaProject.git
cd GigNovaProject
```

### Step 2: Install Frontend Dependencies

```bash
npm install
```

### Step 3: Configure the Backend

Navigate to the server directory:

```bash
cd server
npm install
```

Configure the required environment variables according to the backend database configuration in `server/db.js`.

Make sure MySQL is running and the required database is configured.

Do not upload `.env` files or secret API keys to GitHub.

### Step 4: Start the Backend

From the `server` directory:

```bash
npm run dev
```

The backend uses port 5000 by default.

### Step 5: Start the Frontend

Open another terminal and navigate to the project root.

Run:

```bash
npm run dev
```

Open the local development URL displayed by Vite.

### Backend Health Check

Visit:

```text
http://localhost:5000/api/health
```

This endpoint can be used to check backend and database connectivity.

---

## Backend API Overview

The Express backend provides REST API endpoints for the following modules:

| Module | Endpoint Examples |
|---|---|
| User Registration | `POST /api/users/register` |
| User Login | `POST /api/users/login` |
| User Session | `GET /api/users/me` |
| User Logout | `POST /api/users/logout` |
| Admin Login | `POST /api/admin/login` |
| Admin Session | `GET /api/admin/me` |
| Admin Logout | `POST /api/admin/logout` |
| Admin Users | `/api/admin/users` |
| Support Conversations | `/api/support/conversations` |
| Create Payment Order | `POST /api/payments/create-order` |
| Verify Payment | `POST /api/payments/verify` |
| Payment History | `GET /api/payments` |
| Health Check | `GET /api/health` |

---

## Testing

GigNova uses Vitest and React Testing Library for automated testing.

Run all tests:

```bash
npm run test:run
```

Run the production build:

```bash
npm run build
```

The current test suite includes tests for:

- Application routing
- Authentication flows
- Protected routes
- Login and signup
- Payment functionality
- Toast notifications
- Shared application context
- Currency formatting

**Current test result:** 65 tests passed across 10 test files.

---

## External Services

The application uses the following external services:

- **Remotive API:** Retrieves remote job suggestions.
- **MyMemory Translation API:** Supports chat message translation.
- **Google Gemini API:** Optional support-chat integration when configured.

---

## Payment Integration

GigNova currently uses a simulated Mock Payment Gateway.

Supported demonstration payment outcomes:

- Success
- Failure
- Pending

Payment history is handled through backend APIs.

For further details, refer to [PAYMENT_SETUP.md](PAYMENT_SETUP.md).

**Note:** This is not a production payment gateway and does not process real financial transactions.

---

## Future Enhancements

- Live payment gateway integration
- Advanced freelancer and client dashboards
- Improved project management
- Enhanced search and recommendation features
- Additional communication features
- Production deployment improvements

---

## GitHub Repository

[GigNova — GitHub Repository](https://github.com/taniyatechdev/GigNovaProject)

---

**GigNova — Connecting Talent with Opportunities.**
