export const JWT_ISSUER = 'stewardry';
export const JWT_AUDIENCE = 'stewardry:api';

export const ERRORS = {
  INVALID_DETAILS: 'INVALID_DETAILS',
  USER_INACTIVE: 'USER_INACTIVE',
  EMAIL_NOT_FOUND: 'EMAIL_NOT_FOUND',
  TOKEN_INVALID: 'TOKEN_INVALID',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  PHONE_NUMBER_EXISTS: 'PHONE_NUMBER_EXISTS',
  EMAIL_EXISTS: 'EMAIL_EXISTS',
  SIGNUP_RESTRICTED_NOT_ALLOWED: 'SIGNUP_RESTRICTED_NOT_ALLOWED',
  SIGNUP_RESTRICTED: 'SIGNUP_RESTRICTED',
  SIGNUP_CONFIRM_TOKEN_INVALID: 'SIGNUP_CONFIRM_TOKEN_INVALID',
  USER_ALREADY_VERIFIED: 'USER_ALREADY_VERIFIED',
  TOTP_REQUIRED: 'TOTP_REQUIRED',
  TOTP_INVALID: 'TOTP_INVALID',
};

export const IS_PUBLIC_ROUTE = 'isPublic';

export const SendResetPasswordMailQueue = 'SendResetPasswordMailQueue';
export const SendResetPasswordMailJob = 'SendResetPasswordMailJob';

export const SendSignupVerificationMailQueue =
  'SendSignupVerificationMailQueue';
export const SendSignupVerificationMailJob = 'SendSignupVerificationMailJob';

export const AuthApiKeyPrefix = 'bc_';

/**
 * Number of leading characters of an API key kept as a non-secret lookup
 * handle in `api_keys.key_prefix`, the prefix itself included.
 */
export const AuthApiKeyLookupPrefixLength = 12;
