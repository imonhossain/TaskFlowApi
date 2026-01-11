import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ActivityAction } from '../../common/enums';
import { UserResponseDto } from '../../users/dto';

export class ActivityMetadataDto {
  @ApiPropertyOptional({
    description: 'Task title (for task activities)',
    example: 'Implement login feature',
  })
  title?: string;

  @ApiPropertyOptional({
    description: 'Task title reference',
    example: 'Implement login feature',
  })
  taskTitle?: string;

  @ApiPropertyOptional({
    description: 'Project ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  projectId?: string;

  @ApiPropertyOptional({
    description: 'Changes made (for update activities)',
    example: { status: { from: 'TODO', to: 'IN_PROGRESS' } },
  })
  changes?: Record<string, { from: any; to: any }>;

  @ApiPropertyOptional({
    description: 'Previous value (for status/assignment changes)',
    example: 'TODO',
  })
  from?: any;

  @ApiPropertyOptional({
    description: 'New value (for status/assignment changes)',
    example: 'IN_PROGRESS',
  })
  to?: any;
}

export class ActivityResponseDto {
  @ApiProperty({
    description: 'Activity ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  id: string;

  @ApiProperty({
    description: 'Action performed',
    enum: ActivityAction,
    example: ActivityAction.CREATED,
  })
  action: ActivityAction;

  @ApiProperty({
    description: 'Entity type (e.g., task, project)',
    example: 'task',
  })
  entityType: string;

  @ApiProperty({
    description: 'Entity ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  entityId: string;

  @ApiProperty({
    description: 'User ID who performed the action',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  userId: string;

  @ApiPropertyOptional({
    description: 'Additional metadata about the action',
    type: ActivityMetadataDto,
  })
  metadata?: ActivityMetadataDto;

  @ApiProperty({
    description: 'Activity timestamp',
    example: '2024-01-01T00:00:00.000Z',
  })
  createdAt: Date;

  @ApiPropertyOptional({
    description: 'User who performed the action',
    type: UserResponseDto,
  })
  user?: UserResponseDto;
}
