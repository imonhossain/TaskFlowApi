import { Injectable, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Activity } from './activity.entity';
import { Task } from '../tasks/task.entity';
import { Project } from '../projects/project.entity';
import { ProjectMember } from '../projects/project-member.entity';
import { QueryActivityDto } from './dto';

@Injectable()
export class ActivitiesService {
  constructor(
    @InjectRepository(Activity)
    private readonly activityRepository: Repository<Activity>,
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>,
    @InjectRepository(ProjectMember)
    private readonly projectMemberRepository: Repository<ProjectMember>,
  ) {}

  async findAll(
    queryDto: QueryActivityDto,
    userId: string,
  ): Promise<Activity[]> {
    const queryBuilder = this.activityRepository
      .createQueryBuilder('activity')
      .leftJoinAndSelect('activity.user', 'user')
      .orderBy('activity.createdAt', 'DESC');

    // Filter by entity type
    if (queryDto.entityType) {
      queryBuilder.andWhere('activity.entityType = :entityType', {
        entityType: queryDto.entityType,
      });
    }

    // Filter by entity ID
    if (queryDto.entityId) {
      queryBuilder.andWhere('activity.entityId = :entityId', {
        entityId: queryDto.entityId,
      });
    }

    // Filter by user who performed the action
    if (queryDto.userId) {
      queryBuilder.andWhere('activity.userId = :activityUserId', {
        activityUserId: queryDto.userId,
      });
    }

    // Filter by action type
    if (queryDto.action) {
      queryBuilder.andWhere('activity.action = :action', {
        action: queryDto.action,
      });
    }

    // If filtering by project, get tasks for that project
    if (queryDto.projectId) {
      // Verify user has access to project
      const hasAccess = await this.checkProjectAccess(
        queryDto.projectId,
        userId,
      );
      if (!hasAccess) {
        throw new ForbiddenException('You do not have access to this project');
      }

      const taskIds = await this.taskRepository
        .createQueryBuilder('task')
        .select('task.id')
        .where('task.projectId = :projectId', { projectId: queryDto.projectId })
        .getMany();

      const ids = taskIds.map((t) => t.id);
      if (ids.length > 0) {
        queryBuilder.andWhere(
          "(activity.entityType = 'task' AND activity.entityId IN (:...taskIds))",
          { taskIds: ids },
        );
      } else {
        // No tasks in project, return empty
        return [];
      }
    } else {
      // Without project filter, only show activities for projects user has access to
      const accessibleProjectIds = await this.getUserAccessibleProjects(userId);

      if (accessibleProjectIds.length === 0) {
        return [];
      }

      // Get task IDs for accessible projects
      const taskIds = await this.taskRepository
        .createQueryBuilder('task')
        .select('task.id')
        .where('task.projectId IN (:...projectIds)', {
          projectIds: accessibleProjectIds,
        })
        .getMany();

      const ids = taskIds.map((t) => t.id);
      if (ids.length > 0) {
        queryBuilder.andWhere(
          "(activity.entityType = 'task' AND activity.entityId IN (:...taskIds))",
          { taskIds: ids },
        );
      } else {
        return [];
      }
    }

    queryBuilder.take(100); // Limit results

    const activities = await queryBuilder.getMany();

    // Remove sensitive data
    return activities.map((activity) => {
      if (activity.user) {
        delete (activity.user as Partial<{ password: string }>).password;
      }
      return activity;
    });
  }

  async findByTask(taskId: string, userId: string): Promise<Activity[]> {
    // Get the task to verify access
    const task = await this.taskRepository.findOne({ where: { id: taskId } });
    if (!task) {
      return [];
    }

    // Check access
    const hasAccess = await this.checkProjectAccess(task.projectId, userId);
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this task');
    }

    const activities = await this.activityRepository.find({
      where: { entityType: 'task', entityId: taskId },
      relations: ['user'],
      order: { createdAt: 'DESC' },
    });

    return activities.map((activity) => {
      if (activity.user) {
        delete (activity.user as Partial<{ password: string }>).password;
      }
      return activity;
    });
  }

  async findByProject(projectId: string, userId: string): Promise<Activity[]> {
    // Check access
    const hasAccess = await this.checkProjectAccess(projectId, userId);
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this project');
    }

    // Get all task IDs for this project
    const tasks = await this.taskRepository.find({
      where: { projectId },
      select: ['id'],
    });

    const taskIds = tasks.map((t) => t.id);
    if (taskIds.length === 0) {
      return [];
    }

    const activities = await this.activityRepository
      .createQueryBuilder('activity')
      .leftJoinAndSelect('activity.user', 'user')
      .where("activity.entityType = 'task'")
      .andWhere('activity.entityId IN (:...taskIds)', { taskIds })
      .orderBy('activity.createdAt', 'DESC')
      .take(100)
      .getMany();

    return activities.map((activity) => {
      if (activity.user) {
        delete (activity.user as Partial<{ password: string }>).password;
      }
      return activity;
    });
  }

  async getMyActivities(userId: string): Promise<Activity[]> {
    const activities = await this.activityRepository.find({
      where: { userId },
      relations: ['user'],
      order: { createdAt: 'DESC' },
      take: 50,
    });

    return activities.map((activity) => {
      if (activity.user) {
        delete (activity.user as Partial<{ password: string }>).password;
      }
      return activity;
    });
  }

  // Helper methods
  private async checkProjectAccess(
    projectId: string,
    userId: string,
  ): Promise<boolean> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId },
    });

    if (!project) {
      return false;
    }

    if (project.ownerId === userId) {
      return true;
    }

    const member = await this.projectMemberRepository.findOne({
      where: { projectId, userId },
    });

    return !!member;
  }

  private async getUserAccessibleProjects(userId: string): Promise<string[]> {
    // Get projects owned by user
    const ownedProjects = await this.projectRepository.find({
      where: { ownerId: userId },
      select: ['id'],
    });

    // Get projects user is a member of
    const memberships = await this.projectMemberRepository.find({
      where: { userId },
      select: ['projectId'],
    });

    const projectIds = new Set<string>();
    ownedProjects.forEach((p) => projectIds.add(p.id));
    memberships.forEach((m) => projectIds.add(m.projectId));

    return Array.from(projectIds);
  }
}
