import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { Contact } from '../models/Contact';
import { ContactTransfromer } from '../Contact.transformer';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';

@Injectable()
export class GetContactService {
  constructor(
    private readonly transformer: TransformerInjectable,
    @Inject(Contact.name)
    private readonly contactModel: TenantModelProxy<typeof Contact>,
  ) {}

  /**
   * Retrieve contact by id (customer or vendor).
   * Returns transformed contact for duplicate/form use.
   * @param canView - whether the person may view a contact of this type
   * (`customer` or `vendor`); a contact they may not view is refused.
   */
  async getContact(
    contactId: number,
    canView: (contactService: string) => boolean,
  ): Promise<Record<string, unknown>> {
    const contact = await this.contactModel()
      .query()
      .findById(contactId)
      .throwIfNotFound();

    if (!canView(contact.contactService)) {
      throw new ForbiddenException(
        'You do not have permission to view this contact',
      );
    }

    return this.transformer.transform(contact, new ContactTransfromer());
  }
}
