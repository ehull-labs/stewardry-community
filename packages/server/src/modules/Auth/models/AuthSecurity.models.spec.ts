import Knex from 'knex';
import { knexSnakeCaseMappers } from 'objection';
import {
  AuthPasskey,
  AuthRecoveryCode,
  AuthSecurityChallenge,
  AuthSecurityEvent,
  AuthTotpCredential,
} from './AuthSecurity.models';

/**
 * Objection only serialises the columns a model names as JSON. An unnamed array
 * reaches the mysql driver as-is and is escaped as a value list, so saving an
 * iPhone passkey (transports ['hybrid', 'internal']) failed with "Column count
 * doesn't match value count", and a single transport with "Invalid JSON text".
 */
describe('auth security JSON columns', () => {
  // Compiles SQL only; never connects.
  const knex = Knex({
    client: 'mysql2',
    ...knexSnakeCaseMappers({ upperCase: true }),
  });
  afterAll(() => knex.destroy());

  it('writes passkey transports as one JSON value', () => {
    const sql = AuthPasskey.bindKnex(knex)
      .query()
      .insert({
        userId: 1,
        credentialId: 'credential-id',
        publicKey: 'public-key',
        counter: 0,
        name: 'Passkey',
        transports: ['hybrid', 'internal'],
      })
      .toKnexQuery()
      .toString();

    expect(sql).toContain(`'[\\"hybrid\\",\\"internal\\"]'`);
  });

  it('reads passkey transports back as a list from a text column', () => {
    const passkey = AuthPasskey.fromDatabaseJson({
      transports: '["hybrid","internal"]',
    });

    expect(passkey.transports).toEqual(['hybrid', 'internal']);
  });
});

/**
 * Every auth security table has created_at/updated_at, but none of the models
 * named them, so the date-session mixin left both null: passkeys listed in no
 * reliable order and the security audit log recorded events with no time.
 */
describe.each(
  [
    AuthPasskey,
    AuthTotpCredential,
    AuthRecoveryCode,
    AuthSecurityChallenge,
    AuthSecurityEvent,
  ].map((ModelClass) => [ModelClass.name, ModelClass]),
)('%s timestamps', (_name, ModelClass: any) => {
  it('stamps created_at on insert', async () => {
    const row = ModelClass.fromJson({});

    await row.$beforeInsert({});

    expect(row.createdAt).toBeTruthy();
  });

  it('stamps updated_at on update', async () => {
    const row = ModelClass.fromJson({});

    await row.$beforeUpdate({ patch: true }, {});

    expect(row.updatedAt).toBeTruthy();
  });
});
