import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Task } from './task.entity';
import { CreateTaskDto, UpdateTaskDto, QueryTaskDto } from './dto';
import { TaskStatus } from '../common/enums';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
  ) {}

  async create(createTaskDto: CreateTaskDto, userId: string): Promise<Task> {
    // Get next position for the task
    const maxPositionResult = await this.taskRepository
      .createQueryBuilder('task')
      .select('MAX(task.position)', 'maxPosition')
      .where('task.creatorId = :creatorId', { creatorId: userId })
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
    return this.findOne(savedTask.id, userId);
  }

  async findAll(queryDto: QueryTaskDto, userId: string): Promise<Task[]> {
    const queryBuilder = this.taskRepository
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.assignee', 'assignee')
      .leftJoinAndSelect('task.creator', 'creator')
      .where('task.creatorId = :userId', { userId });

    // Apply filters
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

    queryBuilder
      .orderBy('task.status', 'ASC')
      .addOrderBy('task.position', 'ASC')
      .addOrderBy('task.createdAt', 'DESC');

    const tasks = await queryBuilder.getMany();

    // Remove sensitive data
    return tasks.map((task) => this.sanitizeTask(task));
  }

  async findOne(id: string, userId: string): Promise<Task> {
    const task = await this.taskRepository.findOne({
      where: { id },
      relations: ['assignee', 'creator'],
    });

    if (!task) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    // Check access - only creator can view
    if (task.creatorId !== userId) {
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
    });

    if (!task) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    // Check access
    if (task.creatorId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }

    // Update task
    Object.assign(task, updateTaskDto);
    await this.taskRepository.save(task);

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
    if (task.creatorId !== userId) {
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
        .where('creatorId = :creatorId', { creatorId: userId })
        .andWhere('status = :status', { status: oldStatus })
        .andWhere('position > :position', { position: oldPosition })
        .execute();

      // Make room in new column - shift tasks down
      await this.taskRepository
        .createQueryBuilder()
        .update(Task)
        .set({ position: () => 'position + 1' })
        .where('creatorId = :creatorId', { creatorId: userId })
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
          .where('creatorId = :creatorId', { creatorId: userId })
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
          .where('creatorId = :creatorId', { creatorId: userId })
          .andWhere('status = :status', { status: task.status })
          .andWhere('position >= :newPosition', { newPosition })
          .andWhere('position < :oldPosition', { oldPosition })
          .execute();
      }
      task.position = newPosition;
    }

    await this.taskRepository.save(task);

    return this.findOne(id, userId);
  }

  async remove(id: string, userId: string): Promise<void> {
    const task = await this.taskRepository.findOne({ where: { id } });

    if (!task) {
      throw new NotFoundException(`Task with ID "${id}" not found`);
    }

    // Check access
    if (task.creatorId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }

    // Reorder remaining tasks
    await this.taskRepository
      .createQueryBuilder()
      .update(Task)
      .set({ position: () => 'position - 1' })
      .where('creatorId = :creatorId', { creatorId: userId })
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
    if (task.creatorId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }

    task.assigneeId = assigneeId;
    await this.taskRepository.save(task);

    return this.findOne(id, userId);
  }

  private sanitizeTask(task: Task): Task {
    if (task.assignee) {
      delete (task.assignee as Partial<{ password: string }>).password;
    }
    if (task.creator) {
      delete (task.creator as Partial<{ password: string }>).password;
    }
    return task;
  }
}
