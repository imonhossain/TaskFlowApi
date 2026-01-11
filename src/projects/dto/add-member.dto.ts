import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { ProjectRole } from '../../common/enums';

export class AddMemberDto {
  @ApiProperty({
    description: 'User ID to add as member',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  @IsNotEmpty()
  userId: string;

  @ApiPropertyOptional({
    description: 'Role in the project',
    enum: ProjectRole,
    default: ProjectRole.MEMBER,
  })
  @IsOptional()
  @IsEnum(ProjectRole)
  role?: ProjectRole;
}
