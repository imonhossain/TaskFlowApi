import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Activity } from './activity.entity';
import { Task } from '../tasks/task.entity';
import { Project } from '../projects/project.entity';
import { ProjectMember } from '../projects/project-member.entity';
import { ActivitiesController } from './activities.controller';
import { ActivitiesService } from './activities.service';

@Module({
  imports: [TypeOrmModule.forFeature([Activity, Task, Project, ProjectMember])],
  controllers: [ActivitiesController],
  providers: [ActivitiesService],
  exports: [TypeOrmModule, ActivitiesService],
})
export class ActivitiesModule {}
