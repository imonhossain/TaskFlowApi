import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TaskStatus, TaskPriority } from '../../common/enums';
import { UserResponseDto } from '../../users/dto';

export class TaskResponseDto {
  @ApiProperty({
    description: 'Task ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  id: string;

  @ApiProperty({
    description: 'Task title',
    example: 'Implement login feature',
  })
  title: string;

  @ApiPropertyOptional({
    description: 'Task description',
    example: 'Implement OAuth2 login with Google',
  })
  description?: string;

  @ApiProperty({
    description: 'Task status',
    enum: TaskStatus,
    example: TaskStatus.TODO,
  })
  status: TaskStatus;

  @ApiProperty({
    description: 'Task priority',
    enum: TaskPriority,
    example: TaskPriority.MEDIUM,
  })
  priority: TaskPriority;

  @ApiProperty({
    description: 'Project ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  projectId: string;

  @ApiPropertyOptional({
    description: 'Assignee user ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  assigneeId?: string | null;

  @ApiProperty({
    description: 'Creator user ID',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  creatorId: string;

  @ApiPropertyOptional({
    description: 'Due date',
    example: '2024-12-31T23:59:59.000Z',
  })
  dueDate?: Date;

  @ApiProperty({
    description: 'Position for ordering within status column',
    example: 0,
  })
  position: number;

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
    description: 'Assignee details',
    type: UserResponseDto,
  })
  assignee?: UserResponseDto;

  @ApiPropertyOptional({
    description: 'Creator details',
    type: UserResponseDto,
  })
  creator?: UserResponseDto;
}
