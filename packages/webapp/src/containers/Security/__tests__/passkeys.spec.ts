// @ts-nocheck
import {
  authenticateWithPasskey,
  passkeyName,
  registerPasskey,
} from '../passkeys';

/**
 * The API snake_cases every response key on the way out, WebAuthn options
 * included. Safari refuses creation options that lack `pubKeyCredParams` or
 * `user.displayName`, so passing the response through untouched broke every
 * passkey ceremony. These fixtures are what the server actually sends.
 */
const CHALLENGE = 'q-_9Zc3sE6P-oVx_mXr2Lw';

const registrationOptionsResponse = {
  challenge_id: 'registration-challenge-row',
  options: {
    challenge: CHALLENGE,
    rp: { name: 'Stewardry', id: 'app.stewardry.co.uk' },
    user: { id: '7', name: 'owner@example.com', display_name: '' },
    pub_key_cred_params: [
      { alg: -8, type: 'public-key' },
      { alg: -7, type: 'public-key' },
      { alg: -257, type: 'public-key' },
    ],
    timeout: 60000,
    attestation: 'none',
    exclude_credentials: [{ id: 'existing-key', type: 'public-key' }],
    authenticator_selection: {
      resident_key: 'required',
      user_verification: 'required',
      require_resident_key: true,
    },
    extensions: { cred_props: true },
  },
};

const authenticationOptionsResponse = {
  challenge_id: 'authentication-challenge-row',
  options: {
    rp_id: 'app.stewardry.co.uk',
    challenge: CHALLENGE,
    allow_credentials: [],
    timeout: 60000,
    user_verification: 'required',
  },
};

function fakeApi(optionsResponse) {
  const calls = [];
  const post = async (path, body) => {
    calls.push({ path, body });
    return { data: path.endsWith('/options') ? optionsResponse : { ok: true } };
  };
  return { calls, post };
}

const credential = { id: 'new-key', rawId: 'new-key', type: 'public-key' };

describe('adding a passkey', () => {
  it('hands the browser WebAuthn options it accepts', async () => {
    const api = fakeApi(registrationOptionsResponse);
    let options;

    await registerPasskey(
      api.post,
      async (given) => {
        options = given;
        return credential;
      },
      'reauth-token',
    );

    expect(options).toMatchObject({
      challenge: CHALLENGE,
      rp: { id: 'app.stewardry.co.uk' },
      user: { id: '7', displayName: '' },
      pubKeyCredParams: [{ alg: -8, type: 'public-key' }, {}, {}],
      excludeCredentials: [{ id: 'existing-key', type: 'public-key' }],
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
    });
  });

  it('verifies against the challenge the server issued', async () => {
    const api = fakeApi(registrationOptionsResponse);

    await registerPasskey(api.post, async () => credential, 'reauth-token');

    expect(api.calls[1]).toEqual({
      path: 'auth/security/passkeys/registration/verify',
      body: {
        reauthToken: 'reauth-token',
        challengeId: 'registration-challenge-row',
        response: credential,
        name: 'Passkey',
      },
    });
  });
});

describe('signing in with a passkey', () => {
  it('hands the browser options naming the relying party', async () => {
    const api = fakeApi(authenticationOptionsResponse);
    let options;

    await authenticateWithPasskey(api.post, async (given) => {
      options = given;
      return credential;
    });

    expect(options).toMatchObject({
      rpId: 'app.stewardry.co.uk',
      challenge: CHALLENGE,
      userVerification: 'required',
    });
    expect(api.calls[1].body.challengeId).toBe('authentication-challenge-row');
  });
});

/**
 * Every passkey used to be saved as "Passkey", so a list of three gave no clue
 * which device each one belonged to. People can still rename them.
 */
describe('naming a new passkey after the device', () => {
  it.each([
    [
      'iPhone',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      5,
    ],
    [
      'iPad',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      5,
    ],
    [
      'Mac',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      0,
    ],
    [
      'Android phone',
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36',
      5,
    ],
    [
      'Windows PC',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36',
      0,
    ],
    ['Passkey', 'curl/8.4.0', 0],
  ])('calls it "%s"', (expected, userAgent, maxTouchPoints) => {
    expect(passkeyName({ userAgent, maxTouchPoints })).toBe(expected);
  });

  it('saves the passkey under the name it is given', async () => {
    const api = fakeApi(registrationOptionsResponse);

    await registerPasskey(
      api.post,
      async () => credential,
      'reauth-token',
      'iPhone',
    );

    expect(api.calls[1].body.name).toBe('iPhone');
  });
});
