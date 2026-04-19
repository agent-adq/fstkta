# Multi-Tenancy

**Date:** 2026-04-19  
**Status:** Draft — pending discussion

---

## High-Level Architecture

The goal is full multi-tenant support: complete data isolation per tenant, custom subdomains, SSO, tenant-specific branding and configuration, per-tenant RBAC, and audit logging. This is a foundational architectural change estimated at **6–10 weeks** of full engineering effort.

### Core Concepts

**Tenant isolation via `tenantId`**  
All user-owned data models (`User`, `Notification`, `NotificationDigest`, and any future models) gain a `tenantId` foreign key. Every Prisma query in the repository layer is scoped by `tenantId` — no cross-tenant data is ever accessible. This is row-level isolation within a shared database; it's operationally simple and shippable quickly. A separate-database-per-tenant model provides stronger compliance guarantees but would add months to the timeline and significant ops overhead.

**Tenant resolution via subdomain**  
A new `TenantResolver` middleware runs before `authMiddleware`. It reads `req.hostname`, extracts the subdomain, looks up the matching `Tenant` record, and attaches `req.tenant` to the request context. If the subdomain is unknown, the request is rejected. All downstream middleware and controllers read `req.tenant.id` rather than deriving tenant from the user.

**Authentication**  
The current `X-Auth-User-Id` header-based auth is a stub - acceptable for internal development but not for a real product. Full multi-tenancy requires proper session-based auth (JWTs or encrypted cookies) issued after SSO. The new auth flow: subdomain hit → tenant resolved → SAML 2.0 assertion validated → JWT issued scoped to `(userId, tenantId)` → all subsequent requests carry that JWT.

**SAML 2.0 SSO**  
Each tenant has a `SamlConfig` record (entity ID, SSO URL, certificate). `passport-saml` handles assertion validation. The SAML callback creates or upserts the user within the correct tenant, then issues a JWT. For tenants that don't use SSO, username/password auth is a fallback (scoped to the tenant).

**Per-tenant RBAC**  
A `Role` model scoped to `tenantId` with a `Permission` join table. Users are assigned roles within their tenant. Controller middleware checks permissions via a `can(req.user, 'resource:action')` helper. The initial role set is `admin`, `member`, `viewer`.

**Audit logging**  
An `AuditLog` model captures `(tenantId, userId, action, resourceType, resourceId, metadata, createdAt)` for all write operations. Logged via an event emitter hook in the service layer, not inline in controllers.

**Tenant provisioning**  
An internal admin API (not tenant-facing) handles creating tenants, configuring subdomains, setting up SAML, and seeding initial roles. Eventually this becomes a self-serve onboarding flow.

### Full Architecture — Model Changes

```
Tenant
  id, name, subdomain (unique), logoUrl, primaryColor
  createdAt, updatedAt

SamlConfig
  id, tenantId (fk), entityId, ssoUrl, certificate, createdAt

User
  + tenantId (fk)                  ← new
  + roleId (fk, nullable)          ← new

Role
  id, tenantId (fk), name, createdAt

Permission
  id, roleId (fk), resource, action

AuditLog
  id, tenantId (fk), userId (fk), action, resourceType,
  resourceId, metadata (Json), createdAt
```

### Full Architecture — New Middleware Stack

```
request
  → TenantResolverMiddleware     (subdomain → req.tenant)
  → AuthMiddleware               (JWT → req.user, scoped to tenant)
  → PermissionMiddleware         (role check for route)
  → controller
```

### Full Architecture — Estimated Effort

| Area                                              | Estimate       |
| ------------------------------------------------- | -------------- |
| Schema migrations + tenant model                  | 2–3 days       |
| Tenant resolver + subdomain routing               | 1–2 days       |
| SAML 2.0 integration (generic, multi-tenant)      | 1–2 weeks      |
| JWT auth replacing header stub                    | 3–5 days       |
| Per-tenant RBAC                                   | 1–2 weeks      |
| Audit logging                                     | 3–5 days       |
| Tenant provisioning admin API                     | 1 week         |
| Self-serve onboarding UI                          | 2–3 weeks      |
| SSL automation (wildcard cert or cert-per-tenant) | 3–5 days       |
| Testing + hardening                               | 1–2 weeks      |
| **Total**                                         | **~8–12 weeks** |

---

