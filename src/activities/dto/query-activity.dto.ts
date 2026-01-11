import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsEnum, IsUUID, IsString } from 'class-validator';
import { ActivityAction } from '../../common/enums';

export class QueryActivityDto {
  @ApiPropertyOptional({
    description: 'Filter by entity type (e.g., "task", "project")',
  })
  @IsOptional()
  @IsString()
  entityType?: string;

  @ApiPropertyOptional({ description: 'Filter by entity ID' })
  @IsOptional()
  @IsUUID()
  entityId?: string;

  @ApiPropertyOptional({ description: 'Filter by user ID' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({
    description: 'Filter by action',
    enum: ActivityAction,
  })
  @IsOptional()
  @IsEnum(ActivityAction)
  action?: ActivityAction;

  @ApiPropertyOptional({
    description: 'Filter by project ID (for task activities)',
  })
  @IsOptional()
  @IsUUID()
  projectId?: string;
}
