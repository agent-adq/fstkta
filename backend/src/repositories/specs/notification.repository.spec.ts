import { NotificationRepository } from '$repositories/notification.repository';
import { NotificationEntity } from '$entities/notification.entity';
import { NotFoundError } from '$utils/errors';

const makeDbNotification = (overrides = {}) => ({
  id: 'notif-1',
  userId: 'user-1',
  message: 'Hello',
  type: 'info',
  readAt: null,
  createdAt: new Date('2026-01-01'),
  ...overrides,
});

const makePrisma = (overrides = {}) =>
  ({
    notification: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    ...overrides,
  }) as any;

describe('NotificationRepository', () => {
  describe('findById', () => {
    it('returns a NotificationEntity when found', async () => {
      const dbRecord = makeDbNotification();
      const prisma = makePrisma();
      (prisma.notification.findUnique as jest.Mock).mockResolvedValue(dbRecord);

      const repo = new NotificationRepository(prisma);
      const result = await repo.findById('notif-1');

      expect(prisma.notification.findUnique).toHaveBeenCalledWith({ where: { id: 'notif-1' } });
      expect(result).toBeInstanceOf(NotificationEntity);
      expect(result!.id).toBe('notif-1');
    });

    it('throws NotFoundError when not found', async () => {
      const prisma = makePrisma();
      (prisma.notification.findUnique as jest.Mock).mockResolvedValue(null);

      const repo = new NotificationRepository(prisma);
      await expect(repo.findById('notif-1')).rejects.toThrow(NotFoundError);
    });
  });

  describe('markAsRead', () => {
    it('calls prisma.notification.update with readAt and returns a NotificationEntity', async () => {
      const now = new Date();
      const dbRecord = makeDbNotification({ readAt: now });
      const prisma = makePrisma();
      (prisma.notification.update as jest.Mock).mockResolvedValue(dbRecord);

      const repo = new NotificationRepository(prisma);
      const result = await repo.markAsRead('notif-1');

      expect(prisma.notification.update).toHaveBeenCalledWith({
        where: { id: 'notif-1' },
        data: { readAt: expect.any(Date) },
      });
      expect(result).toBeInstanceOf(NotificationEntity);
      expect(result.id).toBe('notif-1');
    });
  });

  describe('markAllAsRead', () => {
    it('calls prisma.notification.updateMany scoped to userId and readAt: null', async () => {
      const prisma = makePrisma();
      (prisma.notification.updateMany as jest.Mock).mockResolvedValue({ count: 3 });

      const repo = new NotificationRepository(prisma);
      const result = await repo.markAllAsRead('user-1');

      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', readAt: null },
        data: { readAt: expect.any(Date) },
      });
      expect(result).toEqual({ count: 3 });
    });

    it('returns { count: 0 } when there are no unread notifications', async () => {
      const prisma = makePrisma();
      (prisma.notification.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

      const repo = new NotificationRepository(prisma);
      const result = await repo.markAllAsRead('user-1');

      expect(result).toEqual({ count: 0 });
    });
  });
});
