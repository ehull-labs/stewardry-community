import { describe, expect, it } from 'vitest';
import ar from '../../../lang/ar/index.json';
import en from '../../../lang/en/index.json';
import es from '../../../lang/es/index.json';
import sv from '../../../lang/sv/index.json';
import {
  forbiddenGlobalErrors,
  planRefusalFromBulkInvites,
  planRefusalFromError,
} from '../planRefusal';

const refusal = (type: string, payload?: Record<string, unknown>) => ({
  errors: [{ type, payload }],
});

describe('planRefusalFromError', () => {
  it.each([
    ['invoices_per_month', 'plan_refusal.limit.invoices_per_month'],
    ['bills_per_month', 'plan_refusal.limit.bills_per_month'],
    ['bank_accounts', 'plan_refusal.limit.bank_accounts'],
    ['members', 'plan_refusal.limit.members'],
  ])('names the %s limit', (limit, messageKey) => {
    expect(
      planRefusalFromError(
        refusal('PLAN_LIMIT_REACHED', { limit, max: 20, used: 20 }),
      ),
    ).toEqual({
      code: 'PLAN_LIMIT_REACHED',
      messageKey,
      messageParams: { max: 20 },
    });
  });

  it('never offers the count, which can pass the limit', () => {
    const mapped = planRefusalFromError(
      refusal('PLAN_LIMIT_REACHED', { limit: 'members', max: 1, used: 4 }),
    );

    expect(mapped?.messageParams).toEqual({ max: 1 });
  });

  it('keeps a limit of zero', () => {
    const mapped = planRefusalFromError(
      refusal('PLAN_LIMIT_REACHED', { limit: 'members', max: 0, used: 0 }),
    );

    expect(mapped?.messageParams).toEqual({ max: 0 });
  });

  it.each([
    ['an unknown limit', { limit: 'seats', max: 3, used: 3 }],
    ['a limit named like an object key', { limit: 'constructor', max: 3 }],
    ['a known limit with no maximum', { limit: 'members' }],
    ['no payload', undefined],
  ])('falls back to a general message for %s', (_, payload) => {
    expect(
      planRefusalFromError(refusal('PLAN_LIMIT_REACHED', payload)),
    ).toEqual({
      code: 'PLAN_LIMIT_REACHED',
      messageKey: 'plan_refusal.limit.generic',
      messageParams: {},
    });
  });

  it.each([
    ['multi_currency'],
    ['inventory'],
    ['branches'],
    ['warehouses'],
    ['bank_feeds'],
    ['api'],
  ])('names the %s feature', (feature) => {
    expect(
      planRefusalFromError(refusal('FEATURE_NOT_IN_PLAN', { feature })),
    ).toEqual({
      code: 'FEATURE_NOT_IN_PLAN',
      messageKey: `plan_refusal.feature.${feature}`,
      messageParams: {},
    });
  });

  it('falls back to a general message for an unknown feature', () => {
    expect(
      planRefusalFromError(refusal('FEATURE_NOT_IN_PLAN', { feature: 'x' }))
        ?.messageKey,
    ).toBe('plan_refusal.feature.generic');
  });

  it('maps a refused app without showing its slug', () => {
    expect(
      planRefusalFromError(refusal('APP_NOT_ENTITLED', { app: 'some-app' })),
    ).toEqual({
      code: 'APP_NOT_ENTITLED',
      messageKey: 'plan_refusal.app',
      messageParams: {},
    });
  });

  it('finds a refusal among other errors, or in the plain error form', () => {
    expect(
      planRefusalFromError({
        errors: [{ type: 'OTHER' }, { type: 'APP_NOT_ENTITLED' }],
      })?.code,
    ).toBe('APP_NOT_ENTITLED');
    expect(planRefusalFromError({ error: 'APP_NOT_ENTITLED' })?.code).toBe(
      'APP_NOT_ENTITLED',
    );
  });

  it.each([
    ['another code', refusal('DESKTOP_NOT_IN_PLAN')],
    ['a plain forbidden answer', { message: 'Forbidden', statusCode: 403 }],
    ['no body', undefined],
    ['a text body', 'Forbidden'],
  ])('ignores %s', (_, data) => {
    expect(planRefusalFromError(data)).toBeNull();
  });
});

describe('forbiddenGlobalErrors', () => {
  it('raises a plan refusal rather than access denied', () => {
    expect(forbiddenGlobalErrors(refusal('APP_NOT_ENTITLED'))).toEqual({
      planRefusal: planRefusalFromError(refusal('APP_NOT_ENTITLED')),
    });
  });

  it('leaves every other 403 as access denied', () => {
    expect(forbiddenGlobalErrors({ message: 'Nope' })).toEqual({
      access_denied: { message: 'Nope' },
    });
  });
});

describe('planRefusalFromBulkInvites', () => {
  it('finds a refused invite in a successful answer', () => {
    expect(
      planRefusalFromBulkInvites({
        failed_invites: [
          { email: 'a@example.test', error: 'Already invited', code: 'OTHER' },
          {
            email: 'b@example.test',
            error: 'Limit',
            code: 'PLAN_LIMIT_REACHED',
            payload: { limit: 'members', max: 2, used: 3 },
          },
        ],
      }),
    ).toEqual({
      code: 'PLAN_LIMIT_REACHED',
      messageKey: 'plan_refusal.limit.members',
      messageParams: { max: 2 },
    });
  });

  it.each([
    ['nothing failed', { failed_invites: [] }],
    ['a failure with no code', { failed_invites: [{ error: 'Mail down' }] }],
    ['no answer', undefined],
  ])('ignores %s', (_, result) => {
    expect(planRefusalFromBulkInvites(result)).toBeNull();
  });
});

describe('plan refusal wording', () => {
  const keys = Object.keys(en).filter((key) => key.startsWith('plan_refusal.'));

  it('exists', () => {
    expect(keys).toContain('plan_refusal.billing_action');
  });

  it.each([
    ['ar', ar],
    ['es', es],
    ['sv', sv],
  ])('is translated into %s', (_, locale) => {
    expect(keys.filter((key) => !(key in locale))).toEqual([]);
  });

  it('keeps the limit in every limit message that takes one', () => {
    ([en, ar, es, sv] as Array<Record<string, unknown>>).forEach((locale) =>
      [
        'invoices_per_month',
        'bills_per_month',
        'bank_accounts',
        'members',
      ].forEach((limit) =>
        expect(locale[`plan_refusal.limit.${limit}`]).toContain('{max}'),
      ),
    );
  });
});
