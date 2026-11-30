export const WebhookDeliveryQueue = 'WebhookDeliveryQueue';
export const WebhookDeliveryJob = 'WebhookDeliveryJob';

/**
 * How many times BullMQ tries a single delivery before giving up on it.
 */
export const MAX_DELIVERY_ATTEMPTS = 6;

/**
 * Base delay of the exponential backoff between delivery attempts, in ms.
 */
export const DELIVERY_BACKOFF_DELAY = 5000;

/**
 * How long a delivery waits before looking again while the organisation's
 * plan lacks `api`. Waiting doesn't use up an attempt.
 */
export const DELIVERY_PLAN_HOLD_DELAY = 15 * 60 * 1000;

/**
 * How long a single delivery attempt may hang on the remote endpoint, in ms.
 */
export const DELIVERY_TIMEOUT = 10000;

/**
 * Hard cap on the response body we are willing to read from an endpoint.
 */
export const MAX_RESPONSE_SIZE = 64 * 1024;

/**
 * Hard cap on the request body we are willing to post to an endpoint.
 * A payload above it is a terminal failure of that delivery, never a retried
 * transport error: no number of attempts is going to make it smaller.
 */
export const MAX_REQUEST_BODY_SIZE = 1024 * 1024;

/**
 * How much of the response body is kept on the delivery row, in characters.
 */
export const MAX_RESPONSE_BODY_LENGTH = 2000;

/**
 * A subscription that fails this many times in a row without a single success
 * is switched off automatically, so a dead endpoint stops burning workers.
 */
export const MAX_CONSECUTIVE_FAILURES = 15;

/**
 * Bounds on how much delivery history BullMQ keeps in Redis.
 */
export const DELIVERY_REMOVE_ON_COMPLETE = 1000;
export const DELIVERY_REMOVE_ON_FAIL = 5000;

/**
 * Depth and breadth caps applied while sanitizing an event payload, so a deeply
 * nested domain object cannot blow up the Redis job payload.
 */
export const MAX_PAYLOAD_DEPTH = 6;
export const MAX_PAYLOAD_ARRAY_LENGTH = 200;

/**
 * Events whose name starts with this prefix are never bridged out, otherwise a
 * webhook emitted event would feed itself back into the bridge.
 */
export const IGNORED_EVENT_NAME_PREFIX = 'onWebhook';

/**
 * Registry groups that are never subscribable, whatever the allow list below
 * happens to hold. Their payloads carry credentials and account lifecycle
 * material (invite tokens, OAuth grants, plaid items, billing state) that must
 * never reach a customer supplied endpoint.
 */
export const NON_SUBSCRIBABLE_EVENT_GROUPS: readonly string[] = [
  'auth',
  'inviteUser',
  'organization',
  'workspace',
  'subscription',
  'tenantManager',
  'roles',
  'tenantUser',
  'plaid',
  'paymentMethod',
  'paymentIntegrationLink',
  'stripeIntegration',
  'stripeWebhooks',
];

/**
 * The curated catalogue of business events a tenant may subscribe to.
 *
 * This is an explicit allow list on purpose: the internal event registry holds
 * hundreds of names, many of them pre-commit hooks or carriers of secrets, and
 * reflecting it wholesale would publish all of them. Only committed, past tense
 * business facts belong here. Adding a name is a deliberate act, and it also
 * has to survive `NON_SUBSCRIBABLE_EVENT_GROUPS`.
 */
