import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Inject } from '@nestjs/common';
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHash,
} from 'crypto';
import { TOTP, Secret } from 'otpauth';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import {
  AuthPasskey,
  AuthRecoveryCode,
  AuthSecurityChallenge,
  AuthSecurityEvent,
  AuthTotpCredential,
} from '../models/AuthSecurity.models';
import { SystemUser } from '@/modules/System/models/SystemUser';

const RP_ID = 'app.stewardry.co.uk';
const ORIGIN = 'https://app.stewardry.co.uk';
const TTL_MS = 5 * 60 * 1000;

@Injectable()
export class AuthSecurityService {
  constructor(
    private readonly config: ConfigService,
    @Inject(AuthPasskey.name) private readonly passkeys: typeof AuthPasskey,
    @Inject(AuthTotpCredential.name)
    private readonly totps: typeof AuthTotpCredential,
    @Inject(AuthRecoveryCode.name)
    private readonly recoveryCodes: typeof AuthRecoveryCode,
    @Inject(AuthSecurityChallenge.name)
    private readonly challenges: typeof AuthSecurityChallenge,
    @Inject(AuthSecurityEvent.name)
    private readonly events: typeof AuthSecurityEvent,
    @Inject(SystemUser.name) private readonly users: typeof SystemUser,
  ) {}

