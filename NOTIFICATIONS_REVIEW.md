# Notifications Review

## Comprehensive Audit

### Priority: High

**1. `NotificationEntity.updatedAt` does not exist on the Prisma model**
`NotificationEntityData` (via `BaseEntityData`) requires an `updatedAt` field, but the `Notification` Prisma model has no `updatedAt` column. This makes `NotificationEntity` impossible to construct from a raw DB record without fabricating a value. Either add `updatedAt @updatedAt` to the schema, or remove it from the entity data type. A good practice is to create the database entry with the same `createdAt` and `updatedAt` values, and then just update the latter when changed.
*Files: `notification.entity.ts`, `schema.prisma`, `base.entity.ts`*

**2. Discovery service scans for `.ts` files — finds nothing in compiled output**
`scanForHandlers` and `scanForEvents` look for `.handler.ts` and `.event.ts` extensions. After `pnpm build` (SWC compilation), all files are `.js`. Discovery silently registers zero handlers and events in production — no events are handled, no error is thrown. Fix by checking both extensions based on `__filename`'s extension at runtime.
*File: `discovery.service.ts`*

**3. `markAsRead` exists in the service but is not exposed via any route**
`NotificationService.markAsRead()` is implemented and correct, but no route or controller method calls it. Users have no way to mark notifications as read via the API.
*Files: `notification.service.ts`, `notifications.router.ts`*

**4. No input validation on the `POST /notifications` controller**
`req.body.message` and `req.body.type` are passed directly to Prisma with no presence check or sanitization. This should use Zod schemas for validation, like other write operations do.
*File: `notifications/index.ts`*

**5. N+1 query in `getNotificationsWithDetailsForUser`**
The method fetches all notifications for a user, then runs a separate `findUnique` for each notification's user inside a loop — O(n) DB queries for n notifications. This should use a Prisma `include: { user: true }` or a single join query. The method is also not called from anywhere, but should be fixed before use.
*File: `notification.queries.ts`*

---

### Priority: Medium

**6. Three competing data access implementations with no clear owner**
`NotificationModel` (static class), `NotificationQueries`, and `NotificationService` all perform overlapping notification operations. The controller uses all three in the same file. `NotificationModel` and `NotificationQueries` should be deleted; everything should go through `NotificationService`.
*Files: `notification.model.ts`, `notification.queries.ts`, `notifications/index.ts`*

*NOTE: As a general piece of feedback here, we should implement a controller --> service --> repository pattern for notifications, with clean boundaries and separation of concerns.*

**7. `NotificationEntity` is never instantiated**
The entity layer exists but is completely bypassed — controllers and services return raw Prisma records directly. All API responses expose the raw DB schema rather than a controlled domain model. The entity (or a DTO) should be the shape returned from the service layer.
*Files: `notifications/index.ts`, `notification.service.ts`*

**8. `NotificationEntityData` is exported unnecessarily**
This type is an internal constructor contract. Nothing outside `notification.entity.ts` needs to reference it, and we should enforce that consumers work with `NotificationEntity` instances. Remove the `export`.
*File: `notification.entity.ts`*

**9. Entity properties should be `readonly` except `readAt`**
`userId`, `message`, and `type` have no reason to change after construction. Marking them `readonly` makes the intent explicit and prevents accidental mutation.
*File: `notification.entity.ts`*

**10. `notification.type` is an unvalidated freeform string**
The field accepts any string with no enforcement. The seed file defines five types (`user_created`, `user_updated`, `user_deleted`, `system_alert`, `reminder`) but these are not reflected anywhere in the application code. Define a TypeScript union or enum and validate against it at the controller boundary.
*Files: `notification.entity.ts`, `notifications/index.ts`, `notification.service.ts`*

**11. `catch` in `NotificationService.send()` just rethrows**
A catch block that only logs and rethrows adds noise without value. Either handle the error meaningfully (retry, transform to a domain error) or remove the try/catch and let it propagate. Also inconsistent — `markAsRead` has no try/catch at all.
*File: `notification.service.ts`*

**12. `MAX_RETRIES` and `RETRY_DELAY` are defined but never used**
Dead code. Either implement retry logic or remove these constants.
*File: `notification.service.ts`*

