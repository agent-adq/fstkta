import { PrismaClient } from '$prisma/client';
import { NotificationEntity } from '$entities/notification.entity';
import { NotificationMapper } from '$mappers/notification.mapper';
import { NotFoundError } from '$utils/errors';

export class NotificationRepository {
  private readonly mapper: NotificationMapper;

  constructor(private readonly prisma: PrismaClient) {
    this.mapper = new NotificationMapper();
  }

  async findById(id: string): Promise<NotificationEntity> {
    const notification = await this.prisma.notification.findUnique({
      where: { id },
    });

    if (!notification) throw new NotFoundError('Notification not found');
    
    return this.mapper.toDomain({ dbNotification: notification });
  }

  async markAsRead(id: string): Promise<NotificationEntity> {
    const notification = await this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date() },
    });

    return this.mapper.toDomain({ dbNotification: notification });
  }

  async markAllAsRead(userId: string): Promise<{ count: number }> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });

    return { count };
  }
}
