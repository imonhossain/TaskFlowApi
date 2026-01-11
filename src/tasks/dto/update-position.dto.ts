import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, Min } from 'class-validator';
import { TaskStatus } from '../../common/enums';

export class UpdatePositionDto {
  @ApiProperty({
    description: 'The new status (column) for the task',
    enum: TaskStatus,
  })
  @IsEnum(TaskStatus)
  status: TaskStatus;

  @ApiProperty({
    description: 'The new position within the column',
    minimum: 0,
  })
  @IsInt()
  @Min(0)
  position: number;
}