export const SUBSCRIBABLE_EVENTS: readonly string[] = [
  // Accounts.
  'onAccountCreated',
  'onAccountEdited',
  'onAccountDeleted',
  'onAccountActivated',

  // Items and their categories.
  'onItemCreated',
  'onItemEdited',
  'onItemDeleted',
  'onItemActivated',
  'onItemInactivated',
  'onItemCategoryCreated',
  'onItemCategoryEdited',
  'onItemCategoryDeleted',

  // Contacts.
  'onContactActivated',
  'onContactInactivated',
  'onCustomerCreated',
  'onCustomerEdited',
  'onCustomerDeleted',
  'onCustomerActivated',
  'onCustomerOpeingBalanceChanged',
  'onVendorCreated',
  'onVendorEdited',
  'onVendorDeleted',
  'onVendorActivated',
  'onVendorOpeingBalanceChanged',

  // Sale invoices.
  'onSaleInvoiceCreated',
  'onSaleInvoiceEdited',
  'onSaleInvoiceDeleted',
  'onSaleInvoiceDelivered',
  'onSaleInvoicePublished',
  'onSaleInvoiceWrittenoff',
  'onSaleInvoiceWrittenoffCanceled',
  'onSaleInvoiceMailSent',

  // Recurring invoices.
  'onRecurringInvoiceGenerated',
  'onRecurringProfilePaused',

  // Sale estimates.
  'onSaleEstimateCreated',
  'onSaleEstimateEdited',
  'onSaleEstimatedDeleted',
  'onSaleEstimatedPublished',
  'onSaleEstimateDelivered',
  'onSaleEstimateApproved',
  'onSaleEstimateRejected',
  'onSaleEstimateConvertedToInvoice',
  'onSaleEstimateMailSent',

  // Sale receipts.
  'onSaleReceiptsCreated',
  'onSaleReceiptsEdited',
  'onSaleReceiptsDeleted',
  'onSaleReceiptPublished',
  'onSaleReceiptClosed',
  'onSaleReceiptMailSent',

  // Payments received.
  'onPaymentReceiveCreated',
  'onPaymentReceiveEdited',
  'onPaymentReceiveDeleted',
  'onPaymentReceivePublished',
  'onPaymentReceiveMailSent',

  // Bills and their payments.
  'onBillCreated',
  'onBillEdited',
  'onBillDeleted',
  'onBillPublished',
  'onBillOpened',
  'onBillPaymentCreated',
  'onBillPaymentEdited',
  'onBillPaymentDeleted',
  'onBillPaymentPublished',
  'onBillLandedCostCreated',
  'onBillLandedCostDeleted',

  // Credit notes.
  'onCreditNoteCreated',
  'onCreditNoteEdited',
  'onCreditNoteDeleted',
  'onCreditNoteOpened',
  'onCreditNoteRefundCreated',
  'onCreditNoteRefundDeleted',
  'onCreditNoteApplyToInvoiceCreated',
  'onCreditNoteApplyToInvoiceDeleted',

  // Vendor credits.
  'onVendorCreditCreated',
  'onVendorCreditEdited',
  'onVendorCreditDeleted',
  'onVendorCreditOpened',
  'onVendorCreditRefundCreated',
  'onVendorCreditRefundDeleted',
  'onVendorCreditApplyToInvoiceCreated',
  'onVendorCreditApplyToInvoiceDeleted',

  // Expenses and manual journals.
  'onExpenseCreated',
  'onExpenseEdited',
  'onExpenseDeleted',
  'onExpensePublished',
  'onManualJournalCreated',
  'onManualJournalEdited',
  'onManualJournalDeleted',
  'onManualJournalPublished',

  // Cashflow and banking.
  'onCashflowOwnerContributionCreated',
  'onCashflowOtherIncomeCreated',
  'onCashflowTransactionCreated',
  'onCashflowTransactionDeleted',
  'onCashflowTransactionCategorized',
  'onTransactionUncategorized',
  'onBankTransactionMatched',
  'onBankTransactionUnmathced',
  'onBankTransactionExcluded',
  'onBankTransactionUnexcluded',
  'onBankAccountDisconnected',
  'onBankRuleCreated',
  'onBankRuleEdited',
  'onBankRuleDeleted',

  // Inventory.
  'onInventoryAdjustmentCreated',
  'onInventoryAdjustmentQuickCreated',
  'onInventoryAdjustmentDeleted',
  'onInventoryAdjustmentPublished',

  // Warehouses and branches.
  'onWarehouseCreated',
  'onWarehouseEdited',
  'onWarehouseDeleted',
  'onWarehouseActivated',
  'onWarehouseMarkedPrimary',
  'onWarehouseTransferCreated',
  'onWarehouseTransferEdited',
  'onWarehouseTransferDeleted',
  'onWarehouseTransferTransferred',
  'onBranchActivated',
  'onBranchMarkedPrimary',

  // Projects.
  'onProjectCreated',
  'onEditedProject',
  'onDeletedProject',
  'onEditedStatusProject',
  'onProjectTaskCreated',
  'onProjectTaskEdited',
  'onProjectTaskDeleted',
  'onProjectTimeCreated',
  'onProjectTimeEdited',
  'onProjectTimeDeleted',

  // Tax rates.
  'onTaxRateCreated',
  'onTaxRateEdited',
  'onTaxRateDeleted',
  'onTaxRateActivated',
  'onTaxRateInactivated',

  // Books.
  'onTransactionLockingLocked',
  'onTransactionLockingLockCanceled',
  'onTransactionLockingPartialUnlocked',
  'onTransactionLockingPartialUnlockCanceled',
  'onImportFileCommitted',
];

/**
 * Prefix of the per-subscription signing secret, mirrors the API key prefix style.
 */
export const WebhookSigningSecretPrefix = 'whsec_';

/**
 * Default paging of the deliveries listing.
 */
export const DELIVERIES_DEFAULT_PAGE_SIZE = 20;

export const ERRORS = {
  WEBHOOK_SUBSCRIPTION_NOT_FOUND: 'WEBHOOK_SUBSCRIPTION_NOT_FOUND',
  WEBHOOK_SUBSCRIPTION_ALREADY_EXISTS: 'WEBHOOK_SUBSCRIPTION_ALREADY_EXISTS',
  WEBHOOK_SUBSCRIPTION_INACTIVE: 'WEBHOOK_SUBSCRIPTION_INACTIVE',
  WEBHOOK_DELIVERY_NOT_FOUND: 'WEBHOOK_DELIVERY_NOT_FOUND',
  WEBHOOK_DELIVERY_FAILED: 'WEBHOOK_DELIVERY_FAILED',
  WEBHOOK_EVENT_NOT_SUBSCRIBABLE: 'WEBHOOK_EVENT_NOT_SUBSCRIBABLE',
  WEBHOOK_TARGET_URL_UNSAFE: 'WEBHOOK_TARGET_URL_UNSAFE',
};
