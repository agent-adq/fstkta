import { BaseEntity } from './base.entity';

// NOTIFICATIONS_REVIEW: [Medium] This is an internal constructor contract, and should not be exported.
// Not exporting it enforces using the `NotificationEntity` class below elsewhere.
export type NotificationEntityData = {
  id: string;
  userId: string;
  message: string;
  // NOTIFICATIONS_REVIEW: [Medium] Consider making `type` a union of specific strings, or an enum, rather than a freeform
  // string. This allows us to leverage the type in the codebase for specific notification type handling,
  // and is also helpful for analytics/data cleanliness. This assumes that in practice, there are in fact a defined
  // set of notification "types".
  type: string;
  readAt: Date | null;
  createdAt: Date | string;
  // NOTIFICATIONS_REVIEW: [High] The Notification Prisma model does not have an `updatedAt` field, making this
  // entity impossible to construct from a raw DB record without fabricating a value. Either add `updatedAt` to the
  // schema, or remove it from this type (and from BaseEntityData if appropriate).
  updatedAt: Date | string;
};

export class NotificationEntity extends BaseEntity {
  userId: string;
  message: string;
  type: string;
  readAt: Date | null;

  // NOTIFICATIONS_REVIEW: [Medium] Consider making properties other than `readAt` read only, unless they explicitly need
  // to be mutable after instantiation.
  constructor(data: NotificationEntityData) {
    super(data);
    this.userId = data.userId;
    this.message = data.message;
    this.type = data.type;
    this.readAt = data.readAt;
  }

  get isRead(): boolean {
    return this.readAt !== null;
  }
}
