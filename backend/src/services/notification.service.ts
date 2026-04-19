import { prisma } from '$prisma/client';

export type NotificationServiceSendParams = {
  userId: string;
  message: string;
  type: string;
};

export class NotificationService {
  // NOTIFICATIONS_REVIEW: [Medium] Add missing methods - `create`, `getForUser`, `getUnreadCount`
  
  async send(data: NotificationServiceSendParams) {
    // NOTIFICATIONS_REVIEW: [Low] retries not implemented
    const MAX_RETRIES = 3;
    const RETRY_DELAY = 1000;

    if (!data.userId || !data.message || !data.type) {
      // NOTIFICATIONS_REVIEW: [Low] Using a generic error message may be a choice to limit what gets exposed to the client, but it would
      // be helpful to log or capture somewhere what field(s) are actually missing.
      throw new Error('Missing required fields');
    }

    try {
      const notification = await prisma.notification.create({
        // NOTIFICATIONS_REVIEW: [Low] `data` input schema matches what gets created and passed to `create` here, so there is no need to
        // pick and assign individual fields. Can simply pass `{ data }` as the first argument to `create`.
        data: {
          userId: data.userId,
          message: data.message,
          type: data.type,
        },
      });

      return notification;
    } catch (error) {
      // NOTIFICATIONS_REVIEW: [Medium] Using a catch block just to rethrow an error is typically an anti-pattern. The consistent wrapping/logging
      // may make it worthwhile here, but seeing as we only have 2 points of failure, it's worth discussing. It's also inconsistent with error
      // handling below in `markAsRead`
      console.error('Failed to send notification:', error);
      throw error;
    }
  }

  async markAsRead(notificationId: string) {
    const notification = await prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!notification) {
      throw new Error('Notification not found');
    }

    return prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }
}