**13. Events dropped silently on handler failure**
When `handler.handle(event)` throws, the error is logged and the event is permanently discarded — no retry, no dead-letter queue. The TODO acknowledges this. For user-facing workflows (like onboarding), a dropped event means the user never gets onboarded.
*File: `events.emitter.ts`*

**14. `markAllAsRead` exists only in the deprecated model and is unexposed**
Batch mark-as-read is useful functionality that lives in `NotificationModel.markAllAsRead()` but is not wired to any route or service method. Should be moved to `NotificationService` and exposed.
*File: `notification.model.ts`*

**15. `getUnreadCountForUsers` parameter type is `string` not `string[]`**
The method is named for plural user IDs but typed as a single `string`. This is unimplemented anyway, but the signature should be `string[]` to match the intent.
*File: `notification.queries.ts`*

**16. `getForUser` and `getUnreadCount` don't fail fast on missing user**
Both controller methods use `req.user!.id` with a non-null assertion but have no guard clause. If the auth middleware fails to populate `req.user`, the assertion silently passes `undefined` to the query rather than returning an early 401/400. Both methods should check for `req.user` presence and fail fast before hitting the DB.
*File: `notifications/index.ts`*

**17. No idempotency tracking on event handlers**
`BaseEventHandler` documents that handlers should be idempotent and the emitter restores `event.id` for this purpose, but no processed-event store exists. Duplicate events (on retry) would execute handlers twice.
*Files: `base.handler.ts`, `events.emitter.ts`*

---

### Priority: Low

**18. No TTL or cleanup policy for notifications**
Notifications accumulate indefinitely. There is no `deletedAt`, no cleanup cron, and no archive strategy. For high-volume users this grows unbounded. A TTL policy (e.g. hard-delete read notifications older than 90 days) or soft-delete pattern should be considered.
*File: `schema.prisma`*

**19. In-process JSON serialize/deserialize in `EventsEmitter`**
Events are serialized to JSON and immediately deserialized in the same process. This is forward-compatible with an external message bus but adds overhead with no current benefit.
*File: `events.emitter.ts`*

**20. `generateDailyDigests` is completely unimplemented**
The cron endpoint returns a placeholder. The `NotificationDigest` table exists in the schema but is never written to. The GROQ API key is present in `.env`, suggesting AI summarization was planned. This is scope-dependent but worth tracking.
*File: `cron/index.ts`*

**21. `NotificationService` is missing `getForUser` and `getUnreadCount` methods**
The service only has `send()` and `markAsRead()`. `getForUser` and `getUnreadCount` are handled directly in the controller via Prisma and the deprecated query layer rather than being owned by the service. All notification operations should live in the service.
*File: `notification.service.ts`*

**22. Generic validation error gives no indication of which field failed**
`throw new Error('Missing required fields')` is thrown but the missing field is never logged or captured. Since this happens before the try/catch block it won't be caught internally either — it propagates to the controller's `next(error)`. Log the specific field server-side at minimum.
*File: `notification.service.ts`*

**23. Unnecessary field spreading in `prisma.notification.create`**
`data: { userId: data.userId, message: data.message, type: data.type }` manually re-maps fields that already match `NotificationServiceSendParams`. Can pass `data` directly. If the type ever gains fields that shouldn't be persisted, explicit picking would be warranted — but not yet.
*File: `notification.service.ts`*

**24. Route method name `getForUser` is non-idiomatic**
`getByUser` is the more conventional REST naming. Minor nit but worth standardising across controllers.
*File: `notifications.router.ts`*

**25. `GET /unread-count` route doesn't communicate it's scoped to the authenticated user**
The endpoint filters by `req.user!.id` but nothing in the route or method name signals that. A reader of the router alone would assume it returns a system-wide total. Rename or add a comment to clarify scope.
*File: `notifications.router.ts`*

**26. No tests**
No test files exist for any notification service, controller, query, or model. Given the number of edge cases (unread count, mark-as-read, N+1 queries) this is a gap for a production system.

---

## File Map

### Database Layer

| File                                                              | Role                                                                                                                                                |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| backend/prisma/schema.prisma                                      | Defines `Notification` and `NotificationDigest` models. `Notification.readAt` (nullable DateTime) is the read/unread mechanism — null means unread. |
| backend/prisma/migrations/20251022142517_add_notification_digest/ | Adds the `NotificationDigest` table. The initial migration contains the base `Notification` schema.                                                 |

---

### Domain Layer

