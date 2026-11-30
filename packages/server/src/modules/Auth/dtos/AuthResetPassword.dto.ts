import { IsValidPassword } from '../password.policy';
import { ApiProperty } from '@nestjs/swagger';

export class AuthResetPasswordDto {
  @ApiProperty({
    example: 'new-password',
    description: 'New password',
  })
  @IsValidPassword()
  password: string;
}
