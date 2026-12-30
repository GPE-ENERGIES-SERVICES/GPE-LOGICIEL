/** The reminders by mail of the signed-in user. */
export type NotificationSettings = {
  /** Null: the address of the account. */
  email: string | null;
  accountEmail: string;
  /** Days before the end of a document; null: no reminder. */
  expiryDays: number | null;
  lastSentAt: string | null;
  /** Why the last mail did not leave. */
  lastError: string | null;
  /** Whether a mailbox is configured to send. */
  ready: boolean;
};
