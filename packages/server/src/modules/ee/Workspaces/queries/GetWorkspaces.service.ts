import { Inject, Injectable } from '@nestjs/common';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ConfigService } from '@nestjs/config';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { WorkspaceDto } from '../dtos/WorkspaceResponse.dto';
import { WorkspaceTransformer } from '../transformers/WorkspaceTransformer';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { S3_CLIENT } from '@/modules/S3/S3.module';
import { ClsService } from 'nestjs-cls';
import { callerMayReadTaxIdentifiers } from '@/modules/Auth/scopes/TaxIdentifiersAccess';

@Injectable()
export class GetWorkspacesService {
  constructor(
    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,

    @Inject(SystemUser.name)
    private readonly systemUserModel: typeof SystemUser,

    private readonly transformer: TransformerInjectable,

    @Inject(S3_CLIENT)
    private readonly s3Client: S3Client,

    private readonly configService: ConfigService,

    private readonly clsService: ClsService,
  ) {}

  /**
   * Generates a presigned URL for the given S3 key.
   */
  private async getPresignedUrl(key: string): Promise<string> {
    const config = this.configService.get('s3');
    const command = new GetObjectCommand({
      Bucket: config.bucket,
      Key: key,
    });
    return getSignedUrl(this.s3Client, command, { expiresIn: 300 });
  }

  /**
   * Returns all workspaces (organizations) the given user belongs to,
   * including their metadata, build status, and financial data.
   * @param includeInactive - Whether to include inactive workspaces (default: false)
   * @param currentOrganizationId - Current org ID to sort first (only when includeInactive is false)
   */
  async getWorkspaces(
    userId: number,
    includeInactive: boolean = false,
    currentOrganizationId?: string,
  ): Promise<WorkspaceDto[]> {
    const memberships = await this.userTenantModel
      .query()
      .where({ userId, active: true })
      .withGraphFetched('tenant.metadata');

    // Get user's default tenant ID
    const user = await this.systemUserModel
      .query()
      .select('defaultTenantId')
      .where('id', userId)
      .first();

    const defaultTenantId = user?.defaultTenantId;

    // Generate presigned URLs for workspace logos
    const logoUris: Record<string, string> = {};
    const logoPromises = memberships
      .filter((m) => m.tenant?.metadata?.logoKey)
      .map(async (membership) => {
        const logoKey = membership.tenant.metadata.logoKey;
        const orgId = membership.tenant.organizationId;
        try {
          const logoUri = await this.getPresignedUrl(logoKey);
          logoUris[orgId] = logoUri;
        } catch {
          // If presigned URL generation fails, skip this logo
        }
      });

    await Promise.all(logoPromises);

    // Tenant-agnostic: this route runs before a workspace is chosen, so there
    // is no `organization-id` header for the usual transform to resolve.
    return this.transformer.transformTenantAgnostic(
      memberships,
      new WorkspaceTransformer(),
      {
        defaultTenantId,
        includeInactive,
        currentOrganizationId,
        logoUris,
        // `workspaces:read` alone does not reach the tax identifiers, and an
        // API key never reaches another organisation's.
        mayReadTaxIdentifiers: (organizationId: string) =>
          callerMayReadTaxIdentifiers(this.clsService, organizationId),
      },
    );
  }
}
