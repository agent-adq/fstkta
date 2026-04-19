import { Notification as DbNotification } from '$prisma/client';
import { NotificationEntity } from '$entities/notification.entity';
import { NotificationDTO } from '$dtos/notification.dto';
import { BaseMapper } from './base.mapper';

export type NotificationMapperToDomainParams = {
  dbNotification: DbNotification;
};

export type NotificationMapperToDtoParams = {
  entity: NotificationEntity;
};

export class NotificationMapper extends BaseMapper<
  NotificationEntity,
  NotificationDTO,
  NotificationMapperToDomainParams,
  NotificationMapperToDtoParams
> {
  toDomain({ dbNotification }: NotificationMapperToDomainParams): NotificationEntity {
    return new NotificationEntity({
      id: dbNotification.id,
      userId: dbNotification.userId,
      message: dbNotification.message,
      type: dbNotification.type,
      readAt: dbNotification.readAt,
      createdAt: dbNotification.createdAt,
      // Notification has no updatedAt column — fall back to createdAt
      updatedAt: dbNotification.createdAt,
    });
  }

  toDTO({ entity }: NotificationMapperToDtoParams): NotificationDTO {
    return {
      id: entity.id,
      userId: entity.userId,
      message: entity.message,
      type: entity.type,
      readAt: entity.readAt,
      createdAt: entity.createdAt,
    };
  }
}
