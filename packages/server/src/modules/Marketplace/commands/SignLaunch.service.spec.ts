import 'reflect-metadata';
import { getAbilityForRole } from '@/modules/Roles/TenantAbilities';
import { REQUIRED_PERMISSION_KEY } from '@/modules/Roles/RequirePermission.decorator';
import { MarketplaceController } from '../Marketplace.controller';
import {
  MANAGE_APPS_PERMISSION,
  SignLaunchService,
} from './SignLaunch.service';

// Worked out with openssl, not with this code:
//   printf 'org-1\n7\n1700000000\nacme-app' | openssl dgst -sha256 -hmac s3cret
const WITHOUT_USER =
  'f99ae64550d89a38516b821df6256a29df57af9d69ab88dc76e4bfaea42fed97';
//   printf 'org-1\n7\n1700000000\n42\nacme-app' | openssl dgst -sha256 -hmac s3cret
const WITH_USER =
  'fc72eb155c5dd8e90642d2ccef5eeff03c36e4beb36c3aaf857d9109d2fc4075';
//   printf 'org-1\n7\n1700000000\n1\nacme-app' | openssl dgst -sha256 -hmac s3cret
const WITH_MANAGE =
  '414129b38436abb65b18cc4da5e953d5b4c62f599595ada60ba431f7ebabfe40';
//   printf 'org-1\n7\n1700000000\n0\nacme-app' | openssl dgst -sha256 -hmac s3cret
const WITH_NO_MANAGE =
  'a395b36e8f2e9d296d73cf13bf5507d3166eed404b9fb42a37ab443f2677a1d2';
//   printf 'org-1\n7\n1700000000\n42\n1\nacme-app' | openssl dgst -sha256 -hmac s3cret
const WITH_USER_AND_MANAGE =
  '93dcd40f350c2f49fce41df5b0e4068fedb0ed0dc99e02979d48ff9023fcd9e6';
//   printf 'org-1\n7\n1700000000\n42\n0\nacme-app' | openssl dgst -sha256 -hmac s3cret
const WITH_USER_AND_NO_MANAGE =
  '47bf24d13061da9284469b191a99942cb4c59fd276983cbcc737845191d8e7ba';

const SECRET = 's3cret';
const ORG = 'org-1';
const INST = 7;
const EXP = 1700000000;
const APP = 'acme-app';

describe('SignLaunchService signature', () => {
  it('signs org, inst, exp and app without a user', () => {
    expect(SignLaunchService.sign(SECRET, ORG, INST, EXP, APP)).toBe(
      WITHOUT_USER,
    );
  });

  it('signs org, inst, exp, uid and app with one', () => {
    expect(SignLaunchService.sign(SECRET, ORG, INST, EXP, APP, 42)).toBe(
      WITH_USER,
    );
  });

  it('verifies each form as itself', () => {
    expect(
      SignLaunchService.verify(SECRET, ORG, INST, EXP, APP, WITHOUT_USER),
    ).toBe(true);
    expect(
      SignLaunchService.verify(SECRET, ORG, INST, EXP, APP, WITH_USER, 42),
    ).toBe(true);
  });

  it('fails for another app, so a link for one app cannot open another', () => {
    expect(
      SignLaunchService.verify(
        SECRET,
        ORG,
        INST,
        EXP,
        'other-app',
        WITHOUT_USER,
      ),
    ).toBe(false);
    expect(
      SignLaunchService.verify(
        SECRET,
        ORG,
        INST,
        EXP,
        'other-app',
        WITH_USER,
        42,
      ),
    ).toBe(false);
  });

  it('fails when the user is stripped', () => {
    expect(
      SignLaunchService.verify(SECRET, ORG, INST, EXP, APP, WITH_USER),
    ).toBe(false);
  });

  it('fails when a user is added', () => {
    expect(
      SignLaunchService.verify(SECRET, ORG, INST, EXP, APP, WITHOUT_USER, 42),
    ).toBe(false);
  });

  it('fails when the user is changed', () => {
    expect(
      SignLaunchService.verify(SECRET, ORG, INST, EXP, APP, WITH_USER, 43),
    ).toBe(false);
  });
});

