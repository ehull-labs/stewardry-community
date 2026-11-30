import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class AuthSigninDto {
  @ApiProperty({ example: 'password123', description: 'User password' })
  @IsNotEmpty()
  @IsString()
  password: string;

  @ApiProperty({
    example: 'user@example.com',
    description: 'User email address',
  })
  @IsNotEmpty()
  @IsString()
  email: string;

  @ApiProperty({
    required: false,
    description: 'Authenticator or recovery code.',
  })
  @IsOptional()
  @IsString()
  totpCode?: string;
}