## Demo Scope — Friday

The goal for Friday is a **deployed staging environment** that demonstrates multi-tenancy working for the prospect's organization specifically — not a generic platform. We build the real architectural primitives (tenant model, scoped queries, subdomain resolution, SAML) but scope ruthlessly: one tenant, manually provisioned, one IdP, no self-serve UI.

### What We Ship

#### 1. Prisma Schema — Tenant model + `tenantId` on User

```prisma
model Tenant {
  id           String   @id @default(cuid())
  name         String
  subdomain    String   @unique
  logoUrl      String?
  primaryColor String?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  users         User[]
  samlConfig    SamlConfig?
}

model SamlConfig {
  id          String   @id @default(cuid())
  tenantId    String   @unique
  entityId    String
  ssoUrl      String
  certificate String   @db.Text
  createdAt   DateTime @default(now())

  tenant Tenant @relation(fields: [tenantId], references: [id])
}
```

`User` gains `tenantId String` + `tenant Tenant @relation(...)`.

`Notification` and `NotificationDigest` inherit tenant scope through their `userId` relation — no direct `tenantId` needed on those models for the demo (full rollout adds it for query efficiency).

#### 2. TenantResolver Middleware

Runs before `authMiddleware` on all `/api` routes. Reads `req.hostname`, strips the base domain, looks up `Tenant` by `subdomain`. Attaches `req.tenant`. Rejects unknown subdomains with 404.

#### 3. SAML 2.0 Integration (`passport-saml`)

New routes:
- `GET /auth/saml/login` — redirects to IdP
- `POST /auth/saml/callback` — validates assertion, upserts user within `req.tenant`, issues a signed JWT (HS256, 8h expiry), sets it as an `httpOnly` cookie

`SamlConfig` for the demo tenant is seeded manually (not via UI).

#### 4. JWT Auth Middleware (replaces `X-Auth-User-Id` header stub)

New `authMiddleware` reads the JWT cookie, verifies signature, checks `(userId, tenantId)` matches `req.tenant.id`, attaches `req.user`. The old header-based stub remains as a fallback for internal/dev use only, guarded by `NODE_ENV !== 'production'`.

#### 5. Tenant-scoped User queries

`UserRepository` gains `tenantId` on all lookups. New `TenantQueries` class returns the current tenant's config (used by the frontend to render branding).

#### 6. Seed Script

A one-off seed that creates:
- The prospect's `Tenant` record (subdomain, logo, primary color)
- Their `SamlConfig` (populated once we have their IdP metadata)
- A demo admin `User` within that tenant

#### 7. Staging Deployment + Subdomain DNS

- One wildcard subdomain on staging (e.g. `*.staging.ourapp.com`)
- SSL via existing wildcard cert or Let's Encrypt
- Demo URL: `acme.staging.ourapp.com`

### What We Explicitly Do Not Build

| Item                                                | Why deferred                                      |
| --------------------------------------------------- | ------------------------------------------------- |
| Self-serve tenant provisioning UI                   | Manual seed is sufficient for one tenant          |
| Per-tenant RBAC                                     | No role management needed for demo                |
| Audit logging                                       | Out of scope; describe approach verbally in demo  |
| Multi-IdP / generic SAML config UI                  | One hardcoded config works for demo               |
| Notification/NotificationDigest `tenantId` migration | Scoped through user relation; not needed for demo |
| Production deployment                               | Demo runs on staging                              |

### Open Dependencies (need answers before starting)

1. **IdP metadata from the prospect** — we need their SAML entity ID, SSO URL, and signing certificate to configure `SamlConfig`. Without this, SAML login cannot be tested end-to-end.
2. **Staging domain + DNS access** — confirm we can add `*.staging.ourapp.com` or equivalent.
3. **Demo content** — do we seed realistic data (their logo, brand colors, example notifications) or use placeholders?

### Demo Day Scope vs. Full Architecture — Explicit Gaps to Communicate

When presenting the demo, we should proactively name what's prototype vs. production-ready:

- Tenant provisioning is manual today; self-serve is roadmapped
- SAML is configured for one IdP; multi-IdP support is in scope for GA
- RBAC data model exists; management UI is not built yet
- Audit logging approach is designed; implementation is post-demo
- Row-level isolation is in place; we'd evaluate compliance requirements before committing to separate-database isolation