  private key(): Buffer {
    const value = this.config.get<string>('auth.totpEncryptionKey');
    const key = value ? Buffer.from(value, 'base64') : Buffer.alloc(0);
    if (key.length !== 32)
      throw new BadRequestException(
        'Two-factor authentication is not configured.',
      );
    return key;
  }
  private hash(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }
  private encrypt(value: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key(), iv);
    const ciphertext = Buffer.concat([
      cipher.update(value, 'utf8'),
      cipher.final(),
    ]);
    return {
      ciphertext: ciphertext.toString('base64'),
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
    };
  }
  private decrypt(row: any) {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key(),
      Buffer.from(row.secretIv ?? row.payloadIv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(row.secretTag ?? row.payloadTag, 'base64'));
    return Buffer.concat([
      decipher.update(
        Buffer.from(row.secretCiphertext ?? row.payloadCiphertext, 'base64'),
      ),
      decipher.final(),
    ]).toString('utf8');
  }
  private clientChallenge(response: any) {
    try {
      return JSON.parse(
        Buffer.from(response.response.clientDataJSON, 'base64url').toString(
          'utf8',
        ),
      ).challenge as string;
    } catch {
      throw new BadRequestException('Invalid passkey response.');
    }
  }
  private async audit(
    userId: number | null,
    action: string,
    context: any = {},
    credentialReference?: string,
  ) {
    await this.events.query().insert({
      userId,
      action,
      credentialReference,
      ipAddress: context.ip,
      userAgent: context.userAgent,
      metadata: context.metadata ?? null,
    });
  }
  private async challenge(
    type: string,
    userId: number | null,
    challenge?: string,
    payload?: string,
  ) {
    const id = randomBytes(32).toString('base64url');
    const secured: { ciphertext?: string; iv?: string; tag?: string } = payload
      ? this.encrypt(payload)
      : {};
    await this.challenges.query().insert({
      id,
      userId,
      type,
      challengeHash: challenge ? this.hash(challenge) : null,
      payloadCiphertext: secured.ciphertext,
      payloadIv: secured.iv,
      payloadTag: secured.tag,
      expiresAt: new Date(Date.now() + TTL_MS),
    } as any);
    return id;
  }
  private async consume(id: string, type: string, userId?: number | null) {
    const row = await this.challenges.query().findById(id as any);
    if (
      !row ||
      row.type !== type ||
      row.consumedAt ||
      new Date(row.expiresAt) < new Date() ||
      (userId !== undefined && row.userId !== userId)
    )
      throw new BadRequestException('This security request has expired.');
    const consumed = await this.challenges
      .query()
      .findById(id as any)
      .whereNull('consumedAt')
      .patch({ consumedAt: new Date() });
    if (consumed !== 1)
      throw new BadRequestException(
        'This security request has already been used.',
      );
    return row;
  }
  /**
   * A one-time code for a flow outside this service, such as Stewardry
   * Desktop's browser sign-in: kept only as its hash with the payload
   * encrypted, for five minutes, spendable once.
   */
  async issueOneTimeCode(
    type: string,
    userId: number,
    payload: unknown,
    context: any = {},
  ): Promise<string> {
    const code = randomBytes(32).toString('base64url');
    const secured = this.encrypt(JSON.stringify(payload));
    await this.challenges.query().insert({
      id: this.hash(code),
      userId,
      type,
      challengeHash: null,
      payloadCiphertext: secured.ciphertext,
      payloadIv: secured.iv,
      payloadTag: secured.tag,
      expiresAt: new Date(Date.now() + TTL_MS),
    } as any);
    await this.audit(userId, `${type}-issued`, context);
    return code;
  }

  /**
   * Spends a one-time code and returns whose it was and its payload. An
   * unknown, used, expired or other flow's code is refused.
   */
  async redeemOneTimeCode<T>(
    type: string,
    code: string,
    context: any = {},
  ): Promise<{ userId: number; payload: T }> {
    const row = await this.consume(this.hash(code), type);
    await this.audit(row.userId ?? null, `${type}-redeemed`, context);
    return {
      userId: row.userId!,
      payload: JSON.parse(this.decrypt(row)) as T,
    };
  }

  private totp(secret: string, email: string) {
    return new TOTP({
      issuer: 'Stewardry',
      label: email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(secret),
    });
  }
  private recoveryHash(code: string) {
    return this.hash(code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase());
  }
  private recoveryCode() {
    return randomBytes(5)
      .toString('hex')
      .toUpperCase()
      .match(/.{1,5}/g)!
      .join('-');
  }
  private publicPasskey(row: any) {
    return {
      id: row.id,
      name: row.name,
      createdAt: row.createdAt,
      lastUsedAt: row.lastUsedAt,
      transports: row.transports ?? [],
    };
  }

  async status(user: any) {
    const [passkeys, totp] = await Promise.all([
      this.passkeys
        .query()
        .where('userId', user.id)
        .orderBy('createdAt', 'desc'),
      this.totps.query().findOne({ userId: user.id }).whereNotNull('enabledAt'),
    ]);
    return {
      passkeys: passkeys.map((p) => this.publicPasskey(p)),
      totpEnabled: !!totp,
      recoveryCodesAvailable: totp
        ? await this.recoveryCodes
            .query()
            .where({ userId: user.id })
            .whereNull('usedAt')
            .resultSize()
        : 0,
    };
  }
  async reauthenticate(user: any, password?: string, code?: string) {
    let valid = !!password && (await user.checkPassword(password));
    if (!valid && code)
      valid = await this.verifyTotpOrRecovery(user, code, false);
    if (!valid) {
      await this.audit(user.id, 'reauthentication.failed');
      throw new BadRequestException(
        'Confirm your password or authenticator code.',
      );
    }
    const token = randomBytes(32).toString('base64url');
    await this.challenge('reauth', user.id, token);
    await this.audit(user.id, 'reauthentication.succeeded');
    return { token, expiresAt: new Date(Date.now() + TTL_MS) };
  }
  async assertReauth(user: any, token: string) {
    // The row is keyed by a random id and holds only the token's hash, so the
    // token is found by its hash; a raw token never reaches the database.
    const row = await this.challenges.query().findOne({
      type: 'reauth',
      userId: user.id,
      challengeHash: this.hash(token),
    });
    if (!row || new Date(row.expiresAt) < new Date()) {
      throw new BadRequestException(
        'Confirm your password or authenticator code again.',
      );
    }
  }
  async registrationOptions(user: any, reauthToken: string) {
    await this.assertReauth(user, reauthToken);
    const existing = await this.passkeys.query().where('userId', user.id);
    const options = await generateRegistrationOptions({
      rpName: 'Stewardry',
      rpID: RP_ID,
      userID: String(user.id),
      userName: user.email,
      attestationType: 'none',
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
      excludeCredentials: existing.map((p: any) => ({
        id: p.credentialId,
        type: 'public-key',
        transports: p.transports ?? undefined,
      })),
    });
    return {
      challengeId: await this.challenge(
        'passkey-registration',
        user.id,
        options.challenge,
      ),
      options,
    };
  }
  async verifyRegistration(
    user: any,
    challengeId: string,
    response: any,
    name: string,
    context: any,
  ) {
    const row = await this.consume(
      challengeId,
      'passkey-registration',
      user.id,
    );
    const challenge = this.clientChallenge(response);
    if (!row.challengeHash || this.hash(challenge) !== row.challengeHash)
      throw new BadRequestException('Passkey challenge mismatch.');
    const verification: any = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      requireUserVerification: true,
    });
    if (!verification.verified || !verification.registrationInfo)
      throw new BadRequestException('Passkey registration was not verified.');
    const info: any = verification.registrationInfo;
    const credential = info.credential ?? info;
    const credentialId =
      typeof credential.id === 'string'
        ? credential.id
        : Buffer.from(credential.credentialID).toString('base64url');
    const saved = await this.passkeys.query().insert({
      userId: user.id,
      credentialId,
      publicKey: Buffer.from(
        credential.publicKey ?? credential.credentialPublicKey,
      ).toString('base64'),
      counter: credential.counter,
      transports: response.response.transports ?? [],
      name: name?.trim().slice(0, 120) || 'Passkey',
    });
    await this.audit(
      user.id,
      'passkey.enrolled',
      context,
      this.hash(saved.credentialId).slice(0, 16),
    );
    return this.publicPasskey(saved);
  }
  async authenticationOptions(email?: string) {
    const user = email ? await this.users.query().findOne({ email }) : null;
    const credentials = user
      ? await this.passkeys.query().where('userId', user.id)
      : [];
    const options = await generateAuthenticationOptions({
      rpID: RP_ID,
      userVerification: 'required',
      allowCredentials: credentials.map((p: any) => ({
        id: p.credentialId,
        type: 'public-key',
        transports: p.transports ?? undefined,
      })),
    });
    return {
      challengeId: await this.challenge(
        'passkey-authentication',
        user?.id ?? null,
        options.challenge,
        user ? String(user.id) : undefined,
      ),
      options,
    };
  }
  async verifyAuthentication(challengeId: string, response: any, context: any) {
    const row = await this.consume(challengeId, 'passkey-authentication');
    const challenge = this.clientChallenge(response);
    if (!row.challengeHash || this.hash(challenge) !== row.challengeHash)
      throw new UnauthorizedException('Passkey challenge mismatch.');
    const passkey = await this.passkeys
      .query()
      .findOne({ credentialId: response.id });
    if (!passkey || (row.userId && passkey.userId !== row.userId))
      throw new UnauthorizedException('Unknown passkey.');
    const verification: any = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      requireUserVerification: true,
      authenticator: {
        credentialID: Buffer.from(passkey.credentialId, 'base64url'),
        credentialPublicKey: Buffer.from(passkey.publicKey, 'base64'),
        counter: Number(passkey.counter),
        transports: (passkey.transports ?? undefined) as any,
      },
    });
    if (!verification.verified)
      throw new UnauthorizedException('Passkey verification failed.');
    await this.passkeys.query().findById(passkey.id).patch({
      counter: verification.authenticationInfo.newCounter,
      lastUsedAt: new Date(),
    });
    const user = await this.users.query().findById(passkey.userId);
    if (!user?.active) throw new UnauthorizedException('Account unavailable.');
    await this.audit(
      user.id,
      'passkey.used',
      context,
      this.hash(passkey.credentialId).slice(0, 16),
    );
    return user;
  }
  async verifyTotpOrRecovery(user: any, code?: string, audit = true) {
    if (!code) return false;
    const totpRow = await this.totps
      .query()
      .findOne({ userId: user.id })
      .whereNotNull('enabledAt');
    if (!totpRow) return false;
    const secret = this.decrypt(totpRow);
    if (
      this.totp(secret, user.email).validate({
        token: code.replace(/\s/g, ''),
        window: 1,
      }) !== null
    ) {
      if (audit) await this.audit(user.id, 'totp.used');
      return true;
    }
    const recovery = await this.recoveryCodes.query().findOne({
      userId: user.id,
      codeHash: this.recoveryHash(code),
      usedAt: null,
    });
    if (recovery) {
      await this.recoveryCodes
        .query()
        .findById(recovery.id)
        .patch({ usedAt: new Date() });
      if (audit) await this.audit(user.id, 'recovery-code.used');
      return true;
    }
    if (audit) await this.audit(user.id, 'totp.failed');
    return false;
  }
  async setupTotp(user: any, reauthToken: string) {
    await this.assertReauth(user, reauthToken);
    const secret = new Secret({ size: 20 }).base32;
    const totp = this.totp(secret, user.email);
    return {
      setupId: await this.challenge('totp-setup', user.id, undefined, secret),
      manualKey: secret,
      otpauthUri: totp.toString(),
    };
  }
  async confirmTotp(
    user: any,
    reauthToken: string,
    setupId: string,
    code: string,
    context: any,
  ) {
    await this.assertReauth(user, reauthToken);
    const setup = await this.consume(setupId, 'totp-setup', user.id);
    const secret = this.decrypt(setup);
    if (
      this.totp(secret, user.email).validate({
        token: code.replace(/\s/g, ''),
        window: 1,
      }) === null
    )
      throw new BadRequestException('That authenticator code is not valid.');
    const encrypted = this.encrypt(secret);
    // The recovery codes first: if they cannot be stored, two-factor stays
    // off, rather than on with no way back in when the phone is lost.
    const codes = await this.newRecoveryCodes(user.id);
    await this.totps
      .query()
      .insert({
        userId: user.id,
        secretCiphertext: encrypted.ciphertext,
        secretIv: encrypted.iv,
        secretTag: encrypted.tag,
        enabledAt: new Date(),
      })
      .onConflict('user_id')
      .merge();
    await this.audit(user.id, 'totp.enabled', context);
    return { recoveryCodes: codes };
  }
  private async newRecoveryCodes(userId: number) {
    const codes = Array.from({ length: 8 }, () => this.recoveryCode());
    await this.recoveryCodes.query().delete().where('userId', userId);
    // One row at a time: Objection only inserts several rows in one statement
    // on PostgreSQL and SQL Server, and refuses it on MySQL.
    for (const code of codes) {
      await this.recoveryCodes
        .query()
        .insert({ userId, codeHash: this.recoveryHash(code) });
    }
    return codes;
  }
  async regenerateRecoveryCodes(user: any, token: string, context: any) {
    await this.assertReauth(user, token);
    const totp = await this.totps
      .query()
      .findOne({ userId: user.id })
      .whereNotNull('enabledAt');
    if (!totp)
      throw new BadRequestException('Authenticator app is not enabled.');
    const recoveryCodes = await this.newRecoveryCodes(user.id);
    await this.audit(user.id, 'recovery-codes.regenerated', context);
    return { recoveryCodes };
  }
  async disableTotp(user: any, token: string, context: any) {
    await this.assertReauth(user, token);
    await this.totps.query().delete().where('userId', user.id);
    await this.recoveryCodes.query().delete().where('userId', user.id);
    await this.audit(user.id, 'totp.disabled', context);
  }
  async renamePasskey(
    user: any,
    token: string,
    id: number,
    name: string,
    context: any,
  ) {
    await this.assertReauth(user, token);
    const passkey = await this.passkeys
      .query()
      .findOne({ id, userId: user.id });
    if (!passkey) throw new BadRequestException('Passkey not found.');
    const trimmed = name.trim();
    if (!trimmed)
      throw new BadRequestException('Enter a name for this passkey.');
    await this.passkeys
      .query()
      .findById(id)
      .patch({ name: trimmed.slice(0, 120) });
    await this.audit(
      user.id,
      'passkey.renamed',
      context,
      this.hash(passkey.credentialId).slice(0, 16),
    );
  }
  async removePasskey(user: any, token: string, id: number, context: any) {
    await this.assertReauth(user, token);
    const passkey = await this.passkeys
      .query()
      .findOne({ id, userId: user.id });
    if (!passkey) throw new BadRequestException('Passkey not found.');
    await this.passkeys.query().deleteById(id);
    await this.audit(
      user.id,
      'passkey.removed',
      context,
      this.hash(passkey.credentialId).slice(0, 16),
    );
  }
}