describe('SignLaunchService signature with manage', () => {
  it('leaves both existing forms byte for byte as they were', () => {
    expect(
      SignLaunchService.sign(SECRET, ORG, INST, EXP, APP, undefined, undefined),
    ).toBe(WITHOUT_USER);
    expect(
      SignLaunchService.sign(SECRET, ORG, INST, EXP, APP, 42, undefined),
    ).toBe(WITH_USER);
  });

  it('signs org, inst, exp, manage and app', () => {
    expect(
      SignLaunchService.sign(SECRET, ORG, INST, EXP, APP, undefined, '1'),
    ).toBe(WITH_MANAGE);
    expect(
      SignLaunchService.sign(SECRET, ORG, INST, EXP, APP, undefined, '0'),
    ).toBe(WITH_NO_MANAGE);
  });

  it('signs org, inst, exp, uid, manage and app with both', () => {
    expect(SignLaunchService.sign(SECRET, ORG, INST, EXP, APP, 42, '1')).toBe(
      WITH_USER_AND_MANAGE,
    );
    expect(SignLaunchService.sign(SECRET, ORG, INST, EXP, APP, 42, '0')).toBe(
      WITH_USER_AND_NO_MANAGE,
    );
  });

  it('verifies each form as itself', () => {
    const v = (sig: string, uid?: number, manage?: '0' | '1') =>
      SignLaunchService.verify(SECRET, ORG, INST, EXP, APP, sig, uid, manage);
    expect(v(WITH_MANAGE, undefined, '1')).toBe(true);
    expect(v(WITH_NO_MANAGE, undefined, '0')).toBe(true);
    expect(v(WITH_USER_AND_MANAGE, 42, '1')).toBe(true);
    expect(v(WITH_USER_AND_NO_MANAGE, 42, '0')).toBe(true);
  });

  it('fails when manage is stripped', () => {
    const v = (sig: string, uid?: number) =>
      SignLaunchService.verify(SECRET, ORG, INST, EXP, APP, sig, uid);
    expect(v(WITH_MANAGE)).toBe(false);
    expect(v(WITH_NO_MANAGE)).toBe(false);
    expect(v(WITH_USER_AND_MANAGE, 42)).toBe(false);
  });

  it('fails when manage is added', () => {
    const v = (sig: string, uid?: number) =>
      SignLaunchService.verify(SECRET, ORG, INST, EXP, APP, sig, uid, '1');
    expect(v(WITHOUT_USER)).toBe(false);
    expect(v(WITH_USER, 42)).toBe(false);
  });

  it('fails when manage is flipped from 0 to 1', () => {
    expect(
      SignLaunchService.verify(
        SECRET,
        ORG,
        INST,
        EXP,
        APP,
        WITH_NO_MANAGE,
        undefined,
        '1',
      ),
    ).toBe(false);
    expect(
      SignLaunchService.verify(
        SECRET,
        ORG,
        INST,
        EXP,
        APP,
        WITH_USER_AND_NO_MANAGE,
        42,
        '1',
      ),
    ).toBe(false);
  });

  it('fails when the uid is stripped from a launch carrying both', () => {
    expect(
      SignLaunchService.verify(
        SECRET,
        ORG,
        INST,
        EXP,
        APP,
        WITH_USER_AND_MANAGE,
        undefined,
        '1',
      ),
    ).toBe(false);
  });
});

describe('MANAGE_APPS_PERMISSION', () => {
  it('is what removing an installation needs', () => {
    expect(
      Reflect.getMetadata(
        REQUIRED_PERMISSION_KEY,
        MarketplaceController.prototype.uninstallApp,
      ),
    ).toEqual(MANAGE_APPS_PERMISSION);
  });
});

