import { ApiProperty } from '@nestjs/swagger';
import {
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

/**
 * What an installed app may say about its own build.
 *
 * The shape is the safety mechanism. Each field is constrained to the
 * characters its kind of value actually uses, so a URL, a filesystem path, a
 * hostname or a credential cannot be stored here even if an app sent one —
 * this is rendered to operators, and validating it by shape is stronger than
 * trusting every publisher to be careful.
 *
 * Everything but the version is optional. An app that cannot determine its
 * commit should say less rather than report something invented.
 */
export class ReportAppBuildDto {
  @ApiProperty({
    description: 'The version of the app that is running, e.g. 1.4.0.',
    example: '0.1.0',
  })
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9.+_-]*$/, {
    message:
      'version must look like a version: letters, digits, dots, plus, ' +
      'underscore and hyphen only.',
  })
  version: string;

  @ApiProperty({
    required: false,
    description: 'Short commit hash the build came from.',
    example: '9536f03',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9a-fA-F]{7,40}$/, {
    message: 'commit must be a hexadecimal commit hash of 7 to 40 characters.',
  })
  commit?: string;

  @ApiProperty({
    required: false,
    description: 'When the running build was compiled, ISO 8601.',
    example: '2026-09-02T15:32:10.487Z',
  })
  @IsOptional()
  @IsISO8601()
  builtAt?: string;

  @ApiProperty({
    required: false,
    description: 'Which deployment reported, e.g. staging or production.',
    example: 'staging',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-z0-9][a-z0-9-]*$/, {
    message:
      'environment must be a short lowercase name, e.g. staging or production.',
  })
  environment?: string;
}
