import {
  IsEmail,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

// The global ValidationPipe whitelists, so every property needs a decorator to
// survive it, including the WebAuthn credentials below.
export class ReauthDto {
  @IsOptional() @IsString() password?: string;
  @IsOptional() @IsString() code?: string;
}
export class TokenDto {
  @IsString() reauthToken: string;
}
export class RegistrationVerifyDto extends TokenDto {
  @IsString() challengeId: string;
  @IsObject() response: Record<string, any>;
  @IsOptional() @IsString() @MaxLength(120) name?: string;
}
export class TotpVerifyDto extends TokenDto {
  @IsString() setupId: string;
  @IsString() code: string;
}
export class NameDto extends TokenDto {
  @IsString() @MaxLength(120) name: string;
}
export class PasskeyOptionsDto {
  @IsOptional() @IsEmail() email?: string;
}
export class PasskeyVerifyDto {
  @IsString() challengeId: string;
  @IsObject() response: Record<string, any>;
}
