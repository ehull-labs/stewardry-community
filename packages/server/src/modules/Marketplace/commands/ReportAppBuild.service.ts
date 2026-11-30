import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { CLS_API_KEY_ID } from '@/common/types/Scopes';
import { ApiKeyModel } from '@/modules/Auth/models/ApiKey.model';
import { AppInstallation } from '../models/AppInstallation.model';
import { ReportAppBuildDto } from '../dtos/ReportAppBuild.dto';

@Injectable()
export class ReportAppBuildService {
  /**
   * @param {ClsService} clsService - The async-local request context.
   * @param {typeof ApiKeyModel} apiKeyModel - The api key model.
   * @param {typeof AppInstallation} appInstallationModel - The app installation model.
   */
  constructor(
    private readonly clsService: ClsService,

    @Inject(ApiKeyModel.name)
    private readonly apiKeyModel: typeof ApiKeyModel,

    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,
  ) {}

  /**
   * Records the build an installed app says it is running.
   *
   * Which installation is reporting comes from the credential, never from the
   * payload. An app authenticates with the api key minted for one installation,
   * and that key already knows which installation it belongs to — so the write
   * cannot reach past the workspace the caller is in, whatever the request
   * says. There is deliberately no way to name a target: the only installation
   * this endpoint can write is the one that called it.
   *
   * That containment is why the build is held on the installation and not on
   * the app. Every workspace running an app holds its own installation
   * credential; a single row on the app would be writable by all of them and
   * read by all of them, so the last workspace to report would decide what the
   * others saw. Workspaces do not share state, and a version string is not an
   * exception worth making.
   *
   * No scope is required. An app is describing itself rather than reaching for
   * anything of the workspace's, and requiring a scope would silently stop
   * every app installed before that scope existed from ever reporting.
   * @param {ReportAppBuildDto} build - What the app reported about itself.
   * @returns {Promise<void>}
   * @throws {ForbiddenException} When the caller is not an installed app.
   */
  public async report(build: ReportAppBuildDto): Promise<void> {
    const installationId = await this.resolveReportingInstallation();

    await this.appInstallationModel
      .query()
      .findById(installationId)
      .patch({
        reportedVersion: build.version,
        reportedCommit: build.commit ?? null,
        reportedBuiltAt: build.builtAt ? new Date(build.builtAt) : null,
        reportedEnvironment: build.environment ?? null,
        buildReportedAt: new Date(),
      });
  }

  /**
   * Works out which installation is calling, from the credential it called with.
   * @returns {Promise<number>} The installation the api key belongs to.
   * @throws {ForbiddenException} When the credential is not an installation's.
   */
  private async resolveReportingInstallation(): Promise<number> {
    /*
     * A user's session or a personal api key reaching this route is not an
     * error to explain in detail: it is simply not an installed app, and
     * saying more about how installation credentials are shaped helps nobody
     * who should be here.
     */
    const refuse = () =>
      new ForbiddenException('Only an installed app may report its build.');

    const apiKeyId = this.clsService.get(CLS_API_KEY_ID);
    if (!apiKeyId) throw refuse();

    const apiKey = await this.apiKeyModel.query().findById(apiKeyId);
    if (!apiKey?.appInstallationId) throw refuse();

    /*
     * The installation is read back rather than trusted from the key alone. A
     * key outliving the row it points at should report nothing, not write to
     * an id that no longer means anything. Uninstalling revokes the key first,
     * so this is the second lock rather than the only one.
     */
    const installation = await this.appInstallationModel
      .query()
      .findById(apiKey.appInstallationId);
    if (!installation) throw refuse();

    return installation.id;
  }
}
