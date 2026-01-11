import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import request from 'supertest';
import { App } from 'supertest/types';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { TasksModule } from '../src/tasks/tasks.module';
import { AuthModule } from '../src/auth/auth.module';
import { UsersModule } from '../src/users/users.module';
import { ProjectsModule } from '../src/projects/projects.module';
import { ActivitiesModule } from '../src/activities/activities.module';
import { Task } from '../src/tasks/task.entity';
import { User } from '../src/users/user.entity';
import { Project } from '../src/projects/project.entity';
import { ProjectMember } from '../src/projects/project-member.entity';
import { Activity } from '../src/activities/activity.entity';
import { TaskStatus, TaskPriority, ProjectRole } from '../src/common/enums';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';

interface AuthResponse {
  accessToken: string;
  user: { id: string };
}

interface ProjectResponse {
  id: string;
}

interface TaskResponse {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority?: string;
  creatorId: string;
  assigneeId?: string | null;
  projectId: string;
  position: number;
  creator?: { password?: string };
  assignee?: { password?: string };
}

describe('TasksController (e2e)', () => {
  let app: INestApplication<App>;
  let ownerToken: string;
  let memberToken: string;
  let nonMemberToken: string;
  let ownerId: string;
  let memberId: string;
  let projectId: string;
  let taskId: string;

  const ownerUser = {
    email: 'taskowner@example.com',
    password: 'password123',
    name: 'Task Owner',
  };

  const memberUser = {
    email: 'taskmember@example.com',
    password: 'password123',
    name: 'Task Member',
  };

  const nonMemberUser = {
    email: 'tasknonmember@example.com',
    password: 'password123',
    name: 'Non Member',
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
        }),
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: process.env.DB_HOST || 'localhost',
          port: parseInt(process.env.DB_PORT || '5433'),
          username: process.env.DB_USERNAME || 'postgres',
          password: process.env.DB_PASSWORD || 'password',
          database: process.env.DB_DATABASE || 'taskflow_test',
          entities: [User, Task, Project, ProjectMember, Activity],
          synchronize: true,
          dropSchema: true,
        }),
        AuthModule,
        UsersModule,
        ProjectsModule,
        TasksModule,
        ActivitiesModule,
      ],
      providers: [
        {
          provide: APP_GUARD,
          useClass: JwtAuthGuard,
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();

    // Register users and get tokens
    const ownerRes = await request(app.getHttpServer())
      .post('/auth/register')
      .send(ownerUser);
    const ownerBody = ownerRes.body as AuthResponse;
    ownerToken = ownerBody.accessToken;
    ownerId = ownerBody.user.id;

    const memberRes = await request(app.getHttpServer())
      .post('/auth/register')
      .send(memberUser);
    const memberBody = memberRes.body as AuthResponse;
    memberToken = memberBody.accessToken;
    memberId = memberBody.user.id;

    const nonMemberRes = await request(app.getHttpServer())
      .post('/auth/register')
      .send(nonMemberUser);
    const nonMemberBody = nonMemberRes.body as AuthResponse;
    nonMemberToken = nonMemberBody.accessToken;

    // Create a project
    const projectRes = await request(app.getHttpServer())
      .post('/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Task Test Project', key: 'TASK' });
    const projectBody = projectRes.body as ProjectResponse;
    projectId = projectBody.id;

    // Add member to project
    await request(app.getHttpServer())
      .post(`/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ userId: memberId, role: ProjectRole.MEMBER });
  }, 30000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('/tasks (POST)', () => {
    it('should create a new task', () => {
      return request(app.getHttpServer())
        .post('/tasks')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Test Task',
          description: 'Test Description',
          projectId: projectId,
          priority: TaskPriority.HIGH,
        })
        .expect(201)
        .expect((res: { body: TaskResponse }) => {
          expect(res.body.id).toBeDefined();
          expect(res.body.title).toBe('Test Task');
          expect(res.body.description).toBe('Test Description');
          expect(res.body.status).toBe(TaskStatus.TODO);
          expect(res.body.priority).toBe(TaskPriority.HIGH);
          expect(res.body.creatorId).toBe(ownerId);
          expect(res.body.position).toBe(0);
          taskId = res.body.id;
        });
    });

    it('should create task with assignee', () => {
      return request(app.getHttpServer())
        .post('/tasks')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Assigned Task',
          projectId: projectId,
          assigneeId: memberId,
        })
        .expect(201)
        .expect((res: { body: TaskResponse }) => {
          expect(res.body.assigneeId).toBe(memberId);
          expect(res.body.assignee).toBeDefined();
          expect(res.body.assignee?.password).toBeUndefined();
        });
    });

    it('should return 400 if assignee is not a project member', () => {
      return request(app.getHttpServer())
        .post('/tasks')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Invalid Assignee Task',
          projectId: projectId,
          assigneeId: '00000000-0000-0000-0000-000000000000',
        })
        .expect(400);
    });

    it('should return 400 if title is missing', () => {
      return request(app.getHttpServer())
        .post('/tasks')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          description: 'Test Description',
          projectId: projectId,
        })
        .expect(400);
    });

    it('should return 400 if projectId is missing', () => {
      return request(app.getHttpServer())
        .post('/tasks')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'No Project Task',
        })
        .expect(400);
    });

    it('should return 403 if user does not have access to project', () => {
      return request(app.getHttpServer())
        .post('/tasks')
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .send({
          title: 'Forbidden Task',
          projectId: projectId,
        })
        .expect(403);
    });

    it('should return 401 without token', () => {
      return request(app.getHttpServer())
        .post('/tasks')
        .send({
          title: 'Test Task',
          projectId: projectId,
        })
        .expect(401);
    });

    it('should allow project member to create task', () => {
      return request(app.getHttpServer())
        .post('/tasks')
        .set('Authorization', `Bearer ${memberToken}`)
        .send({
          title: 'Member Created Task',
          projectId: projectId,
        })
        .expect(201)
        .expect((res: { body: TaskResponse }) => {
          expect(res.body.creatorId).toBe(memberId);
        });
    });
  });

  describe('/tasks (GET)', () => {
    it('should return all tasks for user', () => {
      return request(app.getHttpServer())
        .get('/tasks')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: TaskResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          expect(res.body.length).toBeGreaterThan(0);
        });
    });

    it('should filter by projectId', () => {
      return request(app.getHttpServer())
        .get(`/tasks?projectId=${projectId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: TaskResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          res.body.forEach((task: TaskResponse) => {
            expect(task.projectId).toBe(projectId);
          });
        });
    });

    it('should filter by status', () => {
      return request(app.getHttpServer())
        .get(`/tasks?status=${TaskStatus.TODO}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: TaskResponse[] }) => {
          res.body.forEach((task: TaskResponse) => {
            expect(task.status).toBe(TaskStatus.TODO);
          });
        });
    });

    it('should return empty array for user with no project access', () => {
      return request(app.getHttpServer())
        .get('/tasks')
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(200)
        .expect((res: { body: TaskResponse[] }) => {
          expect(res.body.length).toBe(0);
        });
    });

    it('should return 401 without token', () => {
      return request(app.getHttpServer()).get('/tasks').expect(401);
    });
  });

  describe('/tasks/project/:projectId (GET)', () => {
    it('should return all tasks for a project', () => {
      return request(app.getHttpServer())
        .get(`/tasks/project/${projectId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: TaskResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          res.body.forEach((task: TaskResponse) => {
            expect(task.projectId).toBe(projectId);
          });
        });
    });

    it('should return 403 for non-member', () => {
      return request(app.getHttpServer())
        .get(`/tasks/project/${projectId}`)
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(403);
    });
  });

  describe('/tasks/:id (GET)', () => {
    it('should return a task by id', () => {
      return request(app.getHttpServer())
        .get(`/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: TaskResponse }) => {
          expect(res.body.id).toBe(taskId);
          expect(res.body.title).toBe('Test Task');
          expect(res.body.creator?.password).toBeUndefined();
        });
    });

    it('should return 403 for non-member', () => {
      return request(app.getHttpServer())
        .get(`/tasks/${taskId}`)
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(403);
    });

    it('should return 404 for non-existent task', () => {
      return request(app.getHttpServer())
        .get('/tasks/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
    });

    it('should return 400 for invalid UUID', () => {
      return request(app.getHttpServer())
        .get('/tasks/invalid-uuid')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400);
    });
  });

  describe('/tasks/:id (PATCH)', () => {
    it('should update a task', () => {
      return request(app.getHttpServer())
        .patch(`/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Updated Task',
          status: TaskStatus.IN_PROGRESS,
        })
        .expect(200)
        .expect((res: { body: TaskResponse }) => {
          expect(res.body.title).toBe('Updated Task');
          expect(res.body.status).toBe(TaskStatus.IN_PROGRESS);
        });
    });

    it('should update assignee', () => {
      return request(app.getHttpServer())
        .patch(`/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ assigneeId: memberId })
        .expect(200)
        .expect((res: { body: TaskResponse }) => {
          expect(res.body.assigneeId).toBe(memberId);
        });
    });

    it('should return 400 when assigning to non-member', () => {
      return request(app.getHttpServer())
        .patch(`/tasks/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ assigneeId: '00000000-0000-0000-0000-000000000000' })
        .expect(400);
    });

    it('should return 403 for non-member', () => {
      return request(app.getHttpServer())
        .patch(`/tasks/${taskId}`)
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .send({ title: 'Hacked' })
        .expect(403);
    });

    it('should return 404 for non-existent task', () => {
      return request(app.getHttpServer())
        .patch('/tasks/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Updated' })
        .expect(404);
    });
  });

  describe('/tasks/:id/position (PATCH)', () => {
    it('should update task position', () => {
      return request(app.getHttpServer())
        .patch(`/tasks/${taskId}/position`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          status: TaskStatus.DONE,
          position: 0,
        })
        .expect(200)
        .expect((res: { body: TaskResponse }) => {
          expect(res.body.status).toBe(TaskStatus.DONE);
          expect(res.body.position).toBe(0);
        });
    });

    it('should return 400 for invalid position', () => {
      return request(app.getHttpServer())
        .patch(`/tasks/${taskId}/position`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          status: TaskStatus.TODO,
          position: -1,
        })
        .expect(400);
    });
  });

  describe('/tasks/:id/assign (PATCH)', () => {
    it('should assign a task', () => {
      return request(app.getHttpServer())
        .patch(`/tasks/${taskId}/assign`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ assigneeId: ownerId })
        .expect(200)
        .expect((res: { body: TaskResponse }) => {
          expect(res.body.assigneeId).toBe(ownerId);
        });
    });

    it('should unassign a task', () => {
      return request(app.getHttpServer())
        .patch(`/tasks/${taskId}/assign`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ assigneeId: null })
        .expect(200)
        .expect((res: { body: TaskResponse }) => {
          expect(res.body.assigneeId).toBeNull();
        });
    });
  });

  describe('/tasks/:id (DELETE)', () => {
    let taskToDelete: string;

    beforeAll(async () => {
      const res = await request(app.getHttpServer())
        .post('/tasks')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Task to Delete',
          projectId: projectId,
        });
      const resBody = res.body as TaskResponse;
      taskToDelete = resBody.id;
    });

    it('should return 403 for non-member', () => {
      return request(app.getHttpServer())
        .delete(`/tasks/${taskToDelete}`)
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(403);
    });

    it('should delete a task', () => {
      return request(app.getHttpServer())
        .delete(`/tasks/${taskToDelete}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(204);
    });

    it('should return 404 after deletion', () => {
      return request(app.getHttpServer())
        .get(`/tasks/${taskToDelete}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
    });
  });
});
