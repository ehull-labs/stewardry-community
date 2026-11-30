import { businessAddressLine } from '@/modules/MailNotification/utils';
import { Transformer } from '@/modules/Transformer/Transformer';
import { lineName } from '@/modules/TransactionItemEntry/FreeTextLine';

export class GetInvoicePaymentMailAttributesTransformer extends Transformer {
  /**
   * Include these attributes to item entry object.
   * @returns {Array}
   */
  public includeAttributes = (): string[] => {
    return [
      'companyLogoUri',
      'companyName',
      'companyAddress',
      'customerName',
      'issueDate',
      'taxes',

      'invoiceAmount',

      'primaryColor',

      'invoiceAmount',
      'invoiceMessage',

      'dueDate',
      'dueDateLabel',

      'invoiceNumber',
      'invoiceNumberLabel',

      'total',
      'totalLabel',

      'subtotal',
      'subtotalLabel',

      'discount',
      'discountLabel',

      'adjustment',
      'adjustmentLabel',

      'dueAmount',
      'dueAmountLabel',

      'viewInvoiceButtonLabel',
      'viewInvoiceButtonUrl',

      'items',
    ];
  };

  public excludeAttributes = (): string[] => {
    return ['*'];
  };

  public companyLogoUri(): string {
    return this.options.brandingTemplate?.companyLogoUri;
  }

  public companyName(): string {
    return this.context.organization.documentName;
  }

  public companyAddress(): string {
    return businessAddressLine(this.context.organization?.address);
  }

  public customerName(): string {
    return this.options.invoice?.customer?.displayName;
  }

  public issueDate(): string {
    return this.options.invoice?.invoiceDateFormatted;
  }

  public taxes(): Array<{ label: string; amount: string }> {
    return (this.options.invoice?.taxes || []).map((tax) => ({
      label: tax.taxRate ? `${tax.name} (${tax.taxRate}%)` : tax.name,
      amount: tax.taxRateAmountFormatted,
    }));
  }

  public invoiceAmount(): string {
    return this.options.invoice.totalFormatted;
  }

  public primaryColor(): string {
    return this.options?.brandingTemplate?.attributes?.primaryColor;
  }

  public invoiceMessage(): string {
    return '';
  }

  public dueDate(): string {
    return this.options?.invoice?.dueDateFormatted;
  }

  public dueDateLabel(): string {
    return 'Due {dueDate}';
  }

  public invoiceNumber(): string {
    return this.options?.invoice?.invoiceNo;
  }

  public invoiceNumberLabel(): string {
    return 'Invoice # {invoiceNumber}';
  }

  public subtotal(): string {
    return this.options.invoice?.subtotalFormatted;
  }

  public subtotalLabel(): string {
    return 'Subtotal';
  }

  public discount(): string {
    return this.options.invoice?.discountAmountFormatted;
  }

  public discountLabel(): string {
    return 'Discount';
  }

  public adjustment(): string {
    return this.options.invoice?.adjustmentFormatted;
  }

  public adjustmentLabel(): string {
    return 'Adjustment';
  }

  public total(): string {
    return this.options.invoice?.totalFormatted;
  }

  public totalLabel(): string {
    return 'Total';
  }

  public dueAmount(): string {
    return this.options?.invoice.dueAmountFormatted;
  }

  public dueAmountLabel(): string {
    return 'Due Amount';
  }

  public viewInvoiceButtonLabel(): string {
    return 'View and pay invoice';
  }

  public viewInvoiceButtonUrl(): string {
    return '';
  }

  public items(): Array<any> {
    return this.item(
      this.options.invoice?.entries,
      new GetInvoiceMailTemplateItemAttrsTransformer(),
    );
  }
}

class GetInvoiceMailTemplateItemAttrsTransformer extends Transformer {
  /**
   * Include these attributes to item entry object.
   * @returns {Array}
   */
  public includeAttributes = (): string[] => {
    return ['quantity', 'label', 'rate', 'total'];
  };

  public excludeAttributes = (): string[] => {
    return ['*'];
  };

  public quantity(entry): string {
    return entry?.quantity;
  }

  public label(entry): string {
    return entry ? lineName(entry) : undefined;
  }

  public rate(entry): string {
    return entry?.rateFormatted;
  }

  public total(entry): string {
    return entry?.totalFormatted;
  }
}
