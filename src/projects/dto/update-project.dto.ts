import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateProjectDto } from './create-project.dto';

export class UpdateProjectDto extends PartialType(
  OmitType(CreateProjectDto, ['key'] as const),
) {
  @ApiPropertyOptional({
    description: 'Archive status',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;
}
