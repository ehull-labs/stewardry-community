import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional } from '@/common/decorators/Validators';
import { IsValidPassword } from '../password.policy';

export class AuthSignupDto {
  @ApiProperty({ example: 'John', description: 'User first name' })
  @IsNotEmpty()
  @IsString()
  firstName: string;

  @ApiProperty({ example: 'Doe', description: 'User last name' })
  @IsNotEmpty()
  @IsString()
  lastName: string;

  @ApiProperty({
    example: 'john.doe@example.com',
    description: 'User email address',
  })
  @IsNotEmpty()
  @IsString()
  @IsEmail()
  email: string;

  @ApiProperty({
    example: 'correct-horse-battery',
    description: 'User password',
  })
  @IsValidPassword()
  password: string;

  @ApiPropertyOptional({
    example: 'friend-42',
    description:
      'A referral code from the sign-up link. Not stored on the user; passed on to the billing service, if one is connected.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  referralCode?: string;
}
