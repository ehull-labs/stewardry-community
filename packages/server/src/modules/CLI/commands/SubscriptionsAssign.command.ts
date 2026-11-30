import { Command, Option } from 'nest-commander';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BaseCommand } from './BaseCommand';

interface SubscriptionsAssignOptions {
  org?: string;
  plan?: string;
  ends?: string;
}

/**
 * Puts an organisation on a plan by hand: for the operator's own
 * organisations, for customers billed outside the app, and for anyone until
 * checkout exists. Writes the organisation's `main` subscription, replacing
 * whatever plan it was on.
 */
@Injectable()
@Command({
  name: 'subscriptions:assign',
  description:
    'Put an organisation on a plan: --org <organizationId> --plan <slug> [--ends YYYY-MM-DD].',
})
export class SubscriptionsAssignCommand extends BaseCommand {
  constructor(configService: ConfigService) {
    super(configService);
  }

  @Option({
    flags: '-o, --org <organizationId>',
    description: 'The organisation id, as `tenants:list` shows it.',
  })
  parseOrg(value: string): string {
    return value.trim();
  }

  @Option({
    flags: '-p, --plan <slug>',
    description: 'The plan slug, as `subscriptions:plans` shows it.',
  })
  parsePlan(value: string): string {
    return value.trim();
  }

  @Option({
    flags: '-e, --ends <date>',
    description:
      'When the plan ends (YYYY-MM-DD). Omitted, it runs until changed.',
  })
  parseEnds(value: string): string {
    return value.trim();
  }

  async run(_: string[], options: SubscriptionsAssignOptions): Promise<void> {
    const knex = this.initSystemKnex();
    try {
      if (!options.org || !options.plan) {
        throw new Error('Both --org and --plan are required.');
      }
      let endsAt: Date | null = null;
      if (options.ends) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(options.ends)) {
          throw new Error('--ends must be a date like 2027-10-31.');
        }
        endsAt = new Date(`${options.ends}T23:59:59Z`);
      }
      const tenant = await knex('tenants')
        .where('organization_id', options.org)
        .first();
      if (!tenant) {
        throw new Error(`No organisation ${options.org}.`);
      }
      const plan = await knex('subscription_plans')
        .where({ slug: options.plan, active: true })
        .first();
      if (!plan) {
        throw new Error(
          `No active plan "${options.plan}". See subscriptions:plans.`,
        );
      }
      const now = new Date();
      const fields = {
        plan_id: plan.id,
        starts_at: now,
        ends_at: endsAt,
        trial_ends_at: null,
        canceled_at: null,
        updated_at: now,
      };
      const existing = await knex('subscription_plan_subscriptions')
        .where({ tenant_id: tenant.id, slug: 'main' })
        .first();
      if (existing) {
        await knex('subscription_plan_subscriptions')
          .where('id', existing.id)
          .update(fields);
      } else {
        await knex('subscription_plan_subscriptions').insert({
          ...fields,
          slug: 'main',
          tenant_id: tenant.id,
          created_at: now,
        });
      }
      const features = parseFeatures(plan.features);
      await knex.destroy();
      this.success(
        `${options.org} is now on ${plan.name} (${plan.slug})` +
          (endsAt ? ` until ${options.ends}` : '') +
          `. Includes: ${features.length ? features.join(', ') : 'nothing extra'}. ` +
          'A running server notices within a minute.',
      );
    } catch (error) {
      await knex.destroy().catch(() => undefined);
      this.exit(error);
    }
  }
}

/** Lists the plans, what each includes, and how many organisations are on it. */
@Injectable()
@Command({
  name: 'subscriptions:plans',
  description: 'List the plans, what each includes, and who is on them.',
})
export class SubscriptionsPlansCommand extends BaseCommand {
  constructor(configService: ConfigService) {
    super(configService);
  }

  async run(): Promise<void> {
    const knex = this.initSystemKnex();
    try {
      const plans = await knex('subscription_plans').orderBy('id');
      const counts = await knex('subscription_plan_subscriptions')
        .where('slug', 'main')
        .select('plan_id')
        .count({ n: '*' })
        .groupBy('plan_id');
      const countOf = new Map(
        counts.map((row: any) => [row.planId, Number(row.n)]),
      );
      for (const plan of plans) {
        const features = parseFeatures(plan.features);
        console.log(
          `${plan.slug.padEnd(28)} ${String(plan.name).padEnd(30)} ` +
            `${plan.price} ${plan.currency ?? ''}`.padEnd(14) +
            `${plan.active ? 'active  ' : 'inactive'} ` +
            `orgs: ${String(countOf.get(plan.id) ?? 0).padEnd(5)} ` +
            `includes: ${features.length ? features.join(', ') : '-'}`,
        );
      }
      await knex.destroy();
      this.success('---');
    } catch (error) {
      await knex.destroy().catch(() => undefined);
      this.exit(error);
    }
  }
}

const parseFeatures = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
};
