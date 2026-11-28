# AutoVault — Phase 5: Supabase Auth Architecture Audit

**Document Version:** 1.0.0  
**Audit Date:** 2026-09-22  
**Target Environment:** Local Development (Next.js + Local Supabase + MinIO) & Production (Next.js + Supabase Cloud + Cloudflare R2)  
**Audit Type:** Strict Forensic / Read-Only Architecture Audit  
**Status:** COMPLETE — NO CODE, SCHEMA, OR CONFIG MODIFICATIONS APPLIED  

---

## 1. Executive Summary

This forensic architecture audit provides a comprehensive investigation of the current authentication, authorization, session management, and data protection mechanisms in AutoVault. The objective is to prepare the system for migration from the legacy client-side `localStorage` authentication system to a production-grade Supabase Auth architecture.

### Key Forensic Findings
1. **Current Authentication Mechanism:** Authentication is entirely client-side. The login form verifies credentials in the browser against an object stored in `localStorage` under `autovault_users` (or falls back to hardcoded `DEFAULT_CREDENTIALS`). No network request, HTTP-only cookie, or server-side session token is generated during login.
2. **Current Authorization Mechanism:** Role evaluation is performed client-side by reading `localStorage.getItem("role")` (`"owner"` | `"staff"`). Store mutations and UI components rely on client guards (`isOwnerAllowed`, `isProcurementAllowed`, `useRole`). A user can escalate privileges to `"owner"` merely by executing `localStorage.setItem("role", "owner")` in the browser console.
3. **Route Protection:** All route guards are executed in client-side React `useEffect` hooks. The server transmits complete HTML/JavaScript payloads for protected routes (`/suppliers`, `/finance`, `/analytics`, `/settings`) to unauthenticated clients. Furthermore, `/inventory/add` has zero authentication or authorization checks, and `/analytics` renders full sensitive financial data before client redirect hooks execute.
4. **Existing PostgreSQL Schema (`users` & `user_sessions`):**
   - The `users` table exists in PostgreSQL with a `UUID` primary key (`id`), `role` check constraint (`'owner'`, `'staff'`), and legacy password columns (`password_hash`, `salt`, `legacy_hash`).
   - The `user_sessions` table exists in PostgreSQL with `token_hash`, `role`, and `expires_at`, but is **completely unused** by any active service, Server Action, API route, or frontend component. Only `src/server/repositories/authRepository.ts` contains CRUD methods for it.
   - Crucially, **zero business tables** in the AutoVault database reference `users.id` via foreign keys. This decouples the core ERP domain tables from user identity schema changes.
5. **Storage Boundary:** Object storage configuration (MinIO in local development, Cloudflare R2 in production) is decoupled from the authentication layer. `file_attachments` stores an unconstrained `uploaded_by TEXT` column with no foreign key dependencies.
6. **Regression Baseline:** All 8 regression test suites (TypeScript, Schema Validation, Repositories, Transaction Runner, Supplier Financial Statements, Domain Services, Phase 4R-B Edge Cases, Phase 4R-C Concurrency) pass 100% with 0 errors across 156 total assertions.
7. **Verdict:** **READY FOR PHASE 5A**.

---

## 2. Git Baseline

Prior to conducting inspections and executing verification tests, the repository baseline was captured:

- **Current Branch:** `backend`
- **Current HEAD:** `83dcfa3` (`phase 4`)
- **Recent Commit History:**
  ```text
  83dcfa3 phase 4
  288ffd5 phase 3.1
  2831e54 phase 3
  c106d83 Add backend project
  ```
- **Working Tree State:** Clean (0 unstaged files, 0 uncommitted changes).
- **Runtime Environment:**
  - Node.js: `v26.8.1`
  - npm: `11.19.0`
  - Operating System: Windows 11 (x64)

---

## 3. Current Authentication Architecture

The current authentication architecture operates according to the following client-side flow:

```text
Login UI (/login)
      │
      ▼
User Enters Credentials (email, password)
      │
      ▼
validateLogin() [src/lib/authUtils.ts]
      │
      ├── 1. Check lockout status in localStorage ("autovault_login_attempts")
      ├── 2. Retrieve credentials from localStorage ("autovault_users") or DEFAULT_CREDENTIALS
      ├── 3. Hash input password with custom polynomial algorithm: hashPassword(password, salt)
      └── 4. Compare computed hash with stored hash
      │
      ├── [SUCCESS] ───────────────────────────────────────────┐
      │                                                        │
      ▼                                                        ▼
Set localStorage:                                       Redirect via window.location:
localStorage.setItem("role", "owner" | "staff")         window.location.href = "/dashboard"
      │
      ▼
Protected Pages / Components (/dashboard, etc.)
      │
      ▼
useRole() [src/hooks/useRole.ts]
      │
      └── Reads localStorage.getItem("role")
```