| File                                        | Role                                                                                                                                                             |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| backend/src/entities/notification.entity.ts | Domain model. Wraps the Prisma record and exposes a computed `isRead` getter (`readAt !== null`). The only clean, non-deprecated file in the notification stack. |

---

### Data Access Layer

| File                                        | Role                                                                                                                                                                                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| backend/src/queries/notification.queries.ts | **Deprecated.** Legacy read-only query layer. `getNotificationsForUser` works but returns raw Prisma records. `getNotificationsWithDetailsForUser` has an N+1 bug. `getUnreadCountForUsers` is unimplemented. Still used by the controller. |
| backend/src/models/notification.model.ts    | **Deprecated.** Legacy static model class. Has `markAsRead()` and `markAllAsRead()`. Bypasses the service layer entirely. Not referenced anywhere in routes or controllers.                                                                 |

---

### Business Logic Layer

| File                                         | Role                                                                                                                                                                                                                               |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| backend/src/services/notification.service.ts | The intended active service. `send()` creates a notification, `markAsRead()` sets `readAt`. Calls Prisma directly — no repository. Has unused `MAX_RETRIES` and `RETRY_DELAY` constants. `markAsRead()` is not wired to any route. |

---

### API Layer

| File                                           | Role                                                                                                                                                                                      |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| backend/src/controllers/notifications/index.ts | **Marked deprecated.** `create` calls Prisma directly, `getForUser` uses the deprecated query layer, `getUnreadCount` calls Prisma directly. All three access patterns mixed in one file. |
| backend/src/routes/notifications.router.ts     | Mounts controller methods: `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications`. No mark-as-read route exists.                                                  |

---

### Background Jobs

| File                                  | Role                                                                                                                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| backend/src/controllers/cron/index.ts | Houses `generateDailyDigests()` — stubbed, returns a placeholder. Intended to populate `NotificationDigest` but unimplemented.                                      |
| backend/src/routes/cron.router.ts     | Mounts `POST /cron/daily-digest` → `generateDailyDigests()`. Registered as a `background` service route (only active when `SERVICE=background` or `SERVICE=local`). |

---

### Event System (Notification-adjacent)

| File                                                     | Role                                                                                                                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| backend/src/events/events.emitter.ts                     | Singleton event bus. Publishes domain events asynchronously. Has a TODO for dead letter queue / error handling. No notification-specific events are published here. |
| backend/src/events/events.registry.ts                    | Registers event classes and handlers, prevents duplicates.                                                                                                          |
| backend/src/events/discovery.service.ts                  | Auto-discovers `.event.ts` and `.handler.ts` files at startup and registers them.                                                                                   |
| backend/src/events/handlers/user/user-created.handler.ts | On `UserCreatedEvent`, starts the Temporal `UserOnboardingWorkflow`. Does not create or send any notifications.                                                     |

---

### Temporal Workflows (Notification-adjacent)

| File                                                          | Role                                                                                                                                    |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| backend/src/temporal/workflows/user-onboarding.workflow.ts    | Orchestrates user onboarding: creates settings, then sends a follow-up email after 24h. Does not interact with the notification system. |
| backend/src/temporal/activities/user-onboarding.activities.ts | Implements the activities called by the workflow. Neither activity touches notifications.                                               |

---

## Relationship Diagram

```
HTTP Request
     │
     ▼
notifications.router.ts
     │
     ▼
notifications/index.ts (controller) ← deprecated
     ├── calls Prisma directly          (getUnreadCount, create)
     ├── calls notification.queries.ts  (getForUser) ← deprecated, N+1 bug
     │       └── returns raw Prisma records, N+1 bug, unimplemented methods
     └── calls notification.service.ts  (create only)
             └── calls Prisma directly
             └── has markAsRead() — not wired to any route

notification.model.ts ← deprecated, unreferenced
     └── has markAsRead() + markAllAsRead() — not wired to any route

notification.entity.ts ← active, but never instantiated anywhere

NotificationDigest
     └── cron.router.ts → cron/index.ts → generateDailyDigests() → STUB
```

---

## Missing Components

- No notification repository (service and controller access Prisma directly)
- No notification DTO (raw Prisma records returned from API, exposing DB schema)
- No mark-as-read or mark-all-as-read route
- No notification domain events (`NotificationCreatedEvent`, etc.)
- No tests
