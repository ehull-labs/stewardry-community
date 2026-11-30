import * as http from 'http';
import * as crypto from 'crypto';
import { AddressInfo } from 'net';

export interface ReceivedEvent {
  headers: http.IncomingHttpHeaders;
  rawBody: string;
  body: any;
  /** Whether the signature header matches the body under the secret. */
  signatureValid: boolean;
  /** The status the fake answered with. */
  answeredWith: number;
}

export interface ReceivedEntitlementCheck {
  headers: http.IncomingHttpHeaders;
  organizationId: string;
  app: string;
  /** Whether the signature header matches the organisation and app. */
  signatureValid: boolean;
}

/**
 * A stand-in for an external billing service: records every event the core
 * posts to it, checks each signature, and can be told to fail. It also answers
 * entitlement checks with `allowed`, a boolean or a status code to fail with.
 */
export class FakeBillingService {
  public readonly received: ReceivedEvent[] = [];
  public readonly entitlementChecks: ReceivedEntitlementCheck[] = [];
  /** How entitlement checks are answered: a verdict, or a failing status. */
  public entitlement: (
    organizationId: string,
    app: string,
  ) => boolean | number = () => true;
  private server: http.Server;
  private origin: string;
  private failures: Array<(body: any) => boolean> = [];

  constructor(private readonly signingSecret: string) {}

  async start(): Promise<string> {
    this.server = http.createServer((req, res) => {
      if (req.method === 'GET') {
        this.answerEntitlementCheck(req, res);
        return;
      }
      const chunks: Buffer[] = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        const rawBody = Buffer.concat(chunks).toString('utf8');
        let body: any = null;
        try {
          body = JSON.parse(rawBody);
        } catch {
          // Recorded as is; the assertion will say what arrived.
        }
        const failIndex = this.failures.findIndex((match) => match(body));
        const status = failIndex >= 0 ? 500 : 200;
        if (failIndex >= 0) this.failures.splice(failIndex, 1);

        this.received.push({
          headers: req.headers,
          rawBody,
          body,
          signatureValid: this.verify(req.headers, rawBody),
          answeredWith: status,
        });
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end('{}');
      });
    });
    await new Promise<void>((resolve) =>
      this.server.listen(0, '127.0.0.1', () => resolve()),
    );
    const { port } = this.server.address() as AddressInfo;
    this.origin = `http://127.0.0.1:${port}`;
    return `${this.origin}/events`;
  }

  /** Where entitlement checks go, once started. */
  get entitlementsUrl(): string {
    return `${this.origin}/entitlements`;
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  /** Answers 500 to the next event the predicate matches, once. */
  failNext(match: (body: any) => boolean): void {
    this.failures.push(match);
  }

  /** The events of a type, optionally narrowed to one organisation. */
  eventsOf(type: string, organizationId?: string): ReceivedEvent[] {
    return this.received.filter(
      (event) =>
        event.body?.type === type &&
        (!organizationId || event.body?.organization_id === organizationId),
    );
  }

  /** Waits until the predicate holds over what was received. */
  async waitFor(
    predicate: (received: ReceivedEvent[]) => boolean,
    timeoutMs = 20_000,
  ): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (predicate(this.received)) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(
      `Timed out waiting for billing events. Received: ${JSON.stringify(
        this.received.map((event) => event.body?.type),
      )}`,
    );
  }

  private answerEntitlementCheck(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): void {
    const { searchParams } = new URL(req.url, 'http://fake');
    const organizationId = searchParams.get('org');
    const app = searchParams.get('app');

    this.entitlementChecks.push({
      headers: req.headers,
      organizationId,
      app,
      signatureValid: this.verify(req.headers, `${organizationId}\n${app}`),
    });
    const answer = this.entitlement(organizationId, app);
    const failed = typeof answer === 'number';

    res.writeHead(failed ? answer : 200, {
      'Content-Type': 'application/json',
    });
    res.end(failed ? '{}' : JSON.stringify({ allowed: answer }));
  }

  private verify(headers: http.IncomingHttpHeaders, rawBody: string): boolean {
    const timestamp = headers['x-billing-timestamp'];
    const signature = headers['x-billing-signature'];
    if (typeof timestamp !== 'string' || typeof signature !== 'string') {
      return false;
    }
    const expected =
      'sha256=' +
      crypto
        .createHmac('sha256', this.signingSecret)
        .update(`${timestamp}.${rawBody}`)
        .digest('hex');
    return (
      expected.length === signature.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
    );
  }
}
