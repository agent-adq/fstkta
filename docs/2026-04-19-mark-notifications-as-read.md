# Mark Notifications as Read

**Date:** 2026-04-19  
**Status:** Planned

## Overview

Implement backend functionality for users to mark notifications as read — both individually and in bulk. Wire the existing `NotificationService.markAsRead` method (currently unused) to HTTP endpoints, and begin establishing the controller/service/repository architecture for the notifications domain by introducing `NotificationRepository` scoped to the new read functionality.

## Background

- `NotificationService.markAsRead(notificationId)` already exists but has no route.
- Bulk-read logic exists in `NotificationModel.markAllAsRead` (deprecated, unused).
- `NotificationsController` is explicitly marked `DEPRECATED` — it uses direct Prisma calls and `NotificationQueries` rather than the service layer.
- The target pattern is `UsersController` → `UserService` → `UserRepository`: controllers inject services, services delegate data access to repositories, no direct Prisma outside of repositories. Existing handlers (`getForUser`, `getUnreadCount`, `create`) will be migrated to this pattern in a follow-up.

## Goals

1. Expose "mark single notification as read" via a new route.
2. Expose "mark all notifications as read" via a new route.
3. Introduce `NotificationRepository` scoped to the new read operations, establishing the pattern for future work.
4. Close an authorization gap: verify notification ownership before mutating.

## Out of Scope

- Removing `NotificationModel` or `NotificationQueries` (deprecated cleanup is a separate task).
- Migrating existing handlers (`getForUser`, `getUnreadCount`, `create`) to the repository pattern (follow-up task). Note: `NotificationMapper.toDTO` is implemented to satisfy `BaseMapper` but is unused until `getForUser` is migrated to return mapped DTOs rather than raw Prisma records.
- Frontend changes.
- Push/real-time read-state sync.

---

## Plan

### Step 1 — Create `NotificationMapper`

**File:** `backend/src/mappers/notification.mapper.ts` _(new)_

Following `UserMapper`, map between the Prisma `Notification` record and `NotificationEntity`. Required by the repository.

```ts
export type NotificationMapperToDomainParams = {
  dbNotification: Notification;
};

export class NotificationMapper extends BaseMapper<...> {
  toDomain({ dbNotification }: NotificationMapperToDomainParams): NotificationEntity {
    return new NotificationEntity({
      id: dbNotification.id,
      userId: dbNotification.userId,
      message: dbNotification.message,
      type: dbNotification.type,
      readAt: dbNotification.readAt,
      createdAt: dbNotification.createdAt,
      updatedAt: dbNotification.updatedAt ?? dbNotification.createdAt,
    });
  }
}
```

> Note: The `Notification` Prisma model has no `updatedAt` column. The mapper will fall back to `createdAt` for the `BaseEntity` field until the schema is updated — keep this consistent with `NotificationEntity`.

---

### Step 2 — Create `NotificationRepository`

**File:** `backend/src/repositories/notification.repository.ts` _(new)_

Mirrors `UserRepository`. Accepts a `PrismaClient` via constructor injection. All Prisma access for notifications lives here — the service will call the repository instead of Prisma directly.

Only the methods needed for the new read functionality:

```ts
export class NotificationRepository {
  constructor(private readonly prisma: PrismaClient) {
    this.mapper = new NotificationMapper();
  }

  async findById(id: string): Promise<NotificationEntity | null>
  async markAsRead(id: string): Promise<NotificationEntity>
  async markAllAsRead(userId: string): Promise<{ count: number }>
}
```

`markAsRead` and `markAllAsRead` set `readAt: new Date()`. Ownership checks are the service's responsibility, not the repository's.

---

### Step 3 — Update `NotificationService`

**File:** `backend/src/services/notification.service.ts`

Inject `NotificationRepository` via constructor. Existing methods (`send`) are left untouched — only the new read methods are wired through the repository.

#### 3a. Fix `markAsRead` — add ownership check and delegate to repository

```ts
async markAsRead(notificationId: string, userId: string): Promise<NotificationEntity> {
  const notification = await this.repository.findById(notificationId);

  if (!notification || notification.userId !== userId) {
    throw new NotFoundError('Notification not found');
  }

  // Idempotent — already read
  if (notification.isRead) return notification;

  return this.repository.markAsRead(notificationId);
}
```

