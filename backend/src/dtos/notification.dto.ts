export type NotificationDTO = {
  id: string;
  userId: string;
  message: string;
  type: string;
  readAt: Date | null;
  createdAt: Date;
};
