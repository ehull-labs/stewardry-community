import { OrganizationArchiveModule } from '../OrganizationArchive/OrganizationArchive.module';
import { Module } from '@nestjs/common';
import { AuthController } from './Auth.controller';
import { JwtModule } from '@nestjs/jwt';
import { JwtStrategy } from './strategies/Jwt.strategy';
import { assertJwtSecret } from './jwt-secret';
import { JWT_AUDIENCE, JWT_ISSUER } from './Auth.constants';
import { AuthenticationApplication } from './AuthApplication.sevice';
import { AuthSendResetPasswordService } from './commands/AuthSendResetPassword.service';
import { AuthResetPasswordService } from './commands/AuthResetPassword.service';
import { AuthSignupConfirmResendService } from './commands/AuthSignupConfirmResend.service';
import { AuthSignupConfirmService } from './commands/AuthSignupConfirm.service';
import { AuthSignupService } from './commands/AuthSignup.service';
import { AuthSigninService } from './commands/AuthSignin.service';
import { PasswordReset } from './models/PasswordReset';
import { TenantDBManagerModule } from '../TenantDBManager/TenantDBManager.module';
import { AuthenticationMailMesssages } from './AuthMailMessages.esrvice';
import { LocalStrategy } from './strategies/Local.strategy';
import { PassportModule } from '@nestjs/passport';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtAuthGuard } from './guards/jwt.guard';
import { AuthMailSubscriber } from './subscribers/AuthMail.subscriber';
import { BullBoardModule } from '@bull-board/nestjs';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { BullModule } from '@nestjs/bullmq';
import {
  SendResetPasswordMailQueue,
  SendSignupVerificationMailQueue,
} from './Auth.constants';
import { SendResetPasswordMailProcessor } from './processors/SendResetPasswordMail.processor';
import { SendSignupVerificationMailProcessor } from './processors/SendSignupVerificationMail.processor';
import { MailModule } from '../Mail/Mail.module';
import { ConfigService } from '@nestjs/config';
import { InjectSystemModel } from '../System/SystemModels/SystemModels.module';
import { UserTenant } from '../System/models/UserTenant.model';
import { GetAuthMetaService } from './queries/GetAuthMeta.service';
import { AuthedController } from './Authed.controller';
import { GetAuthenticatedAccount } from './queries/GetAuthedAccount.service';
import { TenancyModule } from '../Tenancy/Tenancy.module';
import { EnsureUserVerifiedGuard } from './guards/EnsureUserVerified.guard';
import { ApiKeyAuthGuard } from './api-key/AuthApiKey.guard';
import { MixedAuthGuard } from './api-key/MixedAuth.guard';
import { ApiKeyStrategy } from './api-key/AuthApiKey.strategy';
import { ApiKeyModel } from './models/ApiKey.model';
import { AuthApiKeysController } from './AuthApiKeys.controllers';
import { AuthApiKeyCurrentController } from './AuthApiKeyCurrent.controller';
import { GetCurrentApiKeyService } from './queries/GetCurrentApiKey.service';
import { AuthApiKeyAuthorizeService } from './commands/AuthApiKeyAuthorization.service';
import { PlanEntitlementsModule } from '@/modules/PlanEntitlements/PlanEntitlements.module';
import { AppEntitlementModule } from '@/modules/Marketplace/AppEntitlement.module';
import { GenerateApiKey } from './commands/GenerateApiKey.service';
import { GetApiKeysService } from './queries/GetApiKeys.service';
import { ScopeGuard } from './scopes/Scope.guard';
import { ApiKeyUsageLogService } from './scopes/ApiKeyUsageLog.service';
import { ApiKeyUsageInterceptor } from './scopes/ApiKeyUsage.interceptor';
import { ApiKeyThrottlerGuard } from './scopes/ApiKeyThrottler.guard';
import { ApiPlanRateLimitGuard } from './scopes/ApiPlanRateLimit.guard';
import { AuthSecurityController } from './security/AuthSecurity.controller';
import { DesktopSignInController } from './desktop/DesktopSignIn.controller';
import { DesktopSignInService } from './desktop/DesktopSignIn.service';
import { AuthSecurityService } from './security/AuthSecurity.service';
import {
  AuthPasskey,
  AuthRecoveryCode,
  AuthSecurityChallenge,
  AuthSecurityEvent,
  AuthTotpCredential,
} from './models/AuthSecurity.models';

