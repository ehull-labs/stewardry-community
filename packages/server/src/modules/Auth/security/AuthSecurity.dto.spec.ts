import { ValidationPipe } from '@/common/pipes/ClassValidation.pipe';
import { PasskeyVerifyDto, RegistrationVerifyDto } from './AuthSecurity.dto';

/**
 * The global pipe whitelists, so an undecorated property is silently dropped.
 * The WebAuthn credential is the whole point of these bodies.
 */
describe('passkey request bodies through the global validation pipe', () => {
  const credential = {
    id: 'credential-id',
    rawId: 'credential-id',
    type: 'public-key',
    response: { clientDataJSON: 'client-data', attestationObject: 'object' },
    clientExtensionResults: {},
  };
  const pipe = new ValidationPipe();

  it('keeps the credential when adding a passkey', async () => {
    const body = await pipe.transform(
      { reauthToken: 'token', challengeId: 'challenge', response: credential },
      { type: 'body', metatype: RegistrationVerifyDto },
    );

    expect(body.response).toEqual(credential);
  });

  it('keeps the credential when signing in with a passkey', async () => {
    const body = await pipe.transform(
      { challengeId: 'challenge', response: credential },
      { type: 'body', metatype: PasskeyVerifyDto },
    );

    expect(body.response).toEqual(credential);
  });
});
