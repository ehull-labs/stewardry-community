import { ForbiddenException } from '@nestjs/common';
import { Ability } from '@casl/ability';
import { GetContactService } from './GetContact.service';
import { ContactsController } from '../Contacts.controller';

describe('viewing a single contact', () => {
  const contactOf = (contactService: string) => ({
    id: 7,
    contactService,
    displayName: 'Acme',
  });

  const serviceFor = (contact: object) => {
    const query = {
      findById: jest.fn().mockReturnThis(),
      throwIfNotFound: jest.fn().mockResolvedValue(contact),
    };
    const contactModel = () => ({ query: () => query });
    const transformer = { transform: jest.fn(async (c) => c) };
    return new GetContactService(transformer as any, contactModel as any);
  };

  const controllerFor = (contact: object) =>
    new ContactsController(
      null as any,
      serviceFor(contact),
      null as any,
      null as any,
    );

  const reqFor = (rules: Array<{ action: string; subject: string }>) =>
    ({ ability: new Ability(rules as any) }) as any;

  it('shows a customer to a role that can view customers', async () => {
    const result = await controllerFor(contactOf('customer')).getContact(
      7,
      reqFor([{ action: 'View', subject: 'Customer' }]),
    );
    expect(result).toMatchObject({ id: 7 });
  });

  it('refuses a customer to a role that can only view suppliers', async () => {
    await expect(
      controllerFor(contactOf('customer')).getContact(
        7,
        reqFor([{ action: 'View', subject: 'Vendor' }]),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('shows a supplier to a role that can view suppliers', async () => {
    const result = await controllerFor(contactOf('vendor')).getContact(
      7,
      reqFor([{ action: 'View', subject: 'Vendor' }]),
    );
    expect(result).toMatchObject({ id: 7 });
  });

  it('refuses a supplier to a role that can only view customers', async () => {
    await expect(
      controllerFor(contactOf('vendor')).getContact(
        7,
        reqFor([{ action: 'View', subject: 'Customer' }]),
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
