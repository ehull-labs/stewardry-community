export const OverdueRemindersQueue = 'OverdueRemindersQueue';
export const SendOverdueRemindersJob = 'SendOverdueReminders';

export interface SendOverdueRemindersPayload {
  organizationId: string;
  userId: number;
}
