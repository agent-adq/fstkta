import { Request, Response, NextFunction } from 'express';
import { prisma } from '$prisma/client';
import { NotificationQueries } from '$queries/notification.queries';

// NOTIFICATIONS_REVIEW: [Medium] Rather than just removing the `DEPRECATED` note, refactor this controller to use
// the service layer across the board - that is the actual fix. Once done, remove the deprecated marker.
// This establishes clean boundaries/contracts/responsibilities across the server.

// DEPRECATED - use services in controllers instead of
// direct/inline code executions of e.g. prisma calls
export class NotificationsController {
  private notificationQueries: NotificationQueries;

  constructor() {
    this.notificationQueries = new NotificationQueries();
  }

  /**
   * POST /api/notifications
   */
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // NOTIFICATIONS_REVIEW: [High] No input validation on req.body - `message` and `type` are passed directly
      // to Prisma with no sanitization or presence check. Use a Zod schema consistent with the rest of the app.
      // NOTIFICATIONS_REVIEW: [Medium] Support `create` in service - replace implementation with service call
      const notification = await prisma.notification.create({
        data: {
          userId: req.user!.id,
          message: req.body.message,
          type: req.body.type,
        },
      });

      res.json(notification);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/notifications
   * Get all notifications for authenticated user
   */
  async getForUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // NOTIFICATIONS_REVIEW: [Medium] Support `getForUser`/`getByUser` (see note above) in service — replace implementation with service call. Also, fail 
      // fast if user.id is not present. 
      const notifications = await this.notificationQueries.getNotificationsForUser(req.user!.id);
      res.json(notifications);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/notifications/unread-count
   * Get unread notification count for authenticated user
   */
  async getUnreadCount(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // NOTIFICATIONS_REVIEW: [Medium] Support `getUnreadCount` in service — replace implementation with service call. Also, fail 
      // fast if user.id is not present. 
      const count = await prisma.notification.count({
        where: {
          userId: req.user!.id,
          readAt: null,
        },
      });
      res.json({ count });
    } catch (error) {
      next(error);
    }
  }
}
