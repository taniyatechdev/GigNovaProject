# GigNova — Payment Integration

## Current Implementation

GigNova currently uses a simulated Mock Payment Gateway for demonstration and evaluation.

- Frontend: React Payment Center (`src/PaymentCenter.jsx`)
- Backend: Express (`server/index.js`)
- Database: MySQL connection
- Payment modes: Success, Failure and Pending simulation
- Payment history: Backend API

## Start the Backend

From the project root:

    cd server
    npm install
    npm run dev

## Start the Frontend

Open another terminal in the project root:

    npm install
    npm run dev

## Health Check

Open http://localhost:5000/api/health.

The current development response reports the payment provider as mock and mode as simulation.

## Important Limitations

- This is a simulated payment gateway, not a live Razorpay integration.
- No real money is charged or transferred.
- Do not use this implementation for production payments.
- Real payment processing requires secure provider-side verification, authentication and ownership validation.
