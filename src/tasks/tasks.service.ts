import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Task } from './task.entity';
import { Project } from '../projects/project.entity';
import { ProjectMember } from '../projects/project-member.entity';
import { Activity } from '../activities/activity.entity';
import { CreateTaskDto, UpdateTaskDto, QueryTaskDto } from './dto';
import { ActivityAction, TaskStatus } from '../common/enums';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>,
    @InjectRepository(ProjectMember)
    private readonly projectMemberRepository: Repository<ProjectMember>,
    @InjectRepository(Activity)
    private readonly activityRepository: Repository<Activity>,
  ) {}

  async create(createTaskDto: CreateTaskDto, userId: string): Promise<Task> {
    // Check if project exists
    const project = await this.projectRepository.findOne({
      where: { id: createTaskDto.projectId },
    });

    if (!project) {
      throw new NotFoundException(
        `Project with ID "${createTaskDto.projectId}" not found`,
      );
    }

    // Check if user has access to project
    const hasAccess = await this.checkProjectAccess(
      createTaskDto.projectId,
      userId,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this project');
    }

    // If assignee is provided, validate they are a project member
    if (createTaskDto.assigneeId) {
      const isAssigneeMember = await this.checkProjectAccess(
        createTaskDto.projectId,
        createTaskDto.assigneeId,
      );
      if (!isAssigneeMember) {
        throw new BadRequestException(
          'Assignee must be a member of the project',
        );
      }
    }

    // Get next position for the task
    const maxPositionResult = await this.taskRepository
      .createQueryBuilder('task')
      .select('MAX(task.position)', 'maxPosition')
      .where('task.projectId = :projectId', {
        projectId: createTaskDto.projectId,
      })
      .andWhere('task.status = :status', { status: TaskStatus.TODO })
      .getRawOne<{ maxPosition: number | null }>();

    const position =
      ((maxPositionResult?.maxPosition as number | null) ?? -1) + 1;

    // Create task
    const task = this.taskRepository.create({
      ...createTaskDto,
      creatorId: userId,
      position,
      status: TaskStatus.TODO,
    });

    const savedTask = await this.taskRepository.save(task);

    // Log activity
    await this.logActivity(
      ActivityAction.CREATED,
      'task',
      savedTask.id,
      userId,
      {
        title: savedTask.title,
        projectId: savedTask.projectId,
      },
    );

    return this.findOne(savedTask.id, userId);
  }

  async findAll(queryDto: QueryTaskDto, userId: string): Promise<Task[]> {
    const queryBuilder = this.taskRepository
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.project', 'project')
      .leftJoinAndSelect('task.assignee', 'assignee')
      .leftJoinAndSelect('task.creator', 'creator')
      .leftJoin('project.members', 'member');

    // User must be project owner or member
    queryBuilder.where(
      '(project.ownerId = :userId OR member.userId = :userId)',
      { userId },
    );

    // Apply filters
    if (queryDto.projectId) {
      queryBuilder.andWhere('task.projectId = :projectId', {
        projectId: queryDto.projectId,
      });
    }

    if (queryDto.status) {
      queryBuilder.andWhere('task.status = :status', {
        status: queryDto.status,
      });
    }

    if (queryDto.priority) {
      queryBuilder.andWhere('task.priority = :priority', {
        priority: queryDto.priority,
      });
    }

    if (queryDto.assigneeId) {
      queryBuilder.andWhere('task.assigneeId = :assigneeId', {
        assigneeId: queryDto.assigneeId,
      });
    }

    if (queryDto.creatorId) {
      queryBuilder.andWhere('task.creatorId = :creatorId', {
        creatorId: queryDto.creatorId,
      });
    }

    queryBuilder
      .orderBy('task.status', 'ASC')
      .addOrderBy('task.position', 'ASC')
      .addOrderBy('task.createdAt', 'DESC');

    const tasks = await queryBuilder.getMany();

    // Remove sensitive data
    return tasks.map((task) => this.sanitizeTask(task));
  }

  async findByProject(projectId: string, userId: string): Promise<Task[]> {
    // Check access
    const hasAccess = await this.checkProjectAccess(projectId, userId);
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this project');
    }

    const tasks = await this.taskRepository.find({
      where: { projectId },
      relations: ['assignee', 'creator'],
      order: { status: 'ASC', position: 'ASC', createdAt: 'DESC' },
    });

    return tasks.map((task) => this.sanitizeTask(task));
  }

  async findOne(id: string, userId: string): Promise<Task> {
    const task = await this.taskRepository.findOne({
      where: { id },
      relations: ['project', 'assignee', 'creator'],
    });

    if (!task) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    // Check access
    const hasAccess = await this.checkProjectAccess(task.projectId, userId);
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this task');
    }

    return this.sanitizeTask(task);
  }

  async update(
    id: string,
    updateTaskDto: UpdateTaskDto,
    userId: string,
  ): Promise<Task> {
    const task = await this.taskRepository.findOne({
      where: { id },
      relations: ['project'],
    });

    if (!task) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    // Check access
    const hasAccess = await this.checkProjectAccess(task.projectId, userId);
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this task');
    }

    // If assignee is being changed, validate they are a project member
    if (
      updateTaskDto.assigneeId !== undefined &&
      updateTaskDto.assigneeId !== null
    ) {
      const isAssigneeMember = await this.checkProjectAccess(
        task.projectId,
        updateTaskDto.assigneeId,
      );
      if (!isAssigneeMember) {
        throw new BadRequestException(
          'Assignee must be a member of the project',
        );
      }
    }

    // Track changes for activity log
    const changes: Record<string, { from: any; to: any }> = {};

    if (
      updateTaskDto.status !== undefined &&
      updateTaskDto.status !== task.status
    ) {
      changes.status = { from: task.status, to: updateTaskDto.status };
    }
    if (
      updateTaskDto.assigneeId !== undefined &&
      updateTaskDto.assigneeId !== task.assigneeId
    ) {
      changes.assignee = {
        from: task.assigneeId,
        to: updateTaskDto.assigneeId,
      };
    }
    if (
      updateTaskDto.priority !== undefined &&
      updateTaskDto.priority !== task.priority
    ) {
      changes.priority = { from: task.priority, to: updateTaskDto.priority };
    }
    if (
      updateTaskDto.title !== undefined &&
      updateTaskDto.title !== task.title
    ) {
      changes.title = { from: task.title, to: updateTaskDto.title };
    }

    // Update task
    Object.assign(task, updateTaskDto);
    await this.taskRepository.save(task);

    // Log activity if there were changes
    if (Object.keys(changes).length > 0) {
      await this.logActivity(ActivityAction.UPDATED, 'task', task.id, userId, {
        changes,
        taskTitle: task.title,
      });
    }

    return this.findOne(id, userId);
  }

  async updatePosition(
    id: string,
    newStatus: TaskStatus,
    newPosition: number,
    userId: string,
  ): Promise<Task> {
    const task = await this.taskRepository.findOne({ where: { id } });

    if (!task) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    // Check access
    const hasAccess = await this.checkProjectAccess(task.projectId, userId);
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this task');
    }

    const oldStatus = task.status;
    const oldPosition = task.position;

    // If status changed, we need to reorder both columns
    if (oldStatus !== newStatus) {
      // Remove from old column - shift tasks up
      await this.taskRepository
        .createQueryBuilder()
        .update(Task)
        .set({ position: () => 'position - 1' })
        .where('projectId = :projectId', { projectId: task.projectId })
        .andWhere('status = :status', { status: oldStatus })
        .andWhere('position > :position', { position: oldPosition })
        .execute();

      // Make room in new column - shift tasks down
      await this.taskRepository
        .createQueryBuilder()
        .update(Task)
        .set({ position: () => 'position + 1' })
        .where('projectId = :projectId', { projectId: task.projectId })
        .andWhere('status = :status', { status: newStatus })
        .andWhere('position >= :position', { position: newPosition })
        .execute();

      task.status = newStatus;
      task.position = newPosition;
    } else {
      // Same column, just reorder
      if (newPosition > oldPosition) {
        // Moving down - shift tasks up
        await this.taskRepository
          .createQueryBuilder()
          .update(Task)
          .set({ position: () => 'position - 1' })
          .where('projectId = :projectId', { projectId: task.projectId })
          .andWhere('status = :status', { status: task.status })
          .andWhere('position > :oldPosition', { oldPosition })
          .andWhere('position <= :newPosition', { newPosition })
          .execute();
      } else if (newPosition < oldPosition) {
        // Moving up - shift tasks down
        await this.taskRepository
          .createQueryBuilder()
          .update(Task)
          .set({ position: () => 'position + 1' })
          .where('projectId = :projectId', { projectId: task.projectId })
          .andWhere('status = :status', { status: task.status })
          .andWhere('position >= :newPosition', { newPosition })
          .andWhere('position < :oldPosition', { oldPosition })
          .execute();
      }
      task.position = newPosition;
    }

    await this.taskRepository.save(task);

    // Log activity if status changed
    if (oldStatus !== newStatus) {
      await this.logActivity(
        ActivityAction.STATUS_CHANGED,
        'task',
        task.id,
        userId,
        {
          from: oldStatus,
          to: newStatus,
          taskTitle: task.title,
        },
      );
    }

    return this.findOne(id, userId);
  }

  async remove(id: string, userId: string): Promise<void> {
    const task = await this.taskRepository.findOne({ where: { id } });

    if (!task) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    // Check access
    const hasAccess = await this.checkProjectAccess(task.projectId, userId);
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this task');
    }

    // Log activity before deletion
    await this.logActivity(ActivityAction.DELETED, 'task', task.id, userId, {
      title: task.title,
      projectId: task.projectId,
    });

    // Reorder remaining tasks
    await this.taskRepository
      .createQueryBuilder()
      .update(Task)
      .set({ position: () => 'position - 1' })
      .where('projectId = :projectId', { projectId: task.projectId })
      .andWhere('status = :status', { status: task.status })
      .andWhere('position > :position', { position: task.position })
      .execute();

    await this.taskRepository.remove(task);
  }

  async assignTask(
    id: string,
    assigneeId: string | null,
    userId: string,
  ): Promise<Task> {
    const task = await this.taskRepository.findOne({ where: { id } });

    if (!task) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    // Check access
    const hasAccess = await this.checkProjectAccess(task.projectId, userId);
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this task');
    }

    // If assigning (not unassigning), validate assignee is a project member
    if (assigneeId !== null) {
      const isAssigneeMember = await this.checkProjectAccess(
        task.projectId,
        assigneeId,
      );
      if (!isAssigneeMember) {
        throw new BadRequestException(
          'Assignee must be a member of the project',
        );
      }
    }

    const oldAssignee = task.assigneeId;
    task.assigneeId = assigneeId;
    await this.taskRepository.save(task);

    // Log activity
    await this.logActivity(ActivityAction.ASSIGNED, 'task', task.id, userId, {
      from: oldAssignee,
      to: assigneeId,
      taskTitle: task.title,
    });

    return this.findOne(id, userId);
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

    // Owner always has access
    if (project.ownerId === userId) {
      return true;
    }

    // Check if user is a member
    const member = await this.projectMemberRepository.findOne({
      where: { projectId, userId },
    });

    return !!member;
  }

  private async logActivity(
    action: ActivityAction,
    entityType: string,
    entityId: string,
    userId: string,
    metadata?: Record<string, any>,
  ): Promise<void> {
    const activity = this.activityRepository.create({
      action,
      entityType,
      entityId,
      userId,
      metadata,
    });
    await this.activityRepository.save(activity);
  }

  private sanitizeTask(task: Task): Task {
    if (task.assignee) {
      delete (task.assignee as Partial<{ password: string }>).password;
    }
    if (task.creator) {
      delete (task.creator as Partial<{ password: string }>).password;
    }
    if (task.project?.owner) {
      delete (task.project.owner as Partial<{ password: string }>).password;
    }
    return task;
  }
}
