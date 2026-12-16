# CarEase — Multi-Role Car Rental Management System (India)

A full-stack, database-driven car rental management platform built with **Node.js**, **Express.js**, **MongoDB (Mongoose)**, **JWT (HTTP-only cookies)**, **bcrypt**, and vanilla **HTML/CSS/JavaScript**.

## Roles & Portals
- **ADMIN** (`/admin`) — Full system overview, user management (activate/deactivate/create accounts), branch manager & driver oversight, fleet management, reservation monitoring, and analytics.
- **MANAGER** (`/manager`) — Branch-scoped dashboard, fleet CRUD, reservation approval/rejection & driver assignment, customer & driver management, feedback responses, and live reports/CSV export.
- **CUSTOMER** (`/customer`) — Browse & filter Indian vehicles, itemized INR pricing calculator, reserve with self-drive or driver-assisted option, cancel eligible bookings, submit trip ratings/feedback, and edit profile.
- **DRIVER** (`/driver`) — Assigned trips dashboard, live trip status workflow (`ASSIGNED`, `ACCEPTED`, `ON_THE_WAY`, `TRIP_STARTED`, `TRIP_COMPLETED`, `CANCELLED`), assigned vehicle details, earnings summary, and driver profile.

## Project Structure
```text
CAS_FINAL/
├── .env.example
├── README.md
├── backend/
│   ├── config/          # Environment & MongoDB connection (carease_db)
│   ├── controllers/     # Auth, Admin, Cars, Reservations, Drivers, Customers, Payments, Feedback, Reports
│   ├── middleware/      # JWT auth, RBAC, portal access gate, validation, error handler
│   ├── models/          # User, Car, Reservation, Driver, Payment, Feedback, Trip
│   ├── routes/          # Express REST API routes
│   ├── seed/            # Fictional Indian demo data seed script
│   ├── services/        # Atomic reservation & workflow sync services
│   ├── utils/           # Error, lookup, pricing, asyncHandler helpers
│   ├── package.json
│   └── server.js
└── frontend/
    ├── login.html       # Unified 4-role login & customer registration
    ├── shared/api.js    # Shared fetch & INR/date utilities
    ├── admin/           # Admin Console
    ├── manager/         # Manager Portal
    ├── customer/        # Customer Portal
    └── driver/          # Driver Portal
```

## Local Setup & Run Instructions

1. **Prerequisites**
   - Node.js v18+
   - MongoDB running locally on `mongodb://127.0.0.1:27017`

2. **Configure Environment**
   Copy `.env.example` to `.env` in the repository root and update `JWT_SECRET` if desired:
   ```bash
   PORT=5000
   NODE_ENV=development
   MONGO_URI=mongodb://127.0.0.1:27017/carease_db
   JWT_SECRET=your_secure_secret
   JWT_EXPIRES_IN=24h
   COOKIE_NAME=carease_token
   ```

3. **Install Dependencies**
   ```bash
   cd backend
   npm install
   ```

4. **Seed MongoDB (`carease_db`) with Fictional Indian Demo Data**
   ```bash
   npm run seed
   ```
   Seeds 1 Admin, 3 Managers, 10 Customers, 5 Drivers, 22 Indian vehicles, 26 reservations, trips, payments, and feedback.

5. **Start the Server**
   ```bash
   npm start
   ```
   Open `http://127.0.0.1:5000` in your browser.

## Demo Login Credentials (Development & Testing Only)
| Role | Email | Password | Portal |
|---|---|---|---|
| **ADMIN** | `admin@carease.in` | `Admin@123` | `/admin` |
| **MANAGER** | `manager@carease.in` | `Manager@123` | `/manager` |
| **CUSTOMER** | `customer@carease.in` | `Customer@123` | `/customer` |
| **DRIVER** | `driver@carease.in` | `Driver@123` | `/driver` |

Use the **Auto-fill Demo Credentials** button on the login page to fill credentials for the selected role.

## Key REST API Endpoints
- `POST /api/auth/register` | `POST /api/auth/login` | `POST /api/auth/logout` | `GET /api/auth/me` | `PUT /api/auth/me`
- `GET /api/admin/dashboard` | `GET /api/admin/users` | `POST /api/admin/users` | `PATCH /api/admin/users/:id/status` | `GET /api/admin/managers` | `GET /api/admin/drivers`
- `GET /api/cars` | `POST /api/cars` | `GET /api/cars/:id` | `PUT /api/cars/:id` | `DELETE /api/cars/:id`
- `GET /api/reservations` | `POST /api/reservations` | `GET /api/reservations/:id` | `PUT /api/reservations/:id`
- `GET /api/drivers` | `GET /api/drivers/:id/trips` | `PATCH /api/drivers/:id/availability` | `PATCH /api/drivers/trips/:tripId/status`
- `GET /api/customers` | `POST /api/customers` | `PUT /api/customers/:id`
- `GET /api/payments` | `PATCH /api/payments/:id`
- `GET /api/feedback` | `POST /api/feedback` | `PUT /api/feedback/:id/respond`
- `GET /api/reports`

> **Note:** Protected routes authenticate via the `carease_token` HTTP-only cookie and enforce role-based access control.
