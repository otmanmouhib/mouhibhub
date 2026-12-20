# MouhibHub CMS
## Official Documentation
### Version: 0.1.0-alpha
### Date: 2026-06-27
### Classification: Internal + Client Delivery

## Document Control
- Product: MouhibHub CMS Dashboard
- Technical version baseline: 0.1.0 (package version)
- Documentation release label: 0.1.0-alpha
- Main audience:
- Technical leadership (architecture, security, operations)
- Client stakeholders (functional scope, platform structure, workflows)

---

## 1. Executive Summary
MouhibHub CMS is a multi-website administration platform built with Next.js, MongoDB, and role-based access control. The platform centralizes content and operational workflows for multiple websites, while also exposing a dedicated internal management layer for MouhibHub operations.

At this stage (v0.1.0-alpha), the platform includes:
- Secure authentication with admin and website-scoped user access
- Multi-site content management for `atlanticdunes`, `adrobiofarm`, and the shared `mastertemp` template
- Internal user, contact, and settings management in `mouhibhub`
- Dynamic CRUD APIs for website collections and media
- Registration workflow with approval gate (`pending` role)

---

## 2. Product Scope (Client + Technical)
### 2.1 Business Scope
The platform is intended to:
- Manage website content (products, services, boutique, news, categories, media)
- Handle operational submissions (contacts, reports)
- Manage platform users and authentication policy
- Allow controlled onboarding via registration toggle and approval workflow

### 2.2 Supported Website Databases
- `atlanticdunes`
- `adrobiofarm`
- `mastertemp` (shared website template)
- `mouhibhub` (internal control-plane database)

### 2.3 Current Release Maturity (Alpha)
- Core workflows are implemented and build successfully
- Functional coverage is broad
- Production hardening and compliance controls should continue in later releases

---

## 3. High-Level Architecture
### 3.1 Technology Stack
- Frontend + backend framework: Next.js 16 (App Router)
- UI library: React 18
- Styling: Tailwind CSS
- Runtime language: TypeScript
- Database: MongoDB
- Auth crypto: bcryptjs
- Token auth: jsonwebtoken
- Notification UX: sonner (toast system)

### 3.2 Architecture Pattern
- Monolithic Next.js application using App Router
- API routes under `app/api/**`
- Client dashboard under `app/dashboard/**`
- Multi-database access through shared MongoDB client utilities

### 3.3 Deployment Build Status
- `npm run build` completes successfully for current code state

---

## 4. Environment and Configuration
### 4.1 Required Environment Variables
- `MOUHIBHUB_MONGODB_URI` (required for admin authentication and internal data)
- `AUTH_SECRET`
- `GMAIL_USER` (Gmail address used to send password resets and verification codes)
- `GMAIL_APP_PASSWORD` (Google app password for that account; not the Gmail login password)
- `BASE_URL` (Base URL for email links; e.g., `https://yourdomain.com` for production)

