# CarePulse Hospital System

Full-stack **Hospital Management, Online Consultation & Pharmacy Ordering System** with role-based authentication and dedicated portals for **Patients**, **Doctors**, and **Admins**.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Lucide Icons, jsPDF + jspdf-autotable (client-side PDF generation), CSS with `@media print` for clean physical printouts.
- **Backend:** Node.js, Express 5, TypeScript, JWT (`jsonwebtoken`), password hashing (`bcryptjs`).
- **Database:** Built-in SQLite (`node:sqlite` `DatabaseSync`) with foreign keys, transactions, and automatic idempotent seeding.

## Project Structure

```text
carepulse-hospital-system/
├── package.json                 # Root workspace scripts (dev, build, start, seed, test)
├── server/
│   └── src/
│       ├── app.ts               # Express app, middleware & production SPA serving
│       ├── index.ts             # Server entry point (port 4000)
│       ├── db/
│       │   ├── connection.ts    # node:sqlite connection & pragmas
│       │   ├── schema.ts        # Relational SQLite schema (12 tables)
│       │   ├── queries.ts       # Shared clinical, pharmacy & admission queries
│       │   └── seed.ts          # Realistic sample data for all roles & workflows
│       ├── middleware/
│       │   ├── auth.ts          # JWT auth & strict requireRole() RBAC guard
│       │   └── error.ts         # Centralized error handling
│       └── routes/
│           ├── auth.ts          # Login, Patient Registration, Current User
│           ├── patients.ts      # Profile, consultations, booking, orders, receipts
│           ├── doctors.ts       # Queue, patient records, diagnosis/notes, prescriptions
│           ├── pharmacy.ts      # Medicine catalog, order checkout & receipt generation
│           └── admin.ts         # Ward/room/bed allotment, discharge, staff & oversight
└── client/
    └── src/
        ├── api/client.ts        # Typed fetch client with Bearer JWT
        ├── components/          # Navbar, ConfirmDialog, PrescriptionDoc, ReceiptDoc
        ├── context/             # AuthContext & accessible ToastContext
        ├── pages/               # AuthPage, PatientDashboard, DoctorDashboard, AdminDashboard
        └── utils/               # Currency/date formatting & jsPDF generators
```

## Quick Start

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
2. **Initialize & seed database (optional — server auto-seeds on first start):**
   ```bash
   npm run seed
   ```
3. **Run in development mode (API on `:4000`, Vite UI on `:5173`):**
   ```bash
   npm run dev
   ```
4. **Run tests & typechecks:**
   ```bash
   npm test
   ```
5. **Production build & start:**
   ```bash
   npm run build
   npm start
   ```

## Seeded Demo Credentials

| Role | Email | Password | Highlights |
| :--- | :--- | :--- | :--- |
| **Patient** | `patient@carepulse.org` | `Patient@123` | Aarav Sharma (`CP-PAT-1001`), admitted in Cardiology ICU `ICU-101/B1`, completed + upcoming consultations, ready-to-buy Rx & past receipt |
| **Doctor** | `dr.meera@carepulse.org` | `Doctor@123` | Dr. Meera Nair (Cardiology), scheduled & completed patient queue, inpatient visibility, diagnosis & Rx upload |
| **Admin** | `admin@carepulse.org` | `Admin@123` | Vikramaditya Rao, Ward/Room/Bed allotment dashboard, discharge controls, staff & pharmacy oversight |

## Core Capabilities
- **Authentication & RBAC:** JWT-secured endpoints enforcing strict role boundaries (`patient`, `doctor`, `admin`) plus self-service patient registration.
- **Patient Portal:** Full profile & emergency contacts, active ward/bed admission status, upcoming/past consultations, PDF download & `@media print` prescription printing, and connected pharmacy checkout (UPI, Card, Net Banking) with itemized receipt generation.
- **Doctor Portal:** Assigned/visiting patient queue, full patient medical history & allergy alerts, inpatient room/bed visibility, clinical diagnosis/notes editor, and direct medicine prescribing linked to pharmacy stock.
- **Admin Portal:** Ward/room/bed occupancy dashboard (`Available` / `Occupied` / `Maintenance`), bed allotment to outpatients, confirmation-guarded patient discharge, doctor onboarding, and system-wide consultation & pharmacy receipt oversight.

> **Payment demo:** Checkout validates the selected UPI, masked-card, or net-banking details and records a local demo transaction and receipt. It does not connect to a payment provider or charge real accounts.
