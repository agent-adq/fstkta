import { NotificationService } from '$services/notification.service';
import { NotificationRepository } from '$repositories/notification.repository';
import { NotificationEntity, NotificationEntityData } from '$entities/notification.entity';
import { NotFoundError } from '$utils/errors';

const makeNotification = (overrides: Partial<NotificationEntityData> = {}): NotificationEntity =>
  new NotificationEntity({
    id: 'notif-1',
    userId: 'user-1',
    message: 'Hello',
    type: 'info',
    readAt: null,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    ...overrides,
  });

const makeRepository = (overrides: Partial<NotificationRepository> = {}): NotificationRepository =>
  ({
    findById: jest.fn(),
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
    ...overrides,
  }) as unknown as NotificationRepository;

describe('NotificationService', () => {
  describe('markAsRead', () => {
    it('marks an unread notification as read and returns the updated entity', async () => {
      const unread = makeNotification({ readAt: null });
      const read = makeNotification({ readAt: new Date() });
      const repository = makeRepository({
        findById: jest.fn().mockResolvedValue(unread),
        markAsRead: jest.fn().mockResolvedValue(read),
      });
      const service = new NotificationService(repository);

      const result = await service.markAsRead('notif-1', 'user-1');

      expect(repository.markAsRead).toHaveBeenCalledWith('notif-1');
      expect(result).toBe(read);
    });

    it('returns the existing entity unchanged when already read', async () => {
      const alreadyRead = makeNotification({ readAt: new Date() });
      const repository = makeRepository({
        findById: jest.fn().mockResolvedValue(alreadyRead),
        markAsRead: jest.fn(),
      });
      const service = new NotificationService(repository);

      const result = await service.markAsRead('notif-1', 'user-1');

      expect(repository.markAsRead).not.toHaveBeenCalled();
      expect(result).toBe(alreadyRead);
    });

    it('throws NotFoundError when the notification does not exist', async () => {
      const repository = makeRepository({
        findById: jest.fn().mockRejectedValue(new NotFoundError('Notification not found')),
      });
      const service = new NotificationService(repository);

      await expect(service.markAsRead('notif-1', 'user-1')).rejects.toThrow(NotFoundError);
    });

    it('throws NotFoundError when the notification belongs to a different user', async () => {
      const notification = makeNotification({ userId: 'other-user' });
      const repository = makeRepository({
        findById: jest.fn().mockResolvedValue(notification),
      });
      const service = new NotificationService(repository);

      await expect(service.markAsRead('notif-1', 'user-1')).rejects.toThrow(NotFoundError);
    });
  });

  describe('markAllAsRead', () => {
    it('delegates to the repository with the correct userId and returns count', async () => {
      const repository = makeRepository({
        markAllAsRead: jest.fn().mockResolvedValue({ count: 5 }),
      });
      const service = new NotificationService(repository);

      const result = await service.markAllAsRead('user-1');

      expect(repository.markAllAsRead).toHaveBeenCalledWith('user-1');
      expect(result).toEqual({ count: 5 });
    });

    it('returns { count: 0 } when there are no unread notifications', async () => {
      const repository = makeRepository({
        markAllAsRead: jest.fn().mockResolvedValue({ count: 0 }),
      });
      const service = new NotificationService(repository);

      const result = await service.markAllAsRead('user-1');

      expect(result).toEqual({ count: 0 });
    });
  });
});
