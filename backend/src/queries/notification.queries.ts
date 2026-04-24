import { prisma } from '$prisma/client';

// NOTIFICATIONS_REVIEW: [Medium] Unless there are versioning reasons to not yet remove this deprecated code (ie, the FE is migrating and we
// need it for backwards compatibility or a mobile app), replace the implementation in the notification controller with the
// new implementation.
// DEPRECATED 
export class NotificationQueries {
  async getNotificationsForUser(userId: string) {
    // OLD PATTERN - No DTO mapping
    return prisma.notification.findMany({
      where: { userId },
    });
  }

  async getNotificationsWithDetailsForUser(userId: string) {
    const notifications = await prisma.notification.findMany({
      where: { userId },
    });
    for (const notification of notifications) {
      const user = await prisma.user.findUnique({
        where: { id: notification.userId },
      });
      (notification as any).user = user;
    }

    return notifications;
  }

  async getUnreadCountForUsers(userIds: string) {
    // TODO: Return count of unread notifications for the given userIds as a map
  }
}