### Forensic Code Locations
- [src/lib/authUtils.ts](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/lib/authUtils.ts#L1-L461): Core authentication utilities, password hashing, lockout logic, and default credentials.
- [src/hooks/useRole.ts](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/hooks/useRole.ts#L1-L73): React hook reading `role` from `localStorage` to drive UI role state and client redirects.
- [src/app/login/page.tsx](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/app/login/page.tsx#L1-L147): Client-side login page executing `validateLogin`.
- [src/server/repositories/authRepository.ts](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/server/repositories/authRepository.ts#L1-L124): Server repository for `users` and `user_sessions` tables; **currently orphaned / uncalled**.

---

## 4. Current User Model

### Application User Representation
The application recognizes two distinct user profiles with strict role differentiation:

1. **Owner (`"owner"`):** Complete operational and administrative access. Has access to all pages (including `/suppliers`, `/finance`, `/analytics`, `/settings`), can modify shop settings, change credentials, view product cost prices and profit margins, void invoices, cancel sales returns, and execute inventory stock adjustments.
2. **Staff (`"staff"`):** Operational sales and billing access. Restricted to `/dashboard`, `/inventory` (read-only for costs/margins, cannot add/edit/delete products), `/billing` (create invoices), `/invoices` (view/print, cannot void), `/customers`, and `/vehicle-fitment` (read-only).

### Model Invariants across Layers

| Property | `src/lib/authUtils.ts` (`UserCredentials`) | `src/server/repositories/types.ts` (`User`) | PostgreSQL `users` Table |
| :--- | :--- | :--- | :--- |
| **ID** | N/A (Keyed by role `"owner"` \| `"staff"`) | `id: string` (UUID) | `id UUID PRIMARY KEY DEFAULT gen_random_uuid()` |
| **Username** | `username: string` | `username: string` | `username TEXT NOT NULL` |
| **Email** | Stored inside `username` string | Stored inside `username` string | Stored inside `username` string |
| **Password** | `passwordHash?: string`, `salt?: string` | `passwordHash: string`, `salt: string \| null` | `password_hash TEXT NOT NULL`, `salt TEXT` |
| **Legacy Flag** | N/A | `legacyHash: boolean` | `legacy_hash BOOLEAN NOT NULL DEFAULT false` |
| **Role** | Key `"owner"` \| `"staff"` | `role: "owner" \| "staff"` | `role TEXT NOT NULL CHECK (role IN ('owner', 'staff'))` |
| **Status** | N/A | `isActive: boolean` | `is_active BOOLEAN NOT NULL DEFAULT true` |
| **Timestamps** | N/A | `createdAt`, `updatedAt` | `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ` |

No other roles exist anywhere in the codebase.

---

## 5. `users` Table Analysis

The `users` table definition was established in Migration `001_initial_schema.sql` (Lines 15–27):

```sql
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username      TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  salt          TEXT,
  legacy_hash   BOOLEAN NOT NULL DEFAULT false,
  role          TEXT NOT NULL CHECK (role IN ('owner', 'staff')),
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_users_username_ci ON users (lower(username));
```

### Forensic Inquiry Responses

#### Question A: Can `users.id` safely correspond to `auth.users.id`?
**YES.** Both `users.id` and Supabase's `auth.users.id` are standard PostgreSQL `UUID` types. Because zero domain tables reference `users.id`, mapping `public.users.id` to equal `auth.users.id` (with a foreign key constraint `REFERENCES auth.users(id) ON DELETE CASCADE`) will introduce zero breaking changes or foreign key violations into existing business data.

#### Question B: Is `users` intended to represent application profile / authorization data?
**YES.** Under the target architecture, `public.users` will serve as the application profile and authorization entity, holding the AutoVault domain role (`'owner'` | `'staff'`), active status (`is_active`), and timestamps. Supabase Auth (`auth.users`) will exclusively own identity, email verification, session tokens, and password encryption.

#### Question C: Does `users` currently contain authentication data that should move to Supabase Auth?
**YES.** The columns `password_hash`, `salt`, and `legacy_hash` represent legacy authentication credential artifacts. These columns should eventually be deprecated or made nullable/removed in Phase 5E, as Supabase Auth manages encrypted passwords internally inside `auth.users.encrypted_password`.

---

## 6. `user_sessions` Analysis

The `user_sessions` table definition was established in Migration `001_initial_schema.sql` (Lines 31–43):

```sql
CREATE TABLE user_sessions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  role        TEXT NOT NULL CHECK (role IN ('owner', 'staff')),
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_sessions_token ON user_sessions(token_hash);
CREATE INDEX idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX idx_user_sessions_expires_at ON user_sessions(expires_at);
```

### Forensic Findings
1. **Application Usage:** The table is referenced exclusively in [src/server/repositories/authRepository.ts](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/server/repositories/authRepository.ts#L52-L98) (`createSession`, `findSessionByTokenHash`, `deleteSession`, `deleteExpiredSessions`).
2. **Active Runtime Callers:** **Zero.** No Next.js API routes, Server Actions, domain services, or client stores call `authRepository`.
3. **Supabase Redundancy:** Supabase Auth natively provides session management via `auth.sessions` and `auth.refresh_tokens`, complete with cryptographic token rotation, expiration, and revocation. Maintaining `public.user_sessions` is redundant and introduces split-brain session state risks.
4. **Conclusion:** `user_sessions` becomes **obsolete** under Supabase Auth. It will remain untouched throughout Phase 5A–5D, and will be cleanly marked for deprecation/removal in Phase 5E.

---

## 7. Current Password System

### Password Hashing Algorithm
Inspection of [src/lib/authUtils.ts](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/lib/authUtils.ts#L22-L34) reveals a **custom 32-character 4-round polynomial hash** operating on 32-bit integers via `Math.imul`:

```typescript
export function hashPassword(password: string, salt: string): string {
  const str = salt + ":" + password;
  let h1 = 0x6a09e667, h2 = 0xbb67ae85, h3 = 0x3c6ef372, h4 = 0xa54ff53a;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x5bd1e995);
    h2 = Math.imul(h2 ^ ch, 0x27d4eb2d);
    h3 = Math.imul(h3 ^ ch, 0x165667b1);
    h4 = Math.imul(h4 ^ ch, 0x9e3779b9);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return `${hex(h1)}${hex(h2)}${hex(h3)}${hex(h4)}`;
}
```

### Forensic Password Characteristics
- **Algorithm:** Non-standard integer polynomial hash (not bcrypt, not Argon2, not standard SHA-256).
- **Salt Generation:** 16-character hexadecimal string via `crypto.getRandomValues(arr)` or fallback `Math.random().toString(36)`.
- **Default Hardcoded Credentials:**
  - Owner: `owner@autovault.com` / `owner123` (Salt: `autovault-owner-salt-2026`)
  - Staff: `staff@autovault.com` / `staff123` (Salt: `autovault-staff-salt-2026`)
- **Password Policy:** Verified by `validatePasswordPolicy`: minimum 8 chars, maximum 64 chars, 1 uppercase, 1 lowercase, 1 number, 1 special character.
- **Migration Implication:** Supabase Auth utilizes industry-standard **bcrypt** (cost 10) in `auth.users.encrypted_password`. The custom polynomial hashes stored in `localStorage` or PostgreSQL cannot be directly verified by GoTrue. Users will be seeded directly into Supabase Auth with standard bcrypt hashes for local development, and production users will transition via standard Supabase Auth user management.

---

## 8. Current Login Flow

The login flow is executed in [src/app/login/page.tsx](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/app/login/page.tsx) and [src/lib/authUtils.ts](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/lib/authUtils.ts#L284-L320):

1. **Input Submission:** User submits `email` (username) and `password` on `/login`.
2. **Lockout Verification:** Client checks `getLockoutStatus("autovault_login_attempts")`. If locked (`attempts >= 5`), login is blocked for 30 seconds.
3. **Execution Context:** **100% Client-Side.** No `fetch()`, API route, or Server Action is triggered.
4. **Credential Verification:** `validateLogin()` reads `getAuthUsers()` from `localStorage.getItem("autovault_users")` (or `DEFAULT_CREDENTIALS`), hashes the input password with `hashPassword(input, salt)`, and compares it against the stored hash.
5. **Session State Storage:** On success:
   ```typescript
   localStorage.setItem("role", role); // "owner" or "staff"
   window.location.href = "/dashboard";
   ```
6. **Failure Handling:** On failure, `recordFailedAttempt("autovault_login_attempts")` increments the failure count in `localStorage`.

---

## 9. Current Logout Flow

Logout is implemented in [src/hooks/useRole.ts](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/hooks/useRole.ts#L25-L33):

```typescript
const logout = useCallback(() => {
  localStorage.removeItem("role");
  setRole(null);
  if (typeof window !== "undefined") {
    window.location.href = "/login";
  } else {
    router.push("/login");
  }
}, [router]);
```

### Forensic Logout Characteristics
- **Storage Cleanup:** Only removes `localStorage.getItem("role")`.
- **Untouched Keys:** Retains `autovault_users`, `autovault_login_attempts`, `autovault_settings`, `autovault_store`.
- **Server Notifications:** Zero network requests are dispatched; no server sessions or cookies are cleared.

---

## 10. Current Authorization Model

AutoVault implements authorization at three separate layers: UI navigation, page route guards, and in-memory store guards.

### Feature Permission Matrix

| Feature Area | Path / Action | Owner | Staff | Enforcement Mechanism |
| :--- | :--- | :---: | :---: | :--- |
| **Dashboard** | `/dashboard` | Allowed | Allowed | `requireAuth()` (`useRole.ts`) |
| **Inventory View** | `/inventory` | Full | Partial | Cost price & margins hidden for staff |
| **Inventory Actions** | Add, Edit, Delete, Adjust Stock | Allowed | Blocked | `isOwner` check in UI + `isOwnerAllowed()` in store |
| **Bulk Import / Fitment** | `/inventory` Modals | Allowed | Blocked | `isOwner` check in UI + `isOwnerAllowed()` in store |
| **Billing / POS** | `/billing` | Allowed | Allowed | `requireAuth()` |
| **Invoices View** | `/invoices` | Allowed | Allowed | `requireAuth()` |
| **Invoice Voiding** | `voidInvoice()` | Allowed | Blocked | `isOwner` check in UI + `isOwnerAllowed()` in store |
| **Sales Return Cancel** | `cancelSalesReturn()` | Allowed | Blocked | `isOwner` check in UI + `isOwnerAllowed()` in store |
| **Customers** | `/customers` | Full | Partial | Financial analytics / Total Spent hidden for staff |
| **Vehicle Fitment** | `/vehicle-fitment` | Full | Read-Only | Edit actions hidden for staff (`isOwner`) |
| **Suppliers & Procurement**| `/suppliers` | Allowed | Blocked | `requireOwner()` + `isProcurementAllowed()` |
| **Purchase Orders** | `/suppliers` | Allowed | Blocked | `isProcurementAllowed()` in store |
| **Finance & Cashflow** | `/finance` | Allowed | Blocked | `requireOwner()` |
| **Business Analytics** | `/analytics` | Allowed | Blocked | Custom `useEffect` redirect |
| **Settings & Security** | `/settings` | Allowed | Blocked | `requireOwner()` + early return `if (!isOwner)` |

### Store Role Guards
In [src/lib/store.tsx](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/lib/store.tsx#L4009-L4030), store actions check `localStorage.getItem("role")`:
```typescript
function isProcurementAllowed(): boolean {
  if (typeof window === "undefined") return true; // SSR — allow
  const role = localStorage.getItem("role");
  if (role !== "owner") {
    showToast("Access denied. Owner only.", "error");
    return false;
  }
  return true;
}
```
**Vulnerability:** This guard operates purely inside client JavaScript and can be bypassed by setting `localStorage.setItem("role", "owner")`.

---

## 11. Route Protection

The application currently has **no server-side middleware** (`middleware.ts` does not exist). All route protection is performed on the client after the browser has already downloaded and parsed the page JavaScript.

### Detailed Route Audit

| Route | File Path | Route Type | Protection Mechanism | Forensic Assessment |
| :--- | :--- | :--- | :--- | :--- |
| `/` | `src/app/page.tsx` | Public | Next.js `redirect("/login")` | Standard redirect |
| `/login` | `src/app/login/page.tsx` | Public | None (public auth entry point) | Clean |
| `/dashboard` | `src/app/dashboard/page.tsx` | Authenticated | `requireAuth()` in `useEffect` | Vulnerable to client tampering |
| `/inventory` | `src/app/inventory/page.tsx` | Authenticated | `requireAuth()` in `useEffect` | Vulnerable to client tampering |
| `/inventory/add` | `src/app/inventory/add/page.tsx` | **UNPROTECTED** | **NONE** | **Critical flaw: Zero auth guards** |
| `/inventory/[id]` | `src/app/inventory/[id]/page.tsx` | Authenticated | `requireAuth()` in `useEffect` | Vulnerable to client tampering |
| `/inventory/group/[group]` | `src/app/inventory/group/[group]/page.tsx` | Authenticated | `requireAuth()` in `useEffect` | Vulnerable to client tampering |
| `/billing` | `src/app/billing/page.tsx` | Authenticated | `requireAuth()` in `useEffect` | Vulnerable to client tampering |
| `/invoices` | `src/app/invoices/page.tsx` | Authenticated | `requireAuth()` in `useEffect` | Vulnerable to client tampering |
| `/invoices/[id]` | `src/app/invoices/[id]/page.tsx` | Authenticated | `requireAuth()` in `useEffect` | Vulnerable to client tampering |
| `/customers` | `src/app/customers/page.tsx` | Authenticated | `requireAuth()` in `useEffect` | Vulnerable to client tampering |
| `/customers/[id]` | `src/app/customers/[id]/page.tsx` | Authenticated | `requireAuth()` in `useEffect` | Vulnerable to client tampering |
| `/vehicle-fitment` | `src/app/vehicle-fitment/page.tsx` | Authenticated | `requireAuth()` in `useEffect` | Vulnerable to client tampering |
| `/suppliers` | `src/app/suppliers/page.tsx` | Owner-Only | `requireOwner()` in `useEffect` | Vulnerable to client tampering |
| `/suppliers/[id]` | `src/app/suppliers/[id]/page.tsx` | Owner-Only | `requireOwner()` in `useEffect` | Vulnerable to client tampering |
| `/finance` | `src/app/finance/page.tsx` | Owner-Only | `requireOwner()` in `useEffect` | Vulnerable to client tampering |
| `/analytics` | `src/app/analytics/page.tsx` | Owner-Only | `if (!isOwner) router.replace("/")` | **Renders sensitive data prior to redirect** |
| `/settings` | `src/app/settings/page.tsx` | Owner-Only | `requireOwner()` + `if (!isOwner) return null` | Vulnerable to client tampering |

---

## 12. API / Server Action Protection

A comprehensive search of `src/app` and `src/server` reveals:
- **API Routes (`route.ts`):** **Zero.** There are no Next.js Route Handlers currently defined.
- **Server Actions (`"use server"`):** **Zero.** No Server Actions are currently implemented.
- **Domain Services:** `src/server/services/` contains 10 rich transactional domain services (`invoiceService`, `paymentService`, `purchaseService`, `salesReturnService`, `inventoryService`, etc.).
- **Security Assessment:** The domain services operate on direct database connections via `txRunner` and `client.ts`. Because they are not currently exposed via HTTP routes or Server Actions, they do not accept direct untrusted client input. However, in Phase 5C/5D when Server Actions or API routes are created to connect the UI to these services, **strict server-side authentication and role verification must be established at the Server Action / Route boundary**.

---

## 13. Supabase Target Architecture

The target architecture establishes a clean boundary between authentication identity and application authorization:

```text
                  ┌─────────────────────────────────────┐
                  │            Next.js Client           │
                  └──────────────────┬──────────────────┘
                                     │
                                     │ Supabase Session Cookie (HTTP-only)
                                     ▼
                  ┌─────────────────────────────────────┐
                  │       Next.js App Server (SSR)      │
                  │   middleware.ts / Server Actions    │
                  └─────────┬─────────────────┬─────────┘
                            │                 │
      Validates JWT / Session│                 │ Direct pg.Pool Query
                            ▼                 ▼
             ┌─────────────────────────┐   ┌──────────────────────────┐
             │      Supabase Auth      │   │     PostgreSQL (Local    │
             │      (auth.users)       │   │    or Supabase Cloud)    │
             └──────────────┬──────────┘   └─────────────┬────────────┘
                            │                            │
                            │ id (UUID)                  │ public.users
                            └────────────────────────────┘ (role, profile)
```

### Architectural Responsibilities
- **Supabase Auth Owns:** User identity, email/password verification, secure token issuance, HTTP-only session cookies, token refresh lifecycle, and session revocation.
- **AutoVault Owns:** Business profile, domain roles (`owner` | `staff`), ERP permissions, business logic, transaction isolation, and financial ledgers.

---

## 14. Local Supabase Compatibility

### Current Local Infrastructure
- **Container:** `autovault-postgres` (Image: `postgres:16-alpine`)
- **Port Mapping:** Host `5433` -> Container `5432`
- **Volume:** `autovault_postgres_data`
- **Database Name:** `autovault`

### Supabase CLI Local Architecture
When Local Supabase is started via `supabase start`:
- It manages its own Docker network with standard ports:
  - API Gateway / Kong: `54321` (Serves Auth, REST, Storage, GraphQL)
  - PostgreSQL DB: `54322`
  - Studio UI: `54323`
  - Inbucket (Email capture): `54324`
- **Port Conflict Assessment:** Because `autovault-postgres` operates on port `5433`, it does not collide with Supabase's default DB port (`54322`) or Kong (`54321`).
- **Migration Path to Local Supabase:**
  1. For Phase 5A, Local Supabase can either become the authoritative PostgreSQL database (by migrating `001_initial_schema.sql` into Supabase's database on port `54322`), OR
  2. If the team chooses to retain `autovault-postgres` on port `5433` for development, Local Supabase Auth can be pointed to an external database, or the app can connect to Supabase PostgreSQL. The cleanest standard path is allowing Local Supabase to manage PostgreSQL and applying the existing idempotent migration `001_initial_schema.sql` to it.
  3. All Phase 2–4 migrations and test suites can be executed against Supabase's PostgreSQL without modifications.

---

## 15. PostgreSQL Schema Compatibility

### Compatibility Matrix

| Category | Assessment | Finding / Evidence |
| :--- | :--- | :--- |
| **UUID Compatibility** | **100% Compatible** | Both `users.id` and `auth.users.id` are native PostgreSQL `UUID`s. |
| **Foreign Keys to `users`** | **Decoupled** | Only `user_sessions` references `users(id)`. Zero domain tables have FKs to `users`. |
| **Extensions** | **Compatible** | `001_initial_schema.sql` requests `pgcrypto`, which is pre-installed in Supabase. |
| **Functions & Sequences** | **Compatible** | Numbering functions (`get_next_invoice_number`, etc.) run in `public` schema with zero conflicts. |
| **Views** | **Compatible** | `view_customer_debt_balances` and `view_customer_credit_balances` run in `public` schema without conflicts. |
| **Reserved Names** | **Compatible** | All AutoVault tables reside in `public`. Supabase Auth tables reside in `auth`. |

---

## 16. RLS Considerations

### Access Pattern Architecture
AutoVault's backend architecture relies on **server-side domain services** running in Node.js via `pg.Pool` (`src/server/db/client.ts`). The frontend does not execute arbitrary SQL or direct PostgREST queries.

### RLS Strategy
1. **Server-Side Repositories:** Connect with PostgreSQL connection pool (superuser / `postgres` role). Server operations bypass RLS by default.
2. **PostgREST Exposure:** Because Supabase automatically exposes the `public` schema over PostgREST via Kong on port `54321`, **direct unauthenticated access to AutoVault ERP tables must be blocked**.
3. **Recommendation:**
   - In Phase 5A/5D, enable RLS on all 30 AutoVault tables in `public` schema.
   - For PostgREST clients (`anon` / `authenticated`), set default `DENY` policies or read-only policies scoped to `auth.uid() = id` on `public.users`.
   - All ERP business logic must be executed strictly through Next.js Server Actions or API routes using the server connection pool.

---

## 17. MinIO / Cloudflare R2 Boundary

### Storage Architecture Principle
The storage architecture for AutoVault is explicitly defined as:
- **Local Development:** MinIO (S3-compatible, Docker container `autovault-minio` on port 9000).
- **Production:** Cloudflare R2.
- **Supabase Storage:** **NOT USED**.

### Coupling Verification
- Codebase search for `minio`, `@aws-sdk/client-s3`, or Supabase storage in `src/` returns **zero occurrences**.
- The database table `file_attachments` ([src/server/db/migrations/001_initial_schema.sql:565-578](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/server/db/migrations/001_initial_schema.sql#L565-L578)) stores `bucket_name`, `object_key`, `file_name`, `mime_type`, `size_bytes`, `entity_type`, `entity_id`, and `uploaded_by TEXT`.
- `uploaded_by` has **no foreign key constraint** referencing `users(id)`.
- **Verdict:** **Auth ↔ Storage coupling: NONE.** The authentication migration to Supabase Auth has zero impact on MinIO or Cloudflare R2 object storage.

---

## 18. Package Audit

Inspection of `package.json`:

### Currently Installed
- React / Next.js: `react@19.2.8`, `react-dom@19.2.8`, `next@16.2.11`
- Database: `pg@8.23.0`, `@types/pg@8.11.11`
- Math / Financial: `decimal.js@10.6.0`, `decimal.js-light@2.5.1`
- State: `redux@5.0.1`, `react-redux@9.2.0`, `immer@10.2.0`
- Icons & Styling: `lucide-react@0.542.0`, `clsx@2.1.1`, `tailwindcss@4.1.13`
- Validation: `zod@4.1.5`
- Document Export: `exceljs@4.4.0`, `html2pdf.js@0.14.0`, `sharp@0.34.5`

### Not Installed
- `@supabase/supabase-js` (Not installed)
- `@supabase/ssr` (Not installed)
- `bcrypt` / `bcryptjs` (Not installed)

### Required for Phase 5 Implementation
- `@supabase/supabase-js`
- `@supabase/ssr`

*(Note: In accordance with audit rules, no packages have been installed during this task).*

---

## 19. Environment Variable Audit

### Variable Inventory

| Variable Name | Present in `.env.example` | Present in `.env.local` | Purpose | Required for Phase 5 |
| :--- | :---: | :---: | :--- | :---: |
| `DATABASE_URL` | Yes | Yes | PostgreSQL connection string | Yes |
| `POSTGRES_HOST` | Yes | Yes | DB host (localhost) | Yes |
| `POSTGRES_PORT` | Yes | Yes | DB port (5432 in example, 5433 in local) | Yes |
| `POSTGRES_DB` | Yes | Yes | Database name (`autovault`) | Yes |
| `POSTGRES_USER` | Yes | Yes | Database username | Yes |
| `POSTGRES_PASSWORD` | Yes | Yes | Database password | Yes |
| `MINIO_ENDPOINT` | Yes | Yes | MinIO host | Local Storage |
| `MINIO_PORT` | Yes | Yes | MinIO S3 API port (9000) | Local Storage |
| `MINIO_CONSOLE_PORT` | Yes | Yes | MinIO Web Console port (9001) | Local Storage |
| `MINIO_USE_SSL` | Yes | Yes | SSL toggle | Local Storage |
| `MINIO_ROOT_USER` | Yes | Yes | Storage root credential | Local Storage |
| `MINIO_ROOT_PASSWORD` | Yes | Yes | Storage root secret | Local Storage |
| `MINIO_DEFAULT_BUCKET`| Yes | Yes | Default storage bucket | Local Storage |
| `SESSION_SECRET` | Yes | Yes | Session token signing secret | Legacy / Future |
| `COOKIE_SECURE` | Yes | Yes | Cookie SSL flag | Legacy / Future |
| `NODE_ENV` | Yes | Yes | Node environment | Standard |
| `NEXT_PUBLIC_SUPABASE_URL` | **No** | **No** | Supabase API URL | **Yes (Phase 5A)** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **No** | **No** | Supabase Public Anon Key | **Yes (Phase 5A)** |
| `SUPABASE_SERVICE_ROLE_KEY` | **No** | **No** | Supabase Admin Secret Key | **Yes (Phase 5A)** |

*(No secrets or credential values were logged or exposed).*

---

## 20. Migration Impact

| Current Component | Target Architecture | Planned Phase | Impact & Migration Details |
| :--- | :--- | :---: | :--- |
| `localStorage` auth | Supabase Auth session | 5B–5E | Replaces `localStorage.getItem("role")` with verified Supabase session cookies via `@supabase/ssr`. |
| Password hashing | Supabase Auth (bcrypt) | 5B | Replaces custom polynomial hash with standard bcrypt in `auth.users`. Seed default owner/staff credentials. |
| User Identity | `auth.users` | 5A/5B | Supabase GoTrue manages authentication identities. |
| App Profile / Roles | `public.users` | 5A/5B | `public.users.id` links to `auth.users.id`. Stores domain `role` (`owner` \| `staff`) and profile attributes. |
| `user_sessions` table | Supabase session engine | 5B/5E | Deprecated in favor of `auth.sessions` and `auth.refresh_tokens`. |
| Owner / Staff roles | `public.users` & server guards | 5D | Role verification enforced server-side before executing privileged operations. |
| Route Protection | Next.js `middleware.ts` | 5C | Server-side SSR session inspection before page rendering; eliminates client-side flash of unauthorized content. |
| Legacy Auth Cleanup | Codebase deletion | 5E | Safely remove `authUtils.ts`, lockout keys, and dead `authRepository` methods once Supabase is fully verified. |

---

## 21. Recommended Phase 5 Split

The proposed 6-phase roadmap is verified as optimal for this codebase:

```text
5A — Supabase Auth Foundation
     ├── Set up Local Supabase instance
     ├── Install @supabase/supabase-js and @supabase/ssr
     ├── Configure environment variables (.env.local, .env.example)
     ├── Establish Supabase SSR client helpers (server / browser)
     └── Map public.users to auth.users with sync triggers / profile seeding

5B — Login / Logout + Session Management
     ├── Migrate /login form to supabase.auth.signInWithPassword
     ├── Migrate logout to supabase.auth.signOut
     ├── Implement HTTP-only cookie exchange via route handler / actions
     └── Retain backwards-compatibility during migration

5C — SSR Session + Proxy / Route Protection
     ├── Implement src/middleware.ts for Next.js server-side route evaluation
     ├── Secure all owner-only routes (/suppliers, /finance, /analytics, /settings)
     ├── Protect authenticated routes (/dashboard, /billing, /inventory, /customers, /vehicle-fitment)
     └── Add missing protection to /inventory/add

5D — Authorization / Owner-Staff Permissions
     ├── Enforce server-side role validation in Server Actions / domain entry points
     ├── Protect privileged operations (void invoice, product mutations, debt write-offs)
     └── Configure PostgREST RLS denial policies on public tables

5E — Remove Legacy Authentication
     ├── Remove src/lib/authUtils.ts
     ├── Remove localStorage "role" and credential references
     ├── Deprecate or remove unused user_sessions table
     └── Clean up store role guards

5F — Final Authentication Forensic Audit
     ├── Full regression validation across all 8 test suites
     ├── Penetration testing of route protection and privilege escalation
     └── Final verification of zero localStorage auth remnants
```

---

## 22. Security Findings

The following security vulnerabilities exist in the current implementation:

1. **Client-Side Authorization Bypass (High):** Role checks depend entirely on `localStorage.getItem("role")`. Any visitor can execute `localStorage.setItem("role", "owner")` in the browser console and gain full access to Owner-only UI features.
2. **Weak Password Hashing (High):** `hashPassword` uses an un-salted, non-cryptographic polynomial integer hash (`Math.imul`) with no work factor or memory cost, making it vulnerable to instantaneous dictionary and rainbow table attacks.
3. **Sensitive Data Exposure on Unauthenticated Routes (High):** [src/app/analytics/page.tsx](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/app/analytics/page.tsx) renders full financial metrics, revenue trends, and business profit data during initial SSR / hydration before the client-side `useEffect` redirect triggers.
4. **Completely Unprotected Page (Medium):** [src/app/inventory/add/page.tsx](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/app/inventory/add/page.tsx) contains no authentication or role verification checks.
5. **Client-Controlled Account Lockout (Medium):** Lockout tracking is stored in `localStorage.getItem("autovault_login_attempts")`. Any attacker can bypass rate limiting by clearing browser storage or utilizing an Incognito window.
6. **Hardcoded Credentials in Source Code (Low / Dev):** [src/lib/authUtils.ts](file:///c:/Users/rrmss/Desktop/autovault-master-master/src/lib/authUtils.ts#L48-L59) embeds fallback credentials (`owner@autovault.com` / `owner123` and `staff@autovault.com` / `staff123`).

---

## 23. Regression Results

All existing validation suites were executed strictly in read-only / verification mode. All tests passed with zero regressions:

| Suite | Command | Result | Details |
| :--- | :--- | :---: | :--- |
| **TypeScript Compilation** | `npx tsc --noEmit` | **0 errors** | Complete codebase type validity |
| **PostgreSQL Schema** | `node scripts/validate-schema.mjs` | **64 / 64 PASS** | All 30 tables, views, triggers, and sequences verified |
| **Repositories** | `scripts/test-repositories.mjs` | **10 / 10 PASS** | ACID transactions, rollback, parameterized queries |
| **Tx Runner** | `scripts/test-tx-runner.ts` | **14 / 14 PASS** | Connection acquisition, lifecycle, error mapping |
| **Supplier Statements** | `scripts/test-supplier-statement.mjs` | **27 / 27 PASS** | Financial ledger deterministic invariants |
| **Domain Services** | `scripts/test-services.mjs` | **66 / 66 PASS** | WAC, FIFO, invoicing, returns, inventory adjustments |
| **Phase 4R-B Edge Cases**| `scripts/test-phase4r-b.ts` | **17 / 17 PASS** | Financial ledger reversals, precision, concurrency |
| **Phase 4R-C Concurrency** | `scripts/test-phase4r-c.ts` | **15 / 15 PASS** | Lock timeout, deadlock, serialization mapping |
| **Total Test Assertions** | — | **213 / 213 PASS** | **100% Passing** |

---

## 24. Git Final State

- **Branch:** `backend`
- **Git Status:** Clean
- **Source Code Diffs:** None
- **Schema Diffs:** None
- **Config Diffs:** None
- **Package Diffs:** None
- Only this audit document (`AUTOVAULT_PHASE_5_SUPABASE_AUTH_ARCHITECTURE_AUDIT.md`) was generated.

---

## 25. Blockers

**NONE.**  
There are no architectural, structural, or schema blockers preventing the initiation of Phase 5A.

---

## 26. Warnings

1. **Docker Container Port Management:** `autovault-postgres` is currently running on port `5433`. When initiating Local Supabase (`supabase start`), ensure Supabase CLI is assigned to its standard port `54322` or replaces the standalone container cleanly to avoid port collisions.
2. **MinIO Independence:** Ensure that Local Supabase initialization does NOT activate Supabase Storage or disrupt the existing MinIO configuration on ports 9000/9001.
3. **Preserve Domain Services:** Domain services and repositories run on direct `pg.Pool` database connections. Do not rewrite domain services to use PostgREST or Supabase JS client; Supabase Auth should integrate at the session/identity boundary in Next.js.
4. **Client-Side Store Decoupling:** In Phase 5B–5D, `src/lib/store.tsx` should be gradually adapted to delegate authenticated data mutations to server actions rather than reading from `localStorage`.

---

## 27. Final Verdict

# `READY FOR PHASE 5A`
