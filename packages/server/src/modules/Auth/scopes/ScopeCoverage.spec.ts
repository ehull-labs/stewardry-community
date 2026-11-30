import * as fs from 'fs';
import * as path from 'path';

/**
 * Controllers deliberately outside the scope gate.
 *
 * Each entry is a claim that an API key either cannot reach the controller or
 * has no business being narrowed on it, and the reason is part of the entry so
 * the next person reads an argument rather than a bare path. This register is
 * the diff a reviewer looks at: adding a controller here is how you say "no
 * scope applies", and it should be as hard to do quietly as adding one.
 */
const SCOPE_EXEMPT_CONTROLLERS: Record<string, string> = {
  // Unauthenticated or bootstrap surface.
  'App/App.controller.ts': 'health and static root, no tenant data',
  'Auth/Auth.controller.ts': 'public signin/signup/reset, no api key involved',
  'Auth/Authed.controller.ts': 'session bootstrap for the first-party webapp',
  'UsersModule/UsersInviteAccount.controller.ts':
    'first-party session only; the invite names the organisation',
  'Auth/security/AuthSecurity.controller.ts':
    'credential management is first-party-session-only; public passkey routes are bootstrap authentication',
  'Miscellaneous/Miscellaneous.controller.ts':
    'static reference data, no tenant data',
  'System/SystemDB/SystemDB.controller.ts': 'system health probe',
  'Tenancy/Tenant.controller.ts':
    'organization build/boot, first-party session only',
  'UsersModule/UsersInvitePublic.controller.ts':
    'public invite acceptance, pre-authentication',
  'BillingService/BillingServiceAccount.controller.ts':
    'service-token authenticated, no api key or user',
  'BillingService/BillingLaunch.controller.ts':
    'first-party session only, an api key is refused',
  'BillingService/BillingService.controller.ts':
    'service-token authenticated, no api key or user',

  // Key management is first-party only: `FirstPartySessionGuard` refuses api
  // keys outright, so a scope here would be unreachable rather than absent.
  'Auth/AuthApiKeys.controllers.ts':
    'FirstPartySessionGuard blocks api keys entirely',
  'Auth/AuthApiKeyCurrent.controller.ts':
    'a key describing itself, each route carries @ScopeExempt, checked per route below',
  'Auth/desktop/DesktopSignIn.controller.ts':
    'authorize is first-party-session-only; token is the public PKCE exchange that mints the key',
  'Marketplace/Marketplace.controller.ts':
    'mixed surface: each route carries @RequireScope, @ScopeExempt or FirstPartySessionGuard, checked per route below',

  // Inbound provider webhooks, authenticated by provider signature rather than
  // by an api key, so they carry no principal to narrow.
  'StripePayment/StripePayment.controller.ts':
    'first-party payment setup surface',
  'StripePayment/StripePaymentWebhooks.controller.ts':
    'inbound Stripe webhook, signature-authenticated',
  'BankingPlaid/BankingPlaidWebhooks.controller.ts':
    'inbound Plaid webhook, signature-authenticated',
  'Subscription/SubscriptionsLemonWebhook.controller.ts':
    'inbound Lemon Squeezy webhook, signature-authenticated',
  'RecurringInvoices/PostmarkBounceWebhook.controller.ts':
    'inbound Postmark bounce webhook, authenticated by its Basic auth token',
};

const MODULES_DIR = path.resolve(__dirname, '../../');

/**
 * Controllers exempt as a whole only because every route of theirs makes its
 * own case. The exemption register above lets the controller skip the
 * `@ScopeResource` check; this list is what stops a new route being added to
 * one of them with nothing said about scopes at all. Each route must carry
 * `@RequireScope`, `@ScopeExempt` with its reason, or
 * `FirstPartySessionGuard`, which refuses api keys outright so no scope can
 * apply. GlitchTip issue 2 is what happens otherwise: an intentionally
 * unscoped route logged a scope-gate warning on every call for a month, and
 * would have broken the day enforcement was turned on.
 */
const PER_ROUTE_SCOPED_CONTROLLERS = [
  'Marketplace/Marketplace.controller.ts',
  'Auth/AuthApiKeyCurrent.controller.ts',
];

const ROUTE_DECORATOR =
  /^  @(?:Get|Post|Put|Patch|Delete|Head|Options|All)\(/gm;
const ROUTE_SCOPE_MARKER =
  /@RequireScope\(|@ScopeExempt\(|FirstPartySessionGuard/;

/**
 * Splits a controller source into one chunk per route, from its HTTP method
 * decorator up to the next one. Decorators sit between the method decorator
 * and the handler, so a chunk holds everything that was said about the route.
 * @param {string} source - The controller source.
 * @returns {string[]} One chunk per route, starting at its HTTP decorator.
 */
function routeChunks(source: string): string[] {
  const starts: number[] = [];
  for (
    let m = ROUTE_DECORATOR.exec(source);
    m;
    m = ROUTE_DECORATOR.exec(source)
  ) {
    starts.push(m.index);
  }
  return starts.map((start, i) =>
    source.slice(start, starts[i + 1] ?? source.length),
  );
}

/**
 * Lists every controller source file under `src/modules`.
 * @param {string} dir - The directory to walk.
 * @returns {string[]} Paths relative to the modules directory.
 */
function findControllers(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      return findControllers(full);
    }
    if (
      !/\.controller[^.]*\.ts$/.test(entry.name) ||
      entry.name.endsWith('.spec.ts')
    ) {
      return [];
    }
    return [path.relative(MODULES_DIR, full)];
  });
}

describe('API scope coverage', () => {
  const controllers = findControllers(MODULES_DIR);

  it('finds the controllers to check', () => {
    expect(controllers.length).toBeGreaterThan(50);
  });

  /**
   * The check that keeps the gate honest. Before it existed, twenty-eight of
   * the thirty-four declared scopes were required by no route at all, so a key
   * granted four read scopes could post manual journals: the gate was not
   * missing, the annotations were. A controller added tomorrow fails here
   * until it either declares a resource family or argues its way into the
   * exemption register.
   */
  it.each(findControllers(MODULES_DIR).map((file) => [file] as [string]))(
    '%s declares a scope resource or is exempt',
    (file) => {
      if (file in SCOPE_EXEMPT_CONTROLLERS) {
        expect(SCOPE_EXEMPT_CONTROLLERS[file]).toBeTruthy();
        return;
      }
      const source = fs.readFileSync(path.join(MODULES_DIR, file), 'utf8');

      expect(source).toMatch(/@ScopeResource\(|@RequireScope\(/);
    },
  );

  it.each(PER_ROUTE_SCOPED_CONTROLLERS.map((file) => [file] as [string]))(
    '%s says something about scopes on every route',
    (file) => {
      expect(file in SCOPE_EXEMPT_CONTROLLERS).toBe(true);
      const source = fs.readFileSync(path.join(MODULES_DIR, file), 'utf8');
      const chunks = routeChunks(source);

      expect(chunks.length).toBeGreaterThan(0);
      const silent = chunks
        .filter((chunk) => !ROUTE_SCOPE_MARKER.test(chunk))
        .map((chunk) => chunk.split('\n')[0]);

      expect(silent).toEqual([]);
    },
  );

  it('has no stale entries in the exemption register', () => {
    const present = new Set(controllers);
    const stale = Object.keys(SCOPE_EXEMPT_CONTROLLERS).filter(
      (file) => !present.has(file),
    );
    expect(stale).toEqual([]);
  });
});
