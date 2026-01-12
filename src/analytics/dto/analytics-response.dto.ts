import { ApiProperty } from '@nestjs/swagger';

export class TaskStatsDto {
  @ApiProperty({ description: 'Total number of tasks' })
  totalTasks: number;

  @ApiProperty({ description: 'Number of completed tasks' })
  completedTasks: number;

  @ApiProperty({ description: 'Number of tasks in progress' })
  inProgressTasks: number;

  @ApiProperty({ description: 'Number of todo tasks' })
  todoTasks: number;

  @ApiProperty({ description: 'Number of high priority tasks' })
  highPriorityTasks: number;
}

export class TaskDistributionDto {
  @ApiProperty({ description: 'Status label' })
  label: string;

  @ApiProperty({ description: 'Percentage value' })
  value: number;

  @ApiProperty({ description: 'Number of tasks' })
  count: number;
}

export class WeeklyActivityDto {
  @ApiProperty({ description: 'Day of week' })
  day: string;

  @ApiProperty({ description: 'Date string' })
  date: string;

  @ApiProperty({ description: 'Number of tasks created' })
  created: number;

  @ApiProperty({ description: 'Number of tasks completed' })
  completed: number;
}

export class RecentActivityDto {
  @ApiProperty({ description: 'Task ID' })
  taskId: string;

  @ApiProperty({ description: 'Task title' })
  taskTitle: string;

  @ApiProperty({ description: 'Activity type' })
  type: 'created' | 'completed' | 'updated';

  @ApiProperty({ description: 'Timestamp' })
  timestamp: Date;
}

export class AnalyticsResponseDto {
  @ApiProperty({ type: TaskStatsDto })
  stats: TaskStatsDto;

  @ApiProperty({ type: [TaskDistributionDto] })
  distribution: TaskDistributionDto[];

  @ApiProperty({ type: [WeeklyActivityDto] })
  weeklyActivity: WeeklyActivityDto[];

  @ApiProperty({ type: [RecentActivityDto] })
  recentActivity: RecentActivityDto[];
}
