import { Controller, Get } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import { AnalyticsResponseDto } from './dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../users/user.entity';

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get()
  @ApiOperation({ summary: 'Get analytics data for current user' })
  @ApiResponse({
    status: 200,
    description: 'Analytics data',
    type: AnalyticsResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getAnalytics(@CurrentUser() user: User): Promise<AnalyticsResponseDto> {
    return this.analyticsService.getAnalytics(user.id);
  }
}
