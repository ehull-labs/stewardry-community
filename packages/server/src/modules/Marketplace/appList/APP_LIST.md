# The app list

An instance can copy marketplace apps from a provider's **signed app list**. It is optional: with
neither setting present the marketplace behaves exactly as before.

| Setting                           | Value                                                                |
| --------------------------------- | -------------------------------------------------------------------- |
| `MARKETPLACE_APP_LIST_URL`        | The full URL the list is fetched from.                               |
| `MARKETPLACE_APP_LIST_PUBLIC_KEY` | The provider's Ed25519 public key, base64 of the DER SPKI, one line. |

The list is fetched every 15 minutes, and at once with `pnpm cli marketplace:app-list:sync`.

## Format

`GET <MARKETPLACE_APP_LIST_URL>` answers `200` with a JSON body and the header
`X-App-List-Signature`: the base64 Ed25519 signature over the exact body bytes.

```json
{
  "version": 1,
  "issued_at": "2026-11-14T09:00:00.000Z",
  "apps": [
    {
      "slug": "acme-timesheets",
      "name": "Acme Timesheets",
      "publisher_name": "Acme Ltd",
      "short_description": "…",
      "description": "…",
      "icon_url": "https://…",
      "website_url": "https://…",
      "support_url": "https://…",
      "launch_url": "https://…",
      "scopes_requested": ["manual_journals:write"],
      "webhook_url": null,
      "webhook_events": [],
      "redirect_uri": null,
      "install_url": "https://…/installation-key",
      "requires_entitlement": true,
      "launch_includes_user": false,
      "launch_includes_manage": false,
      "status": "published",
      "on_sale": true
    }
  ]
}
```

Only `slug`, `name` and `status` are required. A field a listing leaves out keeps the value this
instance already has (so `launch_url` set locally survives a list that doesn't carry it).

`launch_includes_user` and `launch_includes_manage` choose what a signed launch into the app carries
and signs over (`uid`, and `manage`: whether the person may manage the organisation's apps); see
"Outbound: signed app launch" in `BillingService/BILLING_SERVICE.md`. Both are off by default,
and for an app copied from the list only the list can change them.

## How a list is applied

- **Nothing changes** unless the signature verifies against the configured key, the body is well
  formed, and `issued_at` is no older than the last list applied. On a fetch or verification failure
  the last verified copy stays in place, indefinitely, and a warning is logged.
- **Matched by slug.** A local listing with the same slug is taken over and keeps its id, its
  installations and their keys. Listings copied from the list are read-only here.
- **`published`**: shown in the marketplace. **`on_sale: false`**: still shown and still working for
  existing installations, but new installations are refused.
- **`suspended`**: final. Every active installation is revoked (keys, webhooks) and the app can't be
  installed.
- **Dropped from the list**: unlisted. Hidden from the marketplace and not installable; existing
  installations keep working.
- **Scopes narrowed**: every installation's grant and its keys are narrowed at once. Scopes this
  instance doesn't know are left out and logged. Wider scopes never widen an existing grant.
- **`install_url` changed**: new installations deliver to the new URL; existing keys are not resent.
  The change is logged. `pnpm cli marketplace:deliver-keys <slug>` sends every active installation
  a fresh key at the new URL, revoking the old one only where the app accepts the new.
- An `install_url` host from a verified list is trusted without being added to
  `MARKETPLACE_INSTALL_URL_ALLOWED_HOSTS` (https is still required in production).

## Without an app list

An instance with no provider registers its apps from a local manifest:

```bash
pnpm cli marketplace:apps:import apps.json
```

The manifest has the same shape as the list. `version` and `issued_at` may be left out, and it
isn't signed, since whoever runs the command is trusted. It applies the same rules as a sync, with
three differences:

- the apps become local listings, so a later app list leaves them alone unless it names them;
- apps the manifest leaves out are not touched;
- a slug the app list already manages is refused, since the next sync would overwrite it.

Run it again with changed fields to update a listing. Listings are published and reviewed in the
catalogue provider, not here: the core has no publisher or review routes.
