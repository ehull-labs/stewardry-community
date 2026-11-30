import {
  Button,
  Callout,
  FormGroup,
  Icon,
  InputGroup,
  Intent,
  Spinner,
} from '@blueprintjs/core';
import { startRegistration } from '@simplewebauthn/browser';
import QRCode from 'qrcode';
import React, { useEffect, useRef, useState } from 'react';
import {
  Actions,
  AlternativeLink,
  ConfirmedBar,
  Hint,
  InlineForm,
  Lede,
  PasskeyItem,
  PasskeyList,
  RecoveryCodeGrid,
  SectionCard,
  SectionIntro,
  SecurityLayout,
  SetupKey,
  SignInLedger,
  Steps,
} from './components';
import { passkeyName as devicePasskeyName, registerPasskey } from './passkeys';
import {
  isReauthenticationCurrent,
  reauthenticationExpiresAt,
  remainingLabel,
  type Reauthentication,
} from './reauthentication';
import { DashboardInsider, DashboardPageContent } from '@/components';
import useApiRequest from '@/hooks/useRequest';
import { transformToCamelCase } from '@/utils';

type SecurityStatus = {
  passkeys: Array<{
    id: number;
    name: string;
    createdAt?: string;
    lastUsedAt?: string;
  }>;
  totpEnabled: boolean;
  recoveryCodesAvailable: number;
};

type SecuritySection = 'passkey' | 'totp';

type Notice = { intent: Intent; text: string };

type RecoveryCodesResponse = { recoveryCodes: string[] };

const CONFIRMATION_EXPIRED =
  'Your confirmation expired. Confirm it’s you again to keep making changes.';

/** Thrown when an action needs a fresh confirmation; its notices are already set. */
class ConfirmationRequired extends Error {}

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

/**
 * Brings a section to the top of the box the person can scroll themselves.
 * `scrollIntoView` would also scroll the shell's overflow-hidden panes when the
 * list is too short, pushing the top bar off screen with no way back. Leaves
 * the page alone when the section is already in the top half of the view.
 */
function scrollToSection(section: HTMLElement) {
  let container: HTMLElement | null = section.parentElement;
  while (
    container &&
    !(
      /(auto|scroll)/.test(getComputedStyle(container).overflowY) &&
      container.scrollHeight > container.clientHeight
    )
  )
    container = container.parentElement;

  const scroller = container ?? (document.scrollingElement as HTMLElement);
  const offset = container ? container.getBoundingClientRect().top : 0;
  const visibleHeight = container ? container.clientHeight : window.innerHeight;
  const sectionTop = section.getBoundingClientRect().top - offset;

  // Already near the top of what is on screen: moving it would only jolt.
  if (sectionTop >= 0 && sectionTop <= visibleHeight / 2) return;

  const reduceMotion = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches;

  scroller.scrollTo({
    top: sectionTop + scroller.scrollTop - 12,
    behavior: reduceMotion ? 'auto' : 'smooth',
  });
}

