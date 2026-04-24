import { Router } from 'express';
import { NotificationsController } from '$controllers/notifications';

const router: Router = Router();
const controller = new NotificationsController();

// NOTIFICATIONS_REVIEW: nit - `getByUser` is more ideomatic for REST
router.get('/', controller.getForUser);
// NOTIFICATIONS_REVIEW: is `getUnreadCount` also by user? This reads as total, if by user, specify.
router.get('/unread-count', controller.getUnreadCount);
router.post('/', controller.create);
// read-all must be registered before /:id/read to avoid Express matching the literal string as an id
router.patch('/read-all', controller.markAllAsRead.bind(controller));
router.patch('/:id/read', controller.markAsRead.bind(controller));

export default router;
