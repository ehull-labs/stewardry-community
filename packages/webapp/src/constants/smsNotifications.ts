/**
 * SMS notifications are switched off: the server's SMS service is disabled
 * until a provider is integrated, so the "Notify via SMS" actions would call
 * routes that answer with an error. Set to true once the server side exists.
 */
export const SMS_NOTIFICATIONS_ENABLED = false;
