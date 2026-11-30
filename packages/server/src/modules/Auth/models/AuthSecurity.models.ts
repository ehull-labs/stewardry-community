import { SystemModel } from '@/modules/System/models/SystemModel';

export class AuthPasskey extends SystemModel {
  static tableName = 'auth_passkeys';
  userId!: number;
  credentialId!: string;
  publicKey!: string;
  counter!: number;
  transports?: string[];
  name!: string;
  createdAt!: Date;
  lastUsedAt?: Date;

  /**
   * Json columns.
   */
  static get jsonAttributes() {
    return ['transports'];
  }

  /**
   * Timestamps columns.
   */
  get timestamps() {
    return ['createdAt', 'updatedAt'];
  }
}
export class AuthTotpCredential extends SystemModel {
  static tableName = 'auth_totp_credentials';
  userId!: number;
  secretCiphertext!: string;
  secretIv!: string;
  secretTag!: string;
  enabledAt?: Date;

  /**
   * Timestamps columns.
   */
  get timestamps() {
    return ['createdAt', 'updatedAt'];
  }
}
export class AuthRecoveryCode extends SystemModel {
  static tableName = 'auth_recovery_codes';
  userId!: number;
  codeHash!: string;
  usedAt?: Date;

  /**
   * Timestamps columns.
   */
  get timestamps() {
    return ['createdAt', 'updatedAt'];
  }
}
export class AuthSecurityChallenge extends SystemModel {
  static tableName = 'auth_security_challenges';
  userId?: number;
  type!: string;
  challengeHash?: string;
  payloadCiphertext?: string;
  payloadIv?: string;
  payloadTag?: string;
  expiresAt!: Date;
  consumedAt?: Date;

  /**
   * Timestamps columns.
   */
  get timestamps() {
    return ['createdAt', 'updatedAt'];
  }
}
export class AuthSecurityEvent extends SystemModel {
  static tableName = 'auth_security_events';
  userId?: number;
  action!: string;
  credentialReference?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;

  /**
   * Timestamps columns.
   */
  get timestamps() {
    return ['createdAt', 'updatedAt'];
  }
}
