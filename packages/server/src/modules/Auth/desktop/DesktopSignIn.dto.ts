import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

export class DesktopAuthorizeDto {
  @IsString()
  @MaxLength(200)
  @ApiProperty({
    description:
      'Where the desktop listens for the code: http://127.0.0.1 and a port.',
    example: 'http://127.0.0.1:53682/callback',
  })
  redirectUri: string;

  @IsString()
  @Length(43, 43)
  @ApiProperty({
    description: 'PKCE challenge: base64url SHA-256 of the verifier.',
  })
  codeChallenge: string;

  @IsIn(['S256'])
  @ApiProperty({ enum: ['S256'] })
  codeChallengeMethod: string;

  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(64)
  @ApiProperty({
    isArray: true,
    description: 'The scopes the device key will have.',
  })
  scopes: string[];

  @IsString()
  @MaxLength(100)
  @ApiProperty({
    description: 'What the key is called, e.g. the Mac it is for.',
  })
  deviceName: string;
}

export class DesktopTokenDto {
  @IsString()
  @MaxLength(100)
  @ApiProperty({ description: 'The one-time code from the browser step.' })
  code: string;

  @IsString()
  @Length(43, 128)
  @Matches(/^[A-Za-z0-9._~-]+$/)
  @ApiProperty({
    description: 'The PKCE verifier the challenge was made from.',
  })
  codeVerifier: string;

  @IsString()
  @MaxLength(200)
  @ApiProperty({ description: 'The same address the code was sent to.' })
  redirectUri: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @ArrayMaxSize(20)
  @ApiProperty({
    required: false,
    isArray: true,
    description:
      "This device's previous keys, revoked once the new one exists.",
  })
  replacesKeyIds?: number[];
}

export class DesktopAuthorizeResponseDto {
  @ApiProperty({ description: 'One-time code, valid for five minutes.' })
  code: string;
}

export class DesktopTokenResponseDto {
  @ApiProperty({ description: 'The device key. It is shown only this once.' })
  key: string;

  @ApiProperty()
  id: number;

  @ApiProperty()
  organizationId: string;

  @ApiProperty({ isArray: true })
  scopes: string[];
}
