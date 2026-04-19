Hi Marcus,

Very exciting to hear! I have some free time and can spearhead this work. I'm including my recommendation on how to approach this, as well as assumptions I've made (that I'd love your feedback on), tradeoffs we'll have to accept given the tight turnaround, and a few questions I'd appreciate clarity on before we kick off.

**TL;DR:** Multi-tenancy is a significant architectural change to our current codebase — the full requirements as stated are realistically 8–12 weeks of work. However, I believe we can put together a compelling demo by Friday that shows the *shape* of a multi-tenant product, with a clear roadmap for the rest, and that should be enough to unblock the deal.

**One thing to flag upfront:** everything below assumes their legal/compliance team is evaluating architecture direction — i.e., that they want to see we've thought it through, not that they're running a technical audit. If they're checking for SOC 2, data residency, or pen testing the environment, no demo we ship by Friday will satisfy them regardless of how good it looks. Worth confirming this before we commit to the week's work.

---

### Recommended Approach & Why

Given the 5-day constraint, I'd recommend a **demo-first, architecture-honest strategy**:

1. **Friday's demo target:** A working prototype that demonstrates tenant isolation in practice — one "tenant" (their company) with its own branded UI, scoped data, and a user logging in via SSO (SAML 2.0). This is achievable if we scope ruthlessly.

2. **What we actually build this week:**
   - A `Tenant` model + `tenantId` added to `User` (and inherited by `Notification`/`NotificationDigest` through the user relation) — the foundational data isolation primitive
   - A `SamlConfig` table per tenant (entity ID, SSO URL, certificate) and a SAML 2.0 integration via `passport-saml` scoped to their IdP specifically, not a generic multi-IdP system
   - `TenantResolver` middleware that reads subdomain → resolves `Tenant` → attaches `req.tenant`, scoping all downstream queries
   - The SAML callback sets a short-lived signed session cookie encoding `(userId, tenantId)` — `authMiddleware` is extended to read this cookie alongside the current header stub, rather than replacing it entirely (swapping auth infrastructure mid-sprint is the highest-risk item and blocks everything else if it breaks)
   - Tenant-scoped `UserRepository` lookups and a `TenantQueries` class for branding config (logo, primary color)
   - A one-off seed script to manually provision the prospect's tenant and SAML config
   - A single staging subdomain (e.g. `acme.staging.ourapp.com`) with SSL

3. **What we defer and communicate clearly in the demo:**
   - Full self-serve tenant provisioning (we onboard them manually for now)
   - Tenant-specific RBAC (the data model will exist, but there's no management UI)
   - Audit logging (we describe the design approach; implementation is post-demo)
   - Complete subdomain automation / SSL provisioning (manual DNS for the demo)

I'd frame the demo as "here is multi-tenancy working for your organization specifically" rather than "here is a fully-built multi-tenant platform."

---

### Assumptions I've Made

- The prospect's IdP is something standard (Okta, Azure AD, Google Workspace) — SAML 2.0 integration with an unknown/custom IdP in 5 days is very high risk
- "Data isolation" means row-level tenant scoping (all queries filter by `tenantId`) — not separate databases or schemas per tenant, which would be significant additional work
- We control the DNS / hosting environment and can add a wildcard subdomain + SSL cert for staging within a day
- Their legal/compliance team is evaluating *architecture and direction*, not running a security audit — a prototype is acceptable for the demo, not production hardening
- "Working demo" means a hosted staging environment they can actually click through — not a local dev build or slides, and not something production-ready
- The deal closing is contingent on a *positive* demo impression, not on the full feature set being shipped to production by Friday

---

### Tradeoffs

| Decision                                                                              | What we gain                                | What we give up                                                                       |
| ------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------- |
| Row-level tenant isolation (vs. separate DB per tenant)                               | Shippable in days; simpler ops              | Less "complete" isolation; may not satisfy strict compliance audits long-term         |
| Single hardcoded SAML integration for the demo                                        | Works reliably Friday                       | Not reusable for other tenants without more engineering                               |
| `Notification`/`NotificationDigest` scoped through user relation (no direct `tenantId`) | No additional migrations or query changes | Slightly less efficient at scale; direct `tenantId` is the right long-term approach   |
| Manual tenant provisioning via seed script                                            | No provisioning UI to build                 | Doesn't scale; we'd need to revisit before general availability                       |
| Skip audit logging for now                                                            | Saves ~3–5 days                             | It's on their requirement list — need to set expectations clearly                     |
| Skip per-tenant RBAC UI                                                               | Saves ~2–3 weeks                            | Role data model exists; manageable by engineers only, not tenant admins               |

The biggest tradeoff is overall: **we are building a demo, not a product**. The architecture we lay down this week (tenant model, subdomain middleware, SAML, JWT auth) will be real and reusable, but it's scaffolding — not a finished building. The prospect needs to understand that the path from Friday's demo to production-ready is a roadmap conversation, not a flip of a switch. If we oversell this and they expect to onboard their 500 users in two weeks, we'll have a very different problem on our hands.

---

### Open Dependencies — Need Answers Before We Start

These are blockers. The earlier we have them, the less risk heading into Friday:

1. **IdP metadata from the prospect** — we need their SAML entity ID, SSO URL, and X.509 signing certificate to configure the integration. Without this, SAML login cannot be tested end-to-end. Who is their IT/SSO admin contact and how quickly can they turn this around?
2. **Staging domain + DNS access** — we need to confirm we can add `*.staging.ourapp.com` (or equivalent) and that SSL is covered by an existing wildcard cert or Let's Encrypt automation.
3. **Demo content** — do we seed realistic data (their actual logo, brand colors, example notifications) or use placeholders? Realistic content makes a meaningfully better impression.

---

### Outstanding Questions

1. **What exactly constitutes a "working demo"?** Does the prospect need to log in themselves via SSO with their real credentials, or is a simulated/pre-seeded login sufficient? Can we show a recording or do they need live, interactive access?

2. **Which requirements are table-stakes vs. directional for Friday?** For example, is audit logging something their legal team will look for in the demo, or is it enough to describe the approach? Same for per-tenant RBAC management UI.

3. **What's the production timeline expectation?** If we close the deal Friday, when do they expect to actually *use* this in production? This determines how much technical debt we're taking on by building a demo-quality implementation now.

4. **Is there budget to bring in a managed auth platform (Auth0, Clerk, etc.)?** The custom SAML + JWT approach is doable but is the riskiest item on the build list. Auth0 or Clerk handle SAML federation, multi-tenant isolation, and RBAC out of the box — dropping in a solution like this could cut the auth/RBAC work from ~2 weeks to ~2 days, and meaningfully de-risk Friday. If we already have a contract, even better. If not, the cost is likely worth it given the deal size.

5. **Is multi-tenancy on the near-term roadmap regardless of this deal?** Knowing this helps me right-size the architecture — there's a meaningful difference between building a foundation we'll extend for 10 more tenants vs. a tight integration scoped to one. Either is valid, but it changes the approach.

---

### What We Say During the Demo

I'd recommend proactively naming what's prototype vs. production-ready rather than waiting to be asked:

- Tenant provisioning is manual today; self-serve onboarding is roadmapped
- SAML is configured for one IdP; multi-IdP support is in scope for GA
- RBAC data model exists; management UI is not built yet
- Audit logging is designed; implementation is scheduled post-demo
- Row-level isolation is in place; we'd evaluate compliance requirements before committing to separate-database isolation

This turns potential weaknesses into evidence of architectural maturity — we've thought it through, we know what's done and what isn't, and we have a plan.

---

Let me know your thoughts, and happy to jump on a call today to align before I start estimating the work more concretely. I want to make sure we're setting the right expectations with the prospect so we can actually close — and keep — this deal.

Bryn
