import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { Task } from '../tasks/task.entity';
import { TaskStatus, TaskPriority } from '../common/enums';
import {
  AnalyticsResponseDto,
  TaskStatsDto,
  TaskDistributionDto,
  WeeklyActivityDto,
  RecentActivityDto,
} from './dto';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
  ) {}

  async getAnalytics(userId: string): Promise<AnalyticsResponseDto> {
    const [stats, distribution, weeklyActivity, recentActivity] =
      await Promise.all([
        this.getTaskStats(userId),
        this.getTaskDistribution(userId),
        this.getWeeklyActivity(userId),
        this.getRecentActivity(userId),
      ]);

    return {
      stats,
      distribution,
      weeklyActivity,
      recentActivity,
    };
  }

  private async getTaskStats(userId: string): Promise<TaskStatsDto> {
    const tasks = await this.taskRepository.find({
      where: { creatorId: userId },
    });

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(
      (t) => t.status === TaskStatus.DONE,
    ).length;
    const inProgressTasks = tasks.filter(
      (t) => t.status === TaskStatus.IN_PROGRESS,
    ).length;
    const todoTasks = tasks.filter((t) => t.status === TaskStatus.TODO).length;
    const highPriorityTasks = tasks.filter(
      (t) => t.priority === TaskPriority.HIGH,
    ).length;

    return {
      totalTasks,
      completedTasks,
      inProgressTasks,
      todoTasks,
      highPriorityTasks,
    };
  }

  private async getTaskDistribution(
    userId: string,
  ): Promise<TaskDistributionDto[]> {
    const tasks = await this.taskRepository.find({
      where: { creatorId: userId },
    });

    const total = tasks.length || 1;
    const completed = tasks.filter((t) => t.status === TaskStatus.DONE).length;
    const inProgress = tasks.filter(
      (t) => t.status === TaskStatus.IN_PROGRESS,
    ).length;
    const todo = tasks.filter((t) => t.status === TaskStatus.TODO).length;

    return [
      {
        label: 'Completed',
        value: Math.round((completed / total) * 100),
        count: completed,
      },
      {
        label: 'In Progress',
        value: Math.round((inProgress / total) * 100),
        count: inProgress,
      },
      {
        label: 'To Do',
        value: Math.round((todo / total) * 100),
        count: todo,
      },
    ];
  }

  private async getWeeklyActivity(
    userId: string,
  ): Promise<WeeklyActivityDto[]> {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const result: WeeklyActivityDto[] = [];

    // Get last 7 days
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - i);

      const nextDate = new Date(date);
      nextDate.setDate(nextDate.getDate() + 1);

      const tasksCreated = await this.taskRepository.count({
        where: {
          creatorId: userId,
          createdAt: Between(date, nextDate),
        },
      });

      const tasksCompleted = await this.taskRepository.count({
        where: {
          creatorId: userId,
          status: TaskStatus.DONE,
          updatedAt: Between(date, nextDate),
        },
      });

      result.push({
        day: days[date.getDay()],
        date: date.toISOString().split('T')[0],
        created: tasksCreated,
        completed: tasksCompleted,
      });
    }

    return result;
  }

  private async getRecentActivity(
    userId: string,
  ): Promise<RecentActivityDto[]> {
    // Get recently created or updated tasks
    const recentTasks = await this.taskRepository.find({
      where: { creatorId: userId },
      order: { updatedAt: 'DESC' },
      take: 10,
    });

    return recentTasks.map((task) => {
      let type: 'created' | 'completed' | 'updated' = 'updated';

      // If created and updated are same (within 1 second), it's newly created
      const createdTime = new Date(task.createdAt).getTime();
      const updatedTime = new Date(task.updatedAt).getTime();

      if (Math.abs(updatedTime - createdTime) < 1000) {
        type = 'created';
      } else if (task.status === TaskStatus.DONE) {
        type = 'completed';
      }

      return {
        taskId: task.id,
        taskTitle: task.title,
        type,
        timestamp: task.updatedAt,
      };
    });
  }
}
