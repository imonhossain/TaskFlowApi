import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProjectRole } from '../../common/enums';
import { UserResponseDto } from '../../users/dto';

export class ProjectMemberResponseDto {
  @ApiProperty({
    description: 'Membership ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  id: string;

  @ApiProperty({
    description: 'Project ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  projectId: string;

  @ApiProperty({
    description: 'User ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  userId: string;

  @ApiProperty({
    description: 'Role in the project',
    enum: ProjectRole,
    example: ProjectRole.MEMBER,
  })
  role: ProjectRole;

  @ApiProperty({
    description: 'Join date',
    example: '2024-01-01T00:00:00.000Z',
  })
  joinedAt: Date;

  @ApiPropertyOptional({
    description: 'User details',
    type: UserResponseDto,
  })
  user?: UserResponseDto;
}

export class ProjectResponseDto {
  @ApiProperty({
    description: 'Project ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  id: string;

  @ApiProperty({
    description: 'Project name',
    example: 'My Project',
  })
  name: string;

  @ApiPropertyOptional({
    description: 'Project description',
    example: 'A description of my project',
  })
  description?: string;

  @ApiProperty({
    description: 'Project key (unique identifier)',
    example: 'PROJ',
  })
  key: string;

  @ApiPropertyOptional({
    description: 'Project color (hex)',
    example: '#FF5733',
  })
  color?: string;

  @ApiProperty({
    description: 'Owner user ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  ownerId: string;

  @ApiProperty({
    description: 'Archive status',
    example: false,
  })
  isArchived: boolean;

  @ApiProperty({
    description: 'Creation date',
    example: '2024-01-01T00:00:00.000Z',
  })
  createdAt: Date;

  @ApiProperty({
    description: 'Last update date',
    example: '2024-01-01T00:00:00.000Z',
  })
  updatedAt: Date;

  @ApiPropertyOptional({
    description: 'Owner details',
    type: UserResponseDto,
  })
  owner?: UserResponseDto;

  @ApiPropertyOptional({
    description: 'Project members',
    type: [ProjectMemberResponseDto],
  })
  members?: ProjectMemberResponseDto[];
}
