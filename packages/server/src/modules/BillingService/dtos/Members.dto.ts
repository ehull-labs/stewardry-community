import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsInt, IsNotEmpty, MaxLength } from 'class-validator';

export class InviteMemberDto {
  @ApiProperty({ example: 'someone@example.com' })
  @IsEmail()
  @IsNotEmpty()
  @MaxLength(255)
  email: string;

  @ApiProperty({ description: 'The role to give the member.', example: 3 })
  @IsInt()
  roleId: number;
}
