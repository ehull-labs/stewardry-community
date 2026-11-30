import {
  Controller,
  UseGuards,
  Get,
  Query,
  Param,
  Patch,
  ParseIntPipe,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiExtraModels,
  getSchemaPath,
} from '@nestjs/swagger';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import { GetContactsAutoCompleteQuery } from './dtos/GetContactsAutoCompleteQuery.dto';
import { ContactAutoCompleteItemDto } from './dtos/ContactAutoCompleteItem.dto';
import { GetAutoCompleteContactsService } from './queries/GetAutoCompleteContacts.service';
import { GetContactService } from './queries/GetContact.service';
import { ActivateContactService } from './commands/ActivateContact.service';
import { InactivateContactService } from './commands/InactivateContact.service';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { RequireRolePermission } from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';
import { AuthorizationGuard } from '@/modules/Roles/Authorization.guard';

@Controller('contacts')
@ScopeResource({ read: ApiScope.ContactsRead, write: null })
@ApiTags('Contacts')
@ApiExtraModels(ContactAutoCompleteItemDto)
@ApiCommonHeaders()
export class ContactsController {
  constructor(
    private readonly getAutoCompleteService: GetAutoCompleteContactsService,
    private readonly getContactService: GetContactService,
    private readonly activateContactService: ActivateContactService,
    private readonly inactivateContactService: InactivateContactService,
  ) {}

  @Get('auto-complete')
  @WithoutRolePermission(
    'names for the customer and supplier pickers on every form',
  )
  @ApiOperation({ summary: 'Get the auto-complete contacts' })
  @ApiResponse({
    status: 200,
    description: 'Contacts auto-complete list.',
    schema: {
      type: 'array',
      items: { $ref: getSchemaPath(ContactAutoCompleteItemDto) },
    },
  })
  getAutoComplete(@Query() query: GetContactsAutoCompleteQuery) {
    return this.getAutoCompleteService.autocompleteContacts(query);
  }

  @Get(':id')
  @UseGuards(AuthorizationGuard)
  @WithoutRolePermission(
    "the handler checks View on the contact's own type, customer or supplier",
  )
  @ApiOperation({ summary: 'Get contact by ID (customer or vendor)' })
  @ApiParam({ name: 'id', type: Number, description: 'Contact ID' })
  @ApiResponse({
    status: 200,
    description:
      'Contact details (under "customer" key for form/duplicate use)',
  })
  getContact(
    @Param('id', ParseIntPipe) contactId: number,
    @Req() req: Request,
  ) {
    const ability = (req as any).ability;
    return this.getContactService.getContact(contactId, (contactService) =>
      ability.can(
        'View',
        contactService === 'vendor'
          ? AbilitySubject.Vendor
          : AbilitySubject.Customer,
      ),
    );
  }

  @Patch(':id/activate')
  @RequireRolePermission('Edit', AbilitySubject.Customer)
  @ApiOperation({ summary: 'Activate a contact' })
  @ApiParam({ name: 'id', type: 'number', description: 'Contact ID' })
  async activateContact(@Param('id', ParseIntPipe) contactId: number) {
    await this.activateContactService.activateContact(contactId);
    return { id: contactId, activated: true };
  }

  @Patch(':id/inactivate')
  @RequireRolePermission('Edit', AbilitySubject.Customer)
  @ApiOperation({ summary: 'Inactivate a contact' })
  @ApiParam({ name: 'id', type: 'number', description: 'Contact ID' })
  async inactivateContact(@Param('id', ParseIntPipe) contactId: number) {
    await this.inactivateContactService.inactivateContact(contactId);
    return { id: contactId, inactivated: true };
  }
}
