import { Router } from 'express';
import { NotificationsController } from '$controllers/notifications';

const router: Router = Router();
const controller = new NotificationsController();

// NOTIFICATIONS_REVIEW: [Low] nit - `getByUser` is more idiomatic for REST
router.get('/', controller.getForUser);
// NOTIFICATIONS_REVIEW: [Low] is `getUnreadCount` also by user? This reads as total — if by user, specify.
router.get('/unread-count', controller.getUnreadCount);
router.post('/', controller.create);

export default router;
