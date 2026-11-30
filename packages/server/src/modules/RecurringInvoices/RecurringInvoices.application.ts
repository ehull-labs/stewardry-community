import { Injectable } from '@nestjs/common';
import { RecurringInvoiceProfilesService } from './RecurringInvoiceProfiles.service';
import { RecurringInvoiceProfileDto } from './dtos/RecurringInvoiceProfile.dto';
import { RecurringInvoiceRunner } from './RecurringInvoiceRunner.service';
import { PostmarkBounces } from './PostmarkBounces.service';

/** The recurring invoices façade the controller calls. */
@Injectable()
export class RecurringInvoicesApplication {
  constructor(
    private readonly profiles: RecurringInvoiceProfilesService,
    private readonly runner: RecurringInvoiceRunner,
    private readonly postmarkBounces: PostmarkBounces,
  ) {}

  /** Takes a Postmark bounce; a recurring invoice's is queued to record. */
  public receivePostmarkBounce(
    authorization: string | undefined,
    body: Record<string, any>,
  ) {
    return this.postmarkBounces.receive(authorization, body);
  }

  public createProfile(dto: RecurringInvoiceProfileDto) {
    return this.profiles.create(dto);
  }

  public editProfile(profileId: number, dto: RecurringInvoiceProfileDto) {
    return this.profiles.edit(profileId, dto);
  }

  public deleteProfile(profileId: number) {
    return this.profiles.delete(profileId);
  }

  public pauseProfile(profileId: number) {
    return this.profiles.pause(profileId);
  }

  public resumeProfile(profileId: number) {
    return this.profiles.resume(profileId);
  }

  public getProfile(profileId: number) {
    return this.profiles.get(profileId);
  }

  /** Makes the most recent failed occurrence by hand. */
  public runNow(profileId: number) {
    return this.runner.runNow(profileId);
  }

  public getGeneratedInvoices(profileId: number) {
    return this.profiles.generatedInvoices(profileId);
  }

  public getProfiles() {
    return this.profiles.list();
  }
}
