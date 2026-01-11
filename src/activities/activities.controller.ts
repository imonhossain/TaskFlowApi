import { Controller, Get, Param, Query, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { ActivitiesService } from './activities.service';
import { QueryActivityDto, ActivityResponseDto } from './dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../users/user.entity';

@ApiTags('activities')
@ApiBearerAuth()
@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get()
  @ApiOperation({ summary: 'Get activities with optional filters' })
  @ApiQuery({
    name: 'entityType',
    required: false,
    description: 'Filter by entity type (e.g., "task")',
    type: 'string',
  })
  @ApiQuery({
    name: 'entityId',
    required: false,
    description: 'Filter by entity ID',
    type: 'string',
  })
  @ApiQuery({
    name: 'userId',
    required: false,
    description: 'Filter by user who performed action',
    type: 'string',
  })
  @ApiQuery({
    name: 'action',
    required: false,
    description: 'Filter by action type',
    enum: [
      'created',
      'updated',
      'deleted',
      'assigned',
      'unassigned',
      'status_changed',
    ],
  })
  @ApiQuery({
    name: 'projectId',
    required: false,
    description: 'Filter by project',
    type: 'string',
  })
  @ApiResponse({
    status: 200,
    description: 'Return activities',
    type: [ActivityResponseDto],
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - no access to project' })
  findAll(@Query() queryDto: QueryActivityDto, @CurrentUser() user: User) {
    return this.activitiesService.findAll(queryDto, user.id);
  }

  @Get('me')
  @ApiOperation({ summary: 'Get my recent activities' })
  @ApiResponse({
    status: 200,
    description: 'Return user activities',
    type: [ActivityResponseDto],
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getMyActivities(@CurrentUser() user: User) {
    return this.activitiesService.getMyActivities(user.id);
  }

  @Get('task/:taskId')
  @ApiOperation({ summary: 'Get activities for a specific task' })
  @ApiParam({ name: 'taskId', description: 'Task UUID', type: 'string' })
  @ApiResponse({
    status: 200,
    description: 'Return task activities',
    type: [ActivityResponseDto],
  })
  @ApiResponse({ status: 400, description: 'Invalid UUID' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - no access to task' })
  findByTask(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @CurrentUser() user: User,
  ) {
    return this.activitiesService.findByTask(taskId, user.id);
  }

  @Get('project/:projectId')
  @ApiOperation({ summary: 'Get activities for a specific project' })
  @ApiParam({ name: 'projectId', description: 'Project UUID', type: 'string' })
  @ApiResponse({
    status: 200,
    description: 'Return project activities',
    type: [ActivityResponseDto],
  })
  @ApiResponse({ status: 400, description: 'Invalid UUID' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - no access to project' })
  findByProject(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: User,
  ) {
    return this.activitiesService.findByProject(projectId, user.id);
  }
}
