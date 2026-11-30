export interface OrganizationArchiveResult {
  status: 'archived' | 'already_archived' | 'restored' | 'not_archived';
  message: string;
}

export interface IOrganizationArchiveEventPayload {
  tenantId: number;
  organizationId: string;
}
