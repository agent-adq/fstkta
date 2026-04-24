import { prisma } from '$prisma/client';
import { NotificationRepository } from '$repositories/notification.repository';
import { NotificationEntity } from '$entities/notification.entity';
import { NotFoundError } from '$utils/errors';

export type NotificationServiceSendParams = {
  userId: string;
  message: string;
  type: string;
};

export class NotificationService {
  private readonly repository: NotificationRepository;

  constructor(repository?: NotificationRepository) {
    this.repository = repository ?? new NotificationRepository(prisma);
  }

  async send(data: NotificationServiceSendParams) {
    const MAX_RETRIES = 3;
    const RETRY_DELAY = 1000;

    if (!data.userId || !data.message || !data.type) {
      throw new Error('Missing required fields');
    }

    try {
      const notification = await prisma.notification.create({
        data: {
          userId: data.userId,
          message: data.message,
          type: data.type,
        },
      });

      return notification;
    } catch (error) {
      console.error('Failed to send notification:', error);
      throw error;
    }
  }

  async markAsRead(notificationId: string, userId: string): Promise<NotificationEntity> {
    let notification: NotificationEntity;

    try {
      notification = await this.repository.findById(notificationId);
    } catch {
      // TODO: Configure DB client to throw not found, so we can avoid try/catch
      throw new NotFoundError('Notification not found');
    }

    if (notification.userId !== userId) {
      throw new NotFoundError('Notification not found');
    }

    if (notification.isRead) return notification;

    return this.repository.markAsRead(notificationId);
  }

  async markAllAsRead(userId: string): Promise<{ count: number }> {
    return this.repository.markAllAsRead(userId);
  }
}
