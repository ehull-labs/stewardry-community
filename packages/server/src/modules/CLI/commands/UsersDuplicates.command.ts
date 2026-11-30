import { Command, Option } from 'nest-commander';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BaseCommand } from './BaseCommand';
import {
  DuplicateAccount,
  findDuplicateAccounts,
  mergeDuplicateAccounts,
} from '../DuplicateAccounts';

interface MergeDuplicateOptions {
  email?: string;
  keep?: number;
}

const describeAccount = (account: DuplicateAccount) => {
  const memberships =
    account.memberships
      .map(
        (m) =>
          `${m.organizationId} (${m.role}${m.active ? '' : ', deactivated'})`,
      )
      .join(', ') || 'none';
  const invites =
    account.invites.map((i) => i.organizationId).join(', ') || 'none';

  return [
    `  account ${account.id}${account.name ? ` (${account.name})` : ''}:`,
    `password ${account.hasPassword ? 'yes' : 'no'},`,
    `verified ${account.verified ? 'yes' : 'no'},`,
    `last sign-in ${account.lastLoginAt?.toISOString?.() ?? 'never'},`,
    `second factors ${account.secondFactors},`,
    `API keys ${account.apiKeys}\n`,
    `    member of: ${memberships}\n`,
    `    invited to: ${invites}`,
  ].join(' ');
};

/** Lists accounts sharing an email. Only ever reads. */
@Injectable()
@Command({
  name: 'users:duplicates',
  description:
    'List emails held by more than one account. Dry run: changes nothing.',
})
export class UsersDuplicatesCommand extends BaseCommand {
  constructor(configService: ConfigService) {
    super(configService);
  }

  async run(): Promise<void> {
    const knex = this.initSystemKnex();
    try {
      const groups = await findDuplicateAccounts(knex);
      await knex.destroy();

      for (const group of groups) {
        console.log(`${group.email}`);
        group.accounts.forEach((account) =>
          console.log(describeAccount(account)),
        );
        console.log(
          group.suggestedKeepId
            ? `  to merge: users:merge-duplicate --email ${group.email} --keep ${group.suggestedKeepId}\n`
            : `  more than one account has a password. Choose which stays, then: ` +
                `users:merge-duplicate --email ${group.email} --keep <id>\n`,
        );
      }
      this.success(
        `${groups.length} email(s) with duplicates. Nothing changed.`,
      );
    } catch (error) {
      await knex.destroy().catch(() => undefined);
      this.exit(error);
    }
  }
}

/** Merges one email's accounts into the one the operator names. */
@Injectable()
@Command({
  name: 'users:merge-duplicate',
  description:
    'Merge the accounts of one email into one: --email <email> --keep <id>. See users:duplicates first.',
})
export class UsersMergeDuplicateCommand extends BaseCommand {
  constructor(configService: ConfigService) {
    super(configService);
  }

  @Option({
    flags: '-e, --email <email>',
    description: 'The email, as `users:duplicates` shows it.',
  })
  parseEmail(value: string): string {
    return value.trim();
  }

  @Option({
    flags: '-k, --keep <id>',
    description: 'The account that stays. Every other one is removed.',
  })
  parseKeep(value: string): number {
    return Number(value);
  }

  async run(_: string[], options: MergeDuplicateOptions): Promise<void> {
    const knex = this.initSystemKnex();
    try {
      if (!options.email || !Number.isInteger(options.keep)) {
        throw new Error('Both --email and --keep are required.');
      }
      const result = await mergeDuplicateAccounts(
        knex,
        (organizationId) => this.initTenantKnex(organizationId),
        { email: options.email, keep: options.keep },
      );
      await knex.destroy();
      this.success(
        `Kept account ${result.keptAccountId}, removed ` +
          `${result.removedAccountIds.join(', ')}. Organisations updated: ` +
          `${result.organizations.join(', ') || 'none'}. Second factors ` +
          `removed with those accounts: ${result.secondFactorsRemoved}.`,
      );
    } catch (error) {
      await knex.destroy().catch(() => undefined);
      this.exit(error);
    }
  }
}