#### 3c. Add `markAllAsRead`

```ts
async markAllAsRead(userId: string): Promise<{ count: number }> {
  return this.repository.markAllAsRead(userId);
}
```

---

### Step 4 — Rewrite `NotificationsController`

**File:** `backend/src/controllers/notifications/index.ts`

Add `NotificationService` injection and the two new handlers. Existing handlers (`create`, `getForUser`, `getUnreadCount`) are left as-is.

**New handlers:**

**`markAsRead`** — `PATCH /:id/read`
- Calls `notificationService.markAsRead(req.params.id, req.user!.id)`
- Returns the updated `NotificationEntity` with `200`.

**`markAllAsRead`** — `PATCH /read-all`
- Calls `notificationService.markAllAsRead(req.user!.id)`
- Returns `{ count: N }` with `200`.

Constructor shape:

```ts
export type NotificationsControllerParams = {
  notificationService?: NotificationService;
};

export class NotificationsController {
  private readonly notificationService: NotificationService;

  constructor(params: NotificationsControllerParams = {}) {
    this.notificationService = params.notificationService ?? new NotificationService();
  }
}
```

---

### Step 5 — Add Routes

**File:** `backend/src/routes/notifications.router.ts`

`read-all` must be registered **before** `/:id/read` so Express doesn't treat the literal string `read-all` as a notification ID.

```ts
router.patch('/read-all', controller.markAllAsRead);
router.patch('/:id/read', controller.markAsRead);
```

Final router:

```
GET    /              → getForUser
GET    /unread-count  → getUnreadCount
POST   /              → create
PATCH  /read-all      → markAllAsRead
PATCH  /:id/read      → markAsRead
```

---

### Step 6 — Add Tests

Tests live in `**/specs/**/*.spec.ts` and run with `pnpm test`.

**File:** `backend/src/services/specs/notification.service.spec.ts` _(new)_

The service is the core of the new logic and the right layer to test — it owns the ownership check, idempotency, and delegation to the repository. Mock the repository so tests stay fast and don't need a database.

Cases to cover:

**`markAsRead`**
- Marks an unread notification as read and returns the updated entity
- Returns the existing entity unchanged when already read (idempotency)
- Throws `NotFoundError` when the notification does not exist
- Throws `NotFoundError` when the notification belongs to a different user

**`markAllAsRead`**
- Calls `repository.markAllAsRead` with the correct `userId` and returns `{ count }`
- Returns `{ count: 0 }` when there are no unread notifications

**File:** `backend/src/repositories/specs/notification.repository.spec.ts` _(new)_

Test the two write methods against a mocked Prisma client to verify the correct queries are issued.

Cases to cover:

**`markAsRead`**
- Calls `prisma.notification.update` with `{ readAt: new Date() }` and returns a mapped `NotificationEntity`

**`markAllAsRead`**
- Calls `prisma.notification.updateMany` scoped to `{ userId, readAt: null }` and returns `{ count }`

---

## Error Handling

| Scenario | Behaviour |
|---|---|
| Notification not found | `NotFoundError` (404) |
| Notification belongs to another user | `NotFoundError` (404) — same response to prevent ID enumeration |
| Already read | Idempotent — return existing entity, no error |
| `markAllAsRead` with 0 unread | Returns `{ count: 0 }`, no error |

---

## Files Changed

| File | Change |
|---|---|
| `backend/src/mappers/notification.mapper.ts` | New — maps Prisma record → `NotificationEntity` |
| `backend/src/repositories/notification.repository.ts` | New — all Prisma data access for notifications |
| `backend/src/services/notification.service.ts` | Inject repository; add `markAllAsRead`; fix `markAsRead` |
| `backend/src/controllers/notifications/index.ts` | Inject `NotificationService`; add `markAsRead` and `markAllAsRead` handlers |
| `backend/src/routes/notifications.router.ts` | Add `PATCH /read-all` and `PATCH /:id/read` |
| `backend/src/services/specs/notification.service.spec.ts` | New — service unit tests for `markAsRead` and `markAllAsRead` |
| `backend/src/repositories/specs/notification.repository.spec.ts` | New — repository unit tests for `markAsRead` and `markAllAsRead` |
