# Office Resource, Inventory & Purchase Management Portal

Production-ready internal **Office Resource, Inventory, Purchase & Expense Management Portal** built with **Next.js 16 (App Router)**, **TypeScript (strict)**, **Tailwind CSS**, **shadcn/ui**, **MongoDB Atlas (Mongoose)**, **NextAuth (Auth.js)**, **Ably**, **Cloudinary**, **Inngest**, **ExcelJS**, and **PDFKit**.

> **Scope:** Focused strictly on internal office product requests, procurement, GST purchase tracking, private invoice archiving, inventory & batch expiry, IT asset & warranty management, and management reporting.

---

## 1. User Roles & Account Structure

| Role | Initial Count | Portal Route | Access Scope |
| --- | --- | --- | --- |
| **Super Admin (MD)** | 3 (`md1`–`md3`) | `/md/dashboard` | Organization-wide view-only access across all dashboards/records + authorized PDF/Excel report downloads + ability to create Employee profiles. All other mutating APIs (`PUT`, `PATCH`, `DELETE`, approvals, purchases, inventory, settings) are rejected server-side with `403`. |
| **Admin** | 5 (`admin1`–`admin5`) | `/admin/dashboard` | Full operational control (Employee profiles, Catalogue, Approvals, Purchases, Vendors, Private Invoices, Inventory, Assets, Warranties, Reports). Cannot create/modify Admins or MDs and cannot delete financial history. |
| **Employee** | 37 (`emp1`–`emp37`) | `/employee/dashboard` | Browse catalogue availability, submit/track/cancel own requests, view own assigned assets & notifications. Isolated from other employees' requests and all financial/vendor data. |

---

## 2. Tech Stack

- **Frontend:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Lucide React, Recharts, TanStack Table v9, React Hook Form, Zod
- **Backend & Security:** Next.js Route Handlers, Mongoose ODM (22 collections), NextAuth v4 JWT sessions, Argon2id password hashing, HTTP-only cookies, rate limiting, account lockout (5 attempts / 30 min), RBAC + PBAC enforcement, append-only AuditLog
- **Database:** MongoDB Atlas (Replica Set for multi-document ACID transactions)
- **Real-Time:** Ably (server `Ably.Rest` + `/api/realtime/auth` capability-scoped tokens)
- **Background Jobs:** Inngest (`/api/inngest` serving daily expiry checks, warranty reminders, low-stock alerts, and scheduled monthly MD reports with deduplication)
- **File Storage:** Private Cloudinary authenticated storage (with private MongoDB-backed dev fallback) served strictly through `/api/invoices/[id]/file`
- **Reports:** ExcelJS (`.xlsx`) and PDFKit (`.pdf`)

---

## 3. Local Setup

1. **Install dependencies:**
   ```bash
   npm install --legacy-peer-deps
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and set:
   - `NEXTAUTH_SECRET` (random 32+ char string)
   - `NEXTAUTH_URL` (`http://localhost:3000`)
   - `MONGODB_URI` (MongoDB Atlas connection string with replica set enabled; ensure your current IP is whitelisted in **Atlas → Network Access**)
   - `ABLY_KEY`, `CLOUDINARY_*`, `INNGEST_*` (optional in local dev; portal degrades gracefully if omitted)
   - `SEED_INITIAL_PASSWORD` (set a strong initial password before running seed)

3. **Seed initial organization data (45 users, 7 departments, categories, products, opening stock):**
   ```bash
   npm run seed
   ```
   > Never hardcode production passwords in source control. Pass `SEED_INITIAL_PASSWORD` via environment or `--password=...` at runtime, and require users to change temporary passwords after first sign-in.

4. **Run development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000/login](http://localhost:3000/login).

---

## 4. Verification & Testing

- **Typecheck:** `npm run typecheck`
- **Lint:** `npm run lint`
- **Unit & Integration Tests (Vitest + MongoMemoryReplSet):** `npm test`
- **Production Build:** `npm run build`
- **Playwright E2E Tests:** `npm run test:e2e`

---

## 5. External Services & Deployment (Vercel)

1. **MongoDB Atlas:** Create an M0/M10+ replica-set cluster, add your Vercel / deployment IPs in Network Access, and enable automated cloud backups.
2. **Ably:** Create an Ably app, set `ABLY_KEY` in Vercel environment variables. Channel access is enforced by `/api/realtime/auth` (`md:updates`, `admin:updates`, `user:<id>`).
3. **Cloudinary:** Enable authenticated delivery and configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. Private invoices are streamed only after server-side RBAC checks at `/api/invoices/[id]/file`.
4. **Inngest:** Register `/api/inngest` in the Inngest dashboard after deploying to Vercel to run daily cron jobs (`0 7 * * *`, `0 8 * * *`, `0 9 * * *`, `0 6 1 * *`).
5. **CI/CD:** `.github/workflows/ci.yml` runs `typecheck`, `lint`, `npm test`, and `npm run build` on push and pull requests.
"# office-resource-portal" 
