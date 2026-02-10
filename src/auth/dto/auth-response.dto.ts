import { ApiProperty } from '@nestjs/swagger';
import { UserResponseDto } from '../../users/dto';

export class AuthResponseDto {
  @ApiProperty({
    description: 'User information',
    type: UserResponseDto,
  })
  user: UserResponseDto;
}

export class LogoutResponseDto {
  @ApiProperty({
    description: 'Logout message',
    example: 'Logged out successfully',
  })
  message: string;
}