To send emails, enable 2-Step Verification on the Gmail account and create an
[app password](https://support.google.com/accounts/answer/185833). Set these
variables in the Vercel Production environment and redeploy. Keep the app
password private and never commit it. Gmail's sending limits apply; replies
will arrive at the sending Gmail address.

Configure `ATLANTICDUNES_MONGODB_URI`, `ADROBIOFARM_MONGODB_URI`, and
`MASTERTEMP_MONGODB_URI` when those sites need to be managed. Each URI connects
to exactly one cluster: MouhibHub, Atlantic Dunes, Adro Bio Farm, or the shared
website template. A missing site URI marks only that site as
unconfigured; other configured sites remain available, and the dashboard shows
which variable is needed. The site-specific content APIs return `503 Service
Unavailable` for an unconfigured site. Use separate MongoDB users with access
limited to the required database on each cluster, and keep connection strings
server-side; never expose them through `NEXT_PUBLIC_*` variables.

### 4.2 Seed-only credentials
`npm run seed` requires `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` in the
process environment for that invocation. Do not store these credentials in
`.env.local`, `.env.example`, or tracked source files.

The seed command uses only `MOUHIBHUB_MONGODB_URI` and creates or updates the
admin in `mouhibhub.users`. It does not connect to Atlantic Dunes or Adro Bio
Farm and does not add sample contacts. If the email already exists, its password
and role are updated, and existing sessions are invalidated. The password is
not printed; keep the value you enter in a password manager.

Before seeding, set `MOUHIBHUB_MONGODB_URI` in your local, ignored `.env.local`
to the connection string for the MouhibHub cluster. Do not put the admin email
or password in `.env.local`.

In a Fish terminal, run each prompt command separately. Enter the requested
value when prompted and press Enter. The password input is hidden:

```fish
read -P 'Admin email: ' INITIAL_ADMIN_EMAIL
```

```fish
read -s -P 'Admin password: ' INITIAL_ADMIN_PASSWORD
```

After both prompts return to the shell, export the values, run the seed, then
clear the variables from the shell:

```fish
set -gx INITIAL_ADMIN_EMAIL "$INITIAL_ADMIN_EMAIL"
set -gx INITIAL_ADMIN_PASSWORD "$INITIAL_ADMIN_PASSWORD"
npm run seed
set seed_status $status
set -e INITIAL_ADMIN_EMAIL INITIAL_ADMIN_PASSWORD
if test $seed_status -ne 0
    echo "Seed failed with exit status $seed_status"
fi
```

### 4.3 Startup commands
- Install: `npm install`
- Dev: `npm run dev`
- Build: `npm run build`
- Prod start: `npm run start`
- Seed: `npm run seed`

---

## 5. Website Structure (Information Architecture)

## 5.1 Public-facing app routes
- `/` (homepage)
- `/login`
- `/register` (visibility controlled by admin setting)

## 5.2 Dashboard root routes
- `/dashboard`
- `/dashboard/websites`
- `/dashboard/contacts`
- `/dashboard/users`
- `/dashboard/settings`

## 5.3 Website-specific dashboard routes
Pattern: `/dashboard/websites/[site]/*`

Major pages include:
- `/dashboard/websites/[site]`
- `/dashboard/websites/[site]/[page]`
- `/dashboard/websites/[site]/[page]/new`
- `/dashboard/websites/[site]/[page]/[id]`
- `/dashboard/websites/[site]/contacts`
- `/dashboard/websites/[site]/reports`
- `/dashboard/websites/[site]/users`
- `/dashboard/websites/[site]/manage-poles-domains`
- `/dashboard/websites/[site]/manage-poles-domains/new`
- `/dashboard/websites/[site]/manage-poles-domains/[id]`

## 5.4 Navigation and Orientation
Dashboard navigation includes:
- Admins see global sections (Overview, Contacts, Users, Settings); active users see Overview and their granted websites
- Expandable website tree with page-level shortcuts
- Breadcrumb/orientation support in website scope layouts

---

## 6. Authentication and Authorization Model

## 6.1 Session mechanism
- JWT stored in HTTP-only cookie: `mouhibhub-auth`
- Token payload includes user email and ID
- Token expiration configured to 1 hour
- Protected APIs revalidate the current account and session version on every request
- Email, role, or password changes invalidate existing sessions
- Logout revokes the individual server-side session; expired session records are TTL-cleaned
- State-changing authenticated API requests require an exact same-origin `Origin` header

## 6.2 Access policy
- `admin`: user management, platform settings, and access to every website
- `active`: access only to the websites listed in the user's `websites` field
- `pending`: blocked from dashboard login; any saved website grants remain inactive
- User management and platform settings remain admin-only; site APIs enforce each user's website grants

## 6.3 Registration and approval
- Registration endpoint creates accounts with role `active` and sends an email verification link
- User clicks link to verify email; account becomes fully active after verification
- Admins can then optionally assign website access or manage roles
- Admins can send password reset emails; users click link to set a new password
- Active accounts may have no website grants; without a grant, they can access the dashboard but no website data
- Changing a role does not modify website databases or saved grants
- Changing a role or website grant revokes existing sessions; saved grants can be reactivated by changing the role back to `active`
- Registration button visibility is controlled by `settings` document (`_id: 'auth'`)
- Only admin can toggle registration visibility

---

## 7. Database Structure

## 7.1 Database overview
The platform uses three logical databases:
1. `mouhibhub` (identity, internal administration, global controls)
2. `atlanticdunes` (website content and submissions)
3. `adrobiofarm` (website content and submissions)

## 7.2 `mouhibhub` database (control plane)
### Core collections
- `users`
- `settings`
- `contacts` (internal contact submissions)
- optional operations collections depending on runtime usage

### `users` document shape (observed/implemented)
- `_id`
- `email`
- `passwordHash`
- `role` (`admin`, `active`, or `pending`)
- `websites` (supported website slugs assigned to the user; effective only while their role is `active`)
- `createdAt`
- `updatedAt`

### `settings` document shape (auth settings)
- `_id: 'auth'`
- `registerEnabled`
- `createdAt`
- `updatedAt`
- `updatedBy`

### `contacts` document shape (implemented CRUD)
- `_id`
- `name`
- `email`
- `message`
- `phone` (optional)
- `status` (e.g. `New`, `In Progress`, `Resolved`)
- `createdAt`
- `updatedAt`
- `createdBy` / `updatedBy` where applicable

## 7.3 Website databases (`atlanticdunes`, `adrobiofarm`, `mastertemp`)
### Common collection families (availability may vary)
- `contacts`
- `reports`
- `users` (site-level depending on project mode)
- `poles`
- `domains`
- `products`
- `services`
- `boutique` or `boutiqueProducts`
- `boutiqueCategories`
- `news`
- `newsCategories`
- `entrepriseInfo`
- `images` + GridFS structures (`images.files`, `images.chunks`)

The `mastertemp` connection uses the `master_website_template` database. Its
current content model includes `products`, `productCategories`, `services`,
`serviceCategories`, `boutique`, `boutiqueCategories`, `news`, `newsCategories`,
and `siteContent`. The dashboard discovers collection names and counts from
each connected website database and provides JSON-based record management for
content collections that do not use a dedicated workflow.

### Website contact submissions
The website-specific "manage-contact-submissions" workflows now support full CRUD against each website database.

### Media architecture
Image workflows are implemented through image APIs and GridFS-style collections.

---

## 8. API Structure (Technical Reference)

## 8.1 Auth APIs
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `POST /api/auth/register`

## 8.2 User APIs
- `GET /api/users`
- `POST /api/users`
- `PATCH /api/users/[id]`
- `DELETE /api/users/[id]`
- `GET /api/users/me`
- `PATCH /api/users/me`
- `DELETE /api/users/me`

## 8.3 Settings API
- `GET /api/settings/registration`
- `PUT /api/settings/registration`

## 8.4 Contacts APIs
- `GET /api/contacts?db=<database>`
- `POST /api/contacts?db=<database>`
- `PATCH /api/contacts/[id]?db=<database>`
- `DELETE /api/contacts/[id]?db=<database>`

## 8.5 Dashboard aggregate APIs
- `GET /api/dashboard/stats`
- `GET /api/dashboard/websites`
- `GET /api/dashboard/websites/[site]`

## 8.6 Dynamic website content APIs
- `GET /api/[site]`
- `GET|POST|PATCH|DELETE /api/[site]/[collection]`
- `GET|PATCH|DELETE /api/[site]/[collection]/[id]`
- `GET /api/[site]/related/[type]`
- `POST /api/[site]/images`
- `PATCH|DELETE /api/[site]/images/[id]`

## 8.7 Other APIs
- `GET /api/reports`
- `GET /api/images/[id]`

---

## 9. Functional Modules

## 9.1 Internal administration (MouhibHub)
- User management (CRUD + role management)
- Settings management (registration toggle)
- Internal contacts management (CRUD)
- Profile self-management

## 9.2 Website operations
- Website-level contacts management (CRUD)
- Reports visibility and management modules
- Content editing per collection
- Media upload/replace/delete workflows

## 9.3 Content management pages
- Products, services, boutique, news
- Category structures for boutique/news
- Poles/domains relationships
- Enterprise information forms

---

## 10. Security and Data Protection

## 10.1 Authentication controls
- HTTP-only auth cookie
- Token verification on protected API routes
- Login allowed for admins and approved active users

## 10.2 Authorization controls
- Admin checks implemented for user management and platform settings endpoints
- Website grants are enforced by the server on site-specific dashboard APIs
- Registration control endpoint restricted to admins
- Last-admin safety checks in delete/demotion flows

## 10.3 Password handling
- Passwords are hashed with bcrypt
- Raw passwords are never returned by API responses

## 10.4 Current alpha caveats
- Additional hardening recommended for production:
- CSRF strategy for state-changing endpoints
- Audit logging for sensitive operations
- Rate limiting for auth endpoints
- Session invalidation strategy beyond cookie expiration

---

## 11. Operations Guide

## 11.1 Local development lifecycle
1. Configure `.env.local`
2. Install dependencies
3. Seed initial data if needed
4. Run dev server
5. Validate with production build

## 11.2 Build and release gate
Minimum gate for release candidate:
- `npm run build` successful
- Key admin flows validated manually:
- Login/logout
- User CRUD
- Contact CRUD (global + website-specific)
- Settings toggle for registration

## 11.3 Recommended backup strategy
- Daily dump of `mouhibhub`, `atlanticdunes`, `adrobiofarm`, and `mastertemp`
- Point-in-time backup policy based on MongoDB deployment capabilities
- Restore rehearsal in staging

---

## 12. Client-Facing Functional Explanation

For MouhibHub stakeholders, the platform delivers:
- A secure administration area
- A single place to manage core site content
- Contact and report processing flows
- Controlled user onboarding (register -> pending -> admin approval)
- Visual clarity with structured dashboard navigation and breadcrumbs

Operationally, this reduces manual handling and centralizes data operations by website.

---

## 13. Known Constraints in v0.1.0-alpha
- Alpha phase: feature-complete core, but still evolving in polish/compliance
- Some legacy routes/components exist alongside new consolidated flows
- Documentation should be updated when schema or route contracts change

---

## 14. Recommended Next Milestones (v0.1.x)
1. Add API contract schemas (OpenAPI/Swagger)
2. Add structured audit logs for admin actions
3. Add stronger validation and sanitization layer for all write endpoints
4. Add role expansion model (if non-admin operational roles are needed)
5. Add pagination/search/server-side filtering for large datasets
6. Add monitoring dashboard for API errors and performance

---

## 15. Appendix A - Current Runtime Route Inventory (Build-verified)

### App routes
- `/`
- `/_not-found`
- `/dashboard`
- `/dashboard/atlanticdunes`
- `/dashboard/atlanticdunes/[collection]`
- `/dashboard/atlanticdunes/[collection]/[id]`
- `/dashboard/atlanticdunes/[collection]/new`
- `/dashboard/contacts`
- `/dashboard/settings`
- `/dashboard/users`
- `/dashboard/websites`
- `/dashboard/websites/[site]`
- `/dashboard/websites/[site]/[page]`
- `/dashboard/websites/[site]/[page]/[id]`
- `/dashboard/websites/[site]/[page]/new`
- `/dashboard/websites/[site]/contacts`
- `/dashboard/websites/[site]/manage-poles-domains`
- `/dashboard/websites/[site]/manage-poles-domains/[id]`
- `/dashboard/websites/[site]/manage-poles-domains/new`
- `/dashboard/websites/[site]/reports`
- `/dashboard/websites/[site]/users`
- `/login`
- `/register`

### API routes
- `/api/[site]`
- `/api/[site]/[collection]`
- `/api/[site]/[collection]/[id]`
- `/api/[site]/images`
- `/api/[site]/images/[id]`
- `/api/[site]/related/[type]`
- `/api/auth/login`
- `/api/auth/logout`
- `/api/auth/register`
- `/api/contacts`
- `/api/contacts/[id]`
- `/api/dashboard/stats`
- `/api/dashboard/websites`
- `/api/dashboard/websites/[site]`
- `/api/images/[id]`
- `/api/reports`
- `/api/settings/registration`
- `/api/users`
- `/api/users/[id]`
- `/api/users/me`

---

## 16. Appendix B - Ownership and Usage Notes
- This document is the official baseline for `v0.1.0-alpha` handoff.
- Technical lead should update this document on any API contract, schema, or auth model change.
- Client-facing extracts can be generated from sections 1, 2, 5, 12, and 13.
