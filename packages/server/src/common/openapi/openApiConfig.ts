import { DocumentBuilder } from '@nestjs/swagger';

/**
 * The OpenAPI document's front matter, shared by the live `/swagger` page and
 * the `openapi:export` command, so the published spec and the running server
 * describe the same API under the same name.
 */
export function buildOpenApiConfig() {
  return new DocumentBuilder()
    .setTitle('Stewardry API')
    .setDescription(
      'Accounting for UK small businesses: double-entry books, sales and ' +
        'purchases, banking, inventory and financial reports. Authenticate ' +
        "with 'Authorization: Bearer <API key>'; API keys are created in the " +
        'app under Preferences → API keys. On the hosted service, API keys ' +
        'need a plan that includes API access (403 FEATURE_NOT_IN_PLAN with ' +
        "feature 'api' otherwise), and an organisation's API key requests " +
        "share the plan's per-minute limit: past it, 429 with a Retry-After " +
        'header giving the seconds to wait.',
    )
    .setVersion('1.0')
    .setLicense('AGPL-3.0-only', 'https://www.gnu.org/licenses/agpl-3.0.html')
    .addServer('https://app.stewardry.co.uk', 'Stewardry (hosted)')
    .addServer('http://localhost:3000', 'Local development')
    .build();
}