const models = [
  InjectSystemModel(PasswordReset),
  InjectSystemModel(ApiKeyModel),
  InjectSystemModel(UserTenant),
  InjectSystemModel(AuthPasskey),
  InjectSystemModel(AuthTotpCredential),
  InjectSystemModel(AuthRecoveryCode),
  InjectSystemModel(AuthSecurityChallenge),
  InjectSystemModel(AuthSecurityEvent),
];

@Module({
  controllers: [
    AuthController,
    AuthedController,
    AuthApiKeysController,
    AuthApiKeyCurrentController,
    AuthSecurityController,
    DesktopSignInController,
  ],
  imports: [
    MailModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: assertJwtSecret(configService.get<string>('jwt.secret')),
        signOptions: {
          expiresIn: '1d',
          algorithm: 'HS384',
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        },
        verifyOptions: {
          algorithms: ['HS384'],
          issuer: JWT_ISSUER,
          audience: JWT_AUDIENCE,
        },
      }),
    }),
    TenantDBManagerModule,
    TenancyModule,
    OrganizationArchiveModule,
    PlanEntitlementsModule,
    AppEntitlementModule,
    BullModule.registerQueue({ name: SendResetPasswordMailQueue }),
    BullModule.registerQueue({ name: SendSignupVerificationMailQueue }),
    BullBoardModule.forFeature({
      name: SendResetPasswordMailQueue,
      adapter: BullMQAdapter,
    }),
    BullBoardModule.forFeature({
      name: SendSignupVerificationMailQueue,
      adapter: BullMQAdapter,
    }),
  ],
  // `ScopeGuard` is exported for controller-level `@UseGuards` only, and
  // `ApiKeyThrottlerGuard` is meant to replace the `ThrottlerGuard` APP_GUARD
  // entry of `App.module.ts`; see the note on the providers below.
  exports: [...models, ScopeGuard, ApiKeyThrottlerGuard, GenerateApiKey],
  providers: [
    GetCurrentApiKeyService,
    ...models,
    LocalStrategy,
    JwtStrategy,
    AuthenticationApplication,
    AuthSendResetPasswordService,
    AuthResetPasswordService,
    AuthSignupConfirmResendService,
    AuthSignupConfirmService,
    AuthSignupService,
    AuthSigninService,
    AuthSecurityService,
    DesktopSignInService,
    AuthenticationMailMesssages,
    SendResetPasswordMailProcessor,
    SendSignupVerificationMailProcessor,
    GetAuthMetaService,
    GetAuthenticatedAccount,
    ApiKeyAuthGuard,
    ApiKeyStrategy,
    AuthApiKeyAuthorizeService,
    GenerateApiKey,
    GetApiKeysService,
    ScopeGuard,
    ApiKeyUsageLogService,
    // Buckets API key traffic per key instead of per IP. It is a drop-in
    // replacement for the `{ provide: APP_GUARD, useClass: ThrottlerGuard }`
    // entry of `App.module.ts` and has to replace it there rather than be
    // registered alongside it, two throttler guards would count every request
    // twice against the same storage counters.
    ApiKeyThrottlerGuard,
    JwtAuthGuard,
    {
      provide: APP_GUARD,
      useClass: MixedAuthGuard,
    },
    {
      // Registered immediately after `MixedAuthGuard`, and only ever after it:
      // app-level guards run in registration order, and one placed before
      // authentication would see neither a principal nor the api key context.
      //
      // It has to be global rather than per controller. Applied by hand it
      // covered twenty-five controllers out of a hundred and three, which is
      // how a key granted four read scopes was able to post journals: the gate
      // was not on the route. A guard that must be remembered is a guard that
      // is not enforced.
      provide: APP_GUARD,
      useClass: ScopeGuard,
    },
    {
      // After authentication, which is what says whether the request came
      // with a plain API key: those share one budget per organisation, from
      // the plan's `api_requests_per_minute`.
      provide: APP_GUARD,
      useClass: ApiPlanRateLimitGuard,
    },
    {
      provide: APP_GUARD,
      useClass: EnsureUserVerifiedGuard,
    },
    {
      // Records what each api key actually does, failures included: a key
      // being refused for a missing scope is the signal that an integration
      // wants something it was not granted.
      provide: APP_INTERCEPTOR,
      useClass: ApiKeyUsageInterceptor,
    },
    AuthMailSubscriber,
  ],
})
export class AuthModule {}