/** Personal account security; deliberately separate from organisation preferences. */
export function SecurityPage() {
  const api = useApiRequest();
  const [status, setStatus] = useState<SecurityStatus>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [reauthentication, setReauthentication] = useState<Reauthentication>();
  const [now, setNow] = useState(() => Date.now());
  const [pendingSection, setPendingSection] = useState<SecuritySection>();
  const [setup, setSetup] = useState<{
    setupId: string;
    manualKey: string;
    otpauthUri: string;
    qr?: string;
  }>();
  const [setupCode, setSetupCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>();
  const [copied, setCopied] = useState<'key' | 'codes'>();
  const [renamingPasskeyId, setRenamingPasskeyId] = useState<number>();
  const [removingPasskeyId, setRemovingPasskeyId] = useState<number>();
  const [confirmingTotpOff, setConfirmingTotpOff] = useState(false);
  const [passkeyName, setPasskeyName] = useState('');
  const [notice, setNotice] = useState<string>();
  const [confirmationNotice, setConfirmationNotice] = useState<string>();
  const [actionNotices, setActionNotices] = useState<
    Partial<Record<SecuritySection, Notice>>
  >({});
  const [busy, setBusy] = useState<string>();
  const confirmationSectionRef = useRef<HTMLElement>(null);
  const passkeysSectionRef = useRef<HTMLElement>(null);
  const totpSectionRef = useRef<HTMLElement>(null);
  const credentialInputRef = useRef<HTMLInputElement>(null);
  const confirmed = isReauthenticationCurrent(reauthentication, now);

  const load = () => {
    setLoadFailed(false);
    return api.get('auth/security').then(
      (response) =>
        setStatus(transformToCamelCase(response.data) as SecurityStatus),
      () => setLoadFailed(true),
    );
  };
  const refresh = async () => {
    const response = await api.get('auth/security');
    setStatus(transformToCamelCase(response.data) as SecurityStatus);
  };
  useEffect(() => {
    load();
  }, []);

  // Tick while confirmed so the bar can count down; expire on the dot.
  useEffect(() => {
    if (!reauthentication) return;

    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const expiry = window.setTimeout(
      () => {
        setReauthentication(undefined);
        setConfirmationNotice(CONFIRMATION_EXPIRED);
      },
      Math.max(0, reauthentication.expiresAt - Date.now()),
    );
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(expiry);
    };
  }, [reauthentication]);

  const reveal = (ref: React.RefObject<HTMLElement>, then?: () => void) => {
    window.requestAnimationFrame(() => {
      if (ref.current) scrollToSection(ref.current);
      then?.();
    });
  };
  const sectionRef = (section?: SecuritySection) =>
    section === 'totp' ? totpSectionRef : passkeysSectionRef;

  const askToConfirm = (section: SecuritySection, expired: boolean) => {
    setReauthentication(undefined);
    setConfirmationNotice(
      expired ? CONFIRMATION_EXPIRED : 'Confirm it’s you to continue.',
    );
    setPendingSection(section);
    setActionNotices((current) => ({
      ...current,
      [section]: {
        intent: Intent.WARNING,
        text: expired
          ? 'Your confirmation expired. Confirm it’s you, then try again.'
          : 'Confirm it’s you first, then try again.',
      },
    }));
    reveal(confirmationSectionRef, () =>
      credentialInputRef.current?.focus({ preventScroll: true }),
    );
  };

  const token = (section: SecuritySection) => {
    if (reauthentication && isReauthenticationCurrent(reauthentication))
      return reauthentication.token;

    askToConfirm(section, !!reauthentication);
    throw new ConfirmationRequired();
  };

  const action = async (
    section: SecuritySection | undefined,
    key: string,
    work: () => Promise<void>,
  ) => {
    setBusy(key);
    if (section)
      setActionNotices((current) => ({ ...current, [section]: undefined }));
    else setNotice(undefined);
    try {
      await work();
      await refresh();
    } catch (e: any) {
      if (e instanceof ConfirmationRequired) return;

      const message =
        e?.response?.data?.message ??
        'That security action could not be completed.';

      if (
        section &&
        /confirm your password or authenticator code again/i.test(message)
      ) {
        askToConfirm(section, true);
        return;
      }
      if (section)
        setActionNotices((current) => ({
          ...current,
          [section]: { intent: Intent.DANGER, text: message },
        }));
      else setNotice(message);
    } finally {
      setBusy(undefined);
    }
  };
  const isBusy = (key: string) => busy === key;
  const isBlocked = (key: string) => !!busy && busy !== key;
  const succeed = (section: SecuritySection, text: string) =>
    setActionNotices((current) => ({
      ...current,
      [section]: { intent: Intent.SUCCESS, text },
    }));

  const confirm = () =>
    action(undefined, 'confirm', async () => {
      const response = await api.post('auth/security/reauth', {
        password: password || undefined,
        code: code || undefined,
      });
      const result = transformToCamelCase(response.data) as {
        token: string;
        expiresAt: string;
      };
      setReauthentication({
        token: result.token,
        expiresAt: reauthenticationExpiresAt(result.expiresAt),
      });
      setNow(Date.now());
      setPassword('');
      setCode('');
      setShowPassword(false);
      setConfirmationNotice(undefined);
      if (pendingSection)
        setActionNotices((current) => ({
          ...current,
          [pendingSection]: undefined,
        }));
      reveal(sectionRef(pendingSection));
      setPendingSection(undefined);
    });
  const endConfirmation = () => {
    setReauthentication(undefined);
    setConfirmationNotice(undefined);
  };

  const addPasskey = () =>
    action('passkey', 'passkey-add', async () => {
      await registerPasskey(
        api.post,
        startRegistration,
        token('passkey'),
        devicePasskeyName(navigator),
      );
      succeed('passkey', 'Passkey added. You can now sign in with it.');
    });
  const renamePasskey = (id: number) =>
    action('passkey', `passkey-rename-${id}`, async () => {
      await api.post(`auth/security/passkeys/${id}/rename`, {
        reauthToken: token('passkey'),
        name: passkeyName,
      });
      setRenamingPasskeyId(undefined);
      setPasskeyName('');
      succeed('passkey', 'Passkey renamed.');
    });
  const removePasskey = (id: number) =>
    action('passkey', `passkey-remove-${id}`, async () => {
      await api.delete(`auth/security/passkeys/${id}`, {
        data: { reauthToken: token('passkey') },
      });
      setRemovingPasskeyId(undefined);
      succeed('passkey', 'Passkey removed.');
    });

  const beginTotp = () =>
    action('totp', 'totp-begin', async () => {
      const response = await api.post('auth/security/totp/setup', {
        reauthToken: token('totp'),
      });
      const totpSetup = transformToCamelCase(response.data) as {
        setupId: string;
        manualKey: string;
        otpauthUri: string;
      };
      setSetup({
        ...totpSetup,
        qr: await QRCode.toDataURL(totpSetup.otpauthUri, {
          margin: 1,
          width: 200,
        }),
      });
      setSetupCode('');
    });
  const confirmTotp = () =>
    action('totp', 'totp-verify', async () => {
      if (!setup) return;
      const response = await api.post('auth/security/totp/verify', {
        reauthToken: token('totp'),
        setupId: setup.setupId,
        code: setupCode,
      });
      setRecoveryCodes(
        (transformToCamelCase(response.data) as RecoveryCodesResponse)
          .recoveryCodes,
      );
      setSetup(undefined);
      setSetupCode('');
      succeed('totp', 'Authenticator app turned on.');
    });
  const regenerateRecoveryCodes = () =>
    action('totp', 'totp-codes', async () => {
      const response = await api.post(
        'auth/security/recovery-codes/regenerate',
        { reauthToken: token('totp') },
      );
      setRecoveryCodes(
        (transformToCamelCase(response.data) as RecoveryCodesResponse)
          .recoveryCodes,
      );
      succeed(
        'totp',
        'New recovery codes created. The old ones stopped working.',
      );
    });
  const disableTotp = () =>
    action('totp', 'totp-off', async () => {
      await api.post('auth/security/totp/disable', {
        reauthToken: token('totp'),
      });
      setConfirmingTotpOff(false);
      setRecoveryCodes(undefined);
      succeed('totp', 'Authenticator app turned off.');
    });

  const copy = (what: 'key' | 'codes', text: string) =>
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(what);
      window.setTimeout(() => setCopied(undefined), 2000);
    });

  if (!status)
    return (
      <DashboardInsider name="security">
        <DashboardPageContent mobileFlow>
          <SecurityLayout>
            {loadFailed ? (
              <Callout
                intent={Intent.DANGER}
                title="Security settings unavailable"
              >
                <p>We couldn’t load your sign-in methods.</p>
                <Button onClick={load}>Try again</Button>
              </Callout>
            ) : (
              <Spinner size={32} />
            )}
          </SecurityLayout>
        </DashboardPageContent>
      </DashboardInsider>
    );

  const passkeyCount = status.passkeys.length;
  const renderNotice = (section: SecuritySection) => {
    const sectionNotice = actionNotices[section];
    return (
      sectionNotice && (
        <Callout
          intent={sectionNotice.intent}
          role="status"
          aria-live="polite"
          style={{ marginTop: 12 }}
        >
          {sectionNotice.text}
        </Callout>
      )
    );
  };

  return (
    <DashboardInsider name="security">
      <DashboardPageContent mobileFlow>
        <SecurityLayout>
          <Lede>
            How you sign in to Stewardry. These settings belong to you, not to
            an organisation, and changing them needs a quick confirmation.
          </Lede>
          {notice && (
            <Callout intent={Intent.DANGER} style={{ marginBottom: 16 }}>
              {notice}
            </Callout>
          )}

          <SignInLedger
            rows={[
              { icon: 'lock', label: 'Password', value: 'On', tone: 'on' },
              {
                icon: 'key',
                label: 'Passkeys',
                value: passkeyCount ? `${passkeyCount} added` : 'None yet',
                tone: passkeyCount ? 'on' : 'off',
              },
              {
                icon: 'mobile-phone',
                label: 'Authenticator app',
                value: status.totpEnabled ? 'On' : 'Off',
                tone: status.totpEnabled ? 'on' : 'off',
              },
            ]}
          />

          <section
            ref={confirmationSectionRef}
            aria-labelledby="confirm-heading"
          >
            {confirmed && reauthentication ? (
              <ConfirmedBar role="status">
                <Icon
                  className="confirmed__icon"
                  icon="tick-circle"
                  size={18}
                />
                <div className="confirmed__text">
                  <strong id="confirm-heading">You’re confirmed</strong>
                  You can change sign-in methods for{' '}
                  <span className="confirmed__time">
                    {remainingLabel(reauthentication.expiresAt, now)}
                  </span>
                  .
                </div>
                <Button minimal onClick={endConfirmation}>
                  Done
                </Button>
              </ConfirmedBar>
            ) : (
              <SectionCard>
                <h2 id="confirm-heading">Confirm it’s you</h2>
                <SectionIntro>
                  Needed before you add or remove a way to sign in. It lasts
                  five minutes.
                </SectionIntro>
                {confirmationNotice && (
                  <Callout
                    intent={Intent.WARNING}
                    role="status"
                    aria-live="polite"
                    style={{ marginBottom: 12 }}
                  >
                    {confirmationNotice}
                  </Callout>
                )}
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    confirm();
                  }}
                >
                  {useRecoveryCode && status.totpEnabled ? (
                    <FormGroup
                      label="Authenticator or recovery code"
                      labelFor="reauthentication-code"
                    >
                      <InputGroup
                        id="reauthentication-code"
                        name="reauthentication-code"
                        inputRef={credentialInputRef}
                        value={code}
                        onChange={(e) => setCode(e.currentTarget.value)}
                        autoComplete="one-time-code"
                        spellCheck={false}
                      />
                    </FormGroup>
                  ) : (
                    <FormGroup
                      label="Password"
                      labelFor="reauthentication-password"
                    >
                      <InputGroup
                        id="reauthentication-password"
                        name="reauthentication-password"
                        inputRef={credentialInputRef}
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.currentTarget.value)}
                        autoComplete="current-password"
                        rightElement={
                          <Button
                            minimal
                            icon={showPassword ? 'eye-off' : 'eye-open'}
                            aria-label={
                              showPassword ? 'Hide password' : 'Show password'
                            }
                            aria-pressed={showPassword}
                            onClick={() => setShowPassword((shown) => !shown)}
                          />
                        }
                      />
                    </FormGroup>
                  )}
                  <Actions>
                    <Button
                      type="submit"
                      intent={Intent.PRIMARY}
                      loading={isBusy('confirm')}
                      disabled={isBlocked('confirm') || !(password || code)}
                    >
                      Confirm
                    </Button>
                    {status.totpEnabled && (
                      <AlternativeLink
                        type="button"
                        onClick={() => {
                          setUseRecoveryCode((current) => !current);
                          setPassword('');
                          setCode('');
                        }}
                      >
                        {useRecoveryCode
                          ? 'Use your password instead'
                          : 'Use an authenticator or recovery code'}
                      </AlternativeLink>
                    )}
                  </Actions>
                </form>
              </SectionCard>
            )}
          </section>

          <section ref={passkeysSectionRef} aria-labelledby="passkeys-heading">
            <SectionCard>
              <h2 id="passkeys-heading">Passkeys</h2>
              <SectionIntro>
                Sign in with Face ID, Touch ID, Windows Hello or a security key
                instead of typing your password.
              </SectionIntro>
              <Button
                intent={Intent.PRIMARY}
                icon="plus"
                onClick={addPasskey}
                loading={isBusy('passkey-add')}
                disabled={isBlocked('passkey-add')}
              >
                Add a passkey
              </Button>
              {!confirmed && (
                <Hint>You’ll be asked to confirm it’s you first.</Hint>
              )}
              {renderNotice('passkey')}
              {passkeyCount > 0 && (
                <PasskeyList>
                  {status.passkeys.map((passkey) => (
                    <PasskeyItem key={passkey.id}>
                      <div className="passkey__row">
                        <Icon className="passkey__icon" icon="key" size={16} />
                        <div className="passkey__text">
                          <span className="passkey__name">{passkey.name}</span>
                          <span className="passkey__meta">
                            {[
                              passkey.createdAt &&
                                `Added ${formatDate(passkey.createdAt)}`,
                              passkey.lastUsedAt
                                ? `Last used ${formatDateTime(passkey.lastUsedAt)}`
                                : 'Not used yet',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </div>
                        {renamingPasskeyId !== passkey.id &&
                          removingPasskeyId !== passkey.id && (
                            <div className="passkey__actions">
                              <Button
                                minimal
                                disabled={!!busy}
                                aria-label={`Rename ${passkey.name}`}
                                onClick={() => {
                                  setRemovingPasskeyId(undefined);
                                  setRenamingPasskeyId(passkey.id);
                                  setPasskeyName(passkey.name);
                                }}
                              >
                                Rename
                              </Button>
                              <Button
                                minimal
                                intent={Intent.DANGER}
                                disabled={!!busy}
                                aria-label={`Remove ${passkey.name}`}
                                onClick={() => {
                                  setRenamingPasskeyId(undefined);
                                  setRemovingPasskeyId(passkey.id);
                                }}
                              >
                                Remove
                              </Button>
                            </div>
                          )}
                      </div>
                      {renamingPasskeyId === passkey.id && (
                        <InlineForm
                          onSubmit={(event) => {
                            event.preventDefault();
                            renamePasskey(passkey.id);
                          }}
                        >
                          <InputGroup
                            aria-label="Passkey name"
                            value={passkeyName}
                            onChange={(e) =>
                              setPasskeyName(e.currentTarget.value)
                            }
                            maxLength={120}
                            autoFocus
                          />
                          <Button
                            type="submit"
                            intent={Intent.PRIMARY}
                            loading={isBusy(`passkey-rename-${passkey.id}`)}
                            disabled={!passkeyName.trim()}
                          >
                            Save
                          </Button>
                          <Button
                            onClick={() => {
                              setRenamingPasskeyId(undefined);
                              setPasskeyName('');
                            }}
                          >
                            Cancel
                          </Button>
                        </InlineForm>
                      )}
                      {removingPasskeyId === passkey.id && (
                        <Callout
                          intent={Intent.DANGER}
                          style={{ marginTop: 12 }}
                        >
                          Remove “{passkey.name}”? You won’t be able to sign in
                          with it any more.
                          <Actions style={{ marginTop: 10 }}>
                            <Button
                              intent={Intent.DANGER}
                              loading={isBusy(`passkey-remove-${passkey.id}`)}
                              onClick={() => removePasskey(passkey.id)}
                            >
                              Remove passkey
                            </Button>
                            <Button
                              onClick={() => setRemovingPasskeyId(undefined)}
                            >
                              Keep it
                            </Button>
                          </Actions>
                        </Callout>
                      )}
                    </PasskeyItem>
                  ))}
                </PasskeyList>
              )}
            </SectionCard>
          </section>

          <section ref={totpSectionRef} aria-labelledby="totp-heading">
            <SectionCard>
              <h2 id="totp-heading">Authenticator app</h2>
              {status.totpEnabled ? (
                <>
                  <SectionIntro>
                    On. When you sign in with your password you’ll also enter a
                    code from your authenticator app.{' '}
                    {status.recoveryCodesAvailable} recovery code
                    {status.recoveryCodesAvailable === 1 ? '' : 's'} left.
                  </SectionIntro>
                  {confirmingTotpOff ? (
                    <Callout intent={Intent.DANGER}>
                      Turn off the authenticator app? Your recovery codes will
                      stop working too.
                      <Actions style={{ marginTop: 10 }}>
                        <Button
                          intent={Intent.DANGER}
                          loading={isBusy('totp-off')}
                          onClick={disableTotp}
                        >
                          Turn off
                        </Button>
                        <Button onClick={() => setConfirmingTotpOff(false)}>
                          Keep it on
                        </Button>
                      </Actions>
                    </Callout>
                  ) : (
                    <Actions>
                      <Button
                        onClick={regenerateRecoveryCodes}
                        loading={isBusy('totp-codes')}
                        disabled={isBlocked('totp-codes')}
                      >
                        New recovery codes
                      </Button>
                      <Button
                        minimal
                        intent={Intent.DANGER}
                        disabled={!!busy}
                        onClick={() => setConfirmingTotpOff(true)}
                      >
                        Turn off
                      </Button>
                    </Actions>
                  )}
                </>
              ) : setup ? (
                <>
                  <SectionIntro>
                    Works with Google Authenticator, Microsoft Authenticator,
                    1Password and other authenticator apps.
                  </SectionIntro>
                  <Steps>
                    <li>
                      <h3>Scan this QR code with your app</h3>
                      <span className="steps__qr">
                        <img
                          src={setup.qr}
                          width="200"
                          height="200"
                          alt="QR code to add Stewardry to your authenticator app"
                        />
                      </span>
                      <Hint>
                        Can’t scan it? Enter this key:{' '}
                        <SetupKey>{setup.manualKey}</SetupKey>{' '}
                        <Button
                          small
                          minimal
                          icon={copied === 'key' ? 'tick' : 'duplicate'}
                          onClick={() => copy('key', setup.manualKey)}
                        >
                          {copied === 'key' ? 'Copied' : 'Copy'}
                        </Button>
                      </Hint>
                    </li>
                    <li>
                      <h3>Enter the six-digit code it shows</h3>
                      <InlineForm
                        style={{ marginTop: 0 }}
                        onSubmit={(event) => {
                          event.preventDefault();
                          confirmTotp();
                        }}
                      >
                        <InputGroup
                          aria-label="Six-digit code"
                          value={setupCode}
                          onChange={(e) =>
                            setSetupCode(
                              e.currentTarget.value.replace(/\D/g, ''),
                            )
                          }
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                        />
                        <Button
                          type="submit"
                          intent={Intent.PRIMARY}
                          loading={isBusy('totp-verify')}
                          disabled={setupCode.length !== 6}
                        >
                          Verify and turn on
                        </Button>
                        <Button onClick={() => setSetup(undefined)}>
                          Cancel
                        </Button>
                      </InlineForm>
                    </li>
                  </Steps>
                </>
              ) : (
                <>
                  <SectionIntro>
                    Adds a second step when you sign in with your password.
                    Works with Google Authenticator, Microsoft Authenticator,
                    1Password and other authenticator apps.
                  </SectionIntro>
                  <Button
                    intent={Intent.PRIMARY}
                    onClick={beginTotp}
                    loading={isBusy('totp-begin')}
                    disabled={isBlocked('totp-begin')}
                  >
                    Set up authenticator app
                  </Button>
                  {!confirmed && (
                    <Hint>You’ll be asked to confirm it’s you first.</Hint>
                  )}
                </>
              )}
              {renderNotice('totp')}
              {recoveryCodes && (
                <Callout
                  intent={Intent.WARNING}
                  title="Save your recovery codes"
                  style={{ marginTop: 16 }}
                >
                  Each code works once, if you lose your phone. They won’t be
                  shown again.
                  <RecoveryCodeGrid>
                    {recoveryCodes.map((recoveryCode) => (
                      <li key={recoveryCode}>{recoveryCode}</li>
                    ))}
                  </RecoveryCodeGrid>
                  <Actions>
                    <Button
                      icon={copied === 'codes' ? 'tick' : 'duplicate'}
                      onClick={() => copy('codes', recoveryCodes.join('\n'))}
                    >
                      {copied === 'codes' ? 'Copied' : 'Copy codes'}
                    </Button>
                    <Button minimal onClick={() => setRecoveryCodes(undefined)}>
                      I’ve saved them
                    </Button>
                  </Actions>
                </Callout>
              )}
            </SectionCard>
          </section>
        </SecurityLayout>
      </DashboardPageContent>
    </DashboardInsider>
  );
}