describe('SignLaunchService.signLaunch', () => {
  const make = (launchIncludesUser: boolean, launchIncludesManage = false) =>
    new SignLaunchService(
      { get: () => SECRET } as any,
      {
        getTenant: async () => ({ id: 3, organizationId: ORG }),
        getSystemUser: async () => ({ id: 42 }),
      } as any,
      {
        query: () => ({
          findById: () => ({
            where: () => ({
              withGraphFetched: async () => ({
                id: INST,
                app: {
                  slug: APP,
                  launchUrl: 'https://app.example.test/launch?x=1',
                  launchIncludesUser,
                  launchIncludesManage,
                },
              }),
            }),
          }),
        }),
      } as any,
      { assertAllowed: jest.fn(async () => undefined) } as any,
    );

  it.each([false, true])(
    'names the app in the link and signs it (user: %s)',
    async (launchIncludesUser) => {
      const { url } = await make(launchIncludesUser).signLaunch(INST);
      const params = new URL(url).searchParams;

      expect(params.get('app')).toBe(APP);
      expect(params.get('x')).toBe('1');
      const uid = launchIncludesUser ? 42 : undefined;
      expect(params.get('uid')).toBe(uid === undefined ? null : '42');
      expect(
        SignLaunchService.verify(
          SECRET,
          params.get('org'),
          Number(params.get('inst')),
          Number(params.get('exp')),
          params.get('app'),
          params.get('sig'),
          uid,
        ),
      ).toBe(true);
    },
  );

  /** Roles as AuthorizationGuard builds them, from the same function. */
  const role = (slug: string, permissions: Array<[string, string]>) =>
    getAbilityForRole({
      slug,
      permissions: permissions.map(([subject, ability]) => ({
        subject,
        ability,
        value: true,
      })),
    });
  const OWNER = role('admin', []);
  const MANAGER = role('manager', [
    ['InstalledApp', 'Launch'],
    ['Preferences', 'Mutate'],
  ]);
  // The billing service's Accountant: may open apps, may not remove them.
  const ACCOUNTANT = role('accountant', [
    ['ManualJournal', 'Create'],
    ['Account', 'TransactionsLocking'],
    ['InstalledApp', 'Launch'],
  ]);

  const launch = async (
    flags: { user: boolean; manage: boolean },
    ability?: ReturnType<typeof getAbilityForRole>,
  ) => {
    const { url } = await make(flags.user, flags.manage).signLaunch(
      INST,
      ability,
    );
    return new URL(url).searchParams;
  };

  it('carries no manage with the flag off, whoever launches', async () => {
    for (const ability of [OWNER, MANAGER, ACCOUNTANT, undefined]) {
      const params = await launch({ user: false, manage: false }, ability);
      expect(params.has('manage')).toBe(false);
      expect(
        SignLaunchService.verify(
          SECRET,
          params.get('org'),
          Number(params.get('inst')),
          Number(params.get('exp')),
          params.get('app'),
          params.get('sig'),
        ),
      ).toBe(true);
    }
  });

  it.each([
    ['the owner (admin role)', OWNER, '1'],
    ['a role with Preferences:Mutate', MANAGER, '1'],
    ['an Accountant-style role', ACCOUNTANT, '0'],
    ['no role at all', undefined, '0'],
  ])('says manage for %s', async (_, ability, expected) => {
    const params = await launch({ user: false, manage: true }, ability);

    expect(params.get('manage')).toBe(expected);
    expect(params.has('uid')).toBe(false);
    expect(
      SignLaunchService.verify(
        SECRET,
        params.get('org'),
        Number(params.get('inst')),
        Number(params.get('exp')),
        params.get('app'),
        params.get('sig'),
        undefined,
        expected as '0' | '1',
      ),
    ).toBe(true);
  });

  it.each([
    [MANAGER, '1'],
    [ACCOUNTANT, '0'],
  ])('carries uid and manage together, signed in order', async (ability, m) => {
    const params = await launch({ user: true, manage: true }, ability);

    expect(params.get('uid')).toBe('42');
    expect(params.get('manage')).toBe(m);
    const args = [
      SECRET,
      params.get('org'),
      Number(params.get('inst')),
      Number(params.get('exp')),
      params.get('app'),
      params.get('sig'),
    ] as const;
    expect(SignLaunchService.verify(...args, 42, m as '0' | '1')).toBe(true);
    expect(SignLaunchService.verify(...args, 42)).toBe(false);
    expect(SignLaunchService.verify(...args, undefined, m as '0' | '1')).toBe(
      false,
    );
    expect(SignLaunchService.verify(...args, 42, m === '1' ? '0' : '1')).toBe(
      false,
    );
  });
});
