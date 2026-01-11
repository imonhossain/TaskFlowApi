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
import { TaskStatus, ProjectRole, ActivityAction } from '../src/common/enums';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';

interface AuthResponse {
  accessToken: string;
  user: { id: string };
}

interface ActivityResponse {
  id: string;
  action: ActivityAction;
  entityType: string;
  entityId: string;
  userId: string;
  createdAt: string;
  user?: { password?: string };
  metadata?: Record<string, unknown>;
}

interface ProjectResponse {
  id: string;
}

interface TaskResponse {
  id: string;
}

describe('ActivitiesController (e2e)', () => {
  let app: INestApplication<App>;
  let ownerToken: string;
  let memberToken: string;
  let nonMemberToken: string;
  let ownerId: string;
  let memberId: string;
  let projectId: string;
  let taskId: string;

  const ownerUser = {
    email: 'activityowner@example.com',
    password: 'password123',
    name: 'Activity Owner',
  };

  const memberUser = {
    email: 'activitymember@example.com',
    password: 'password123',
    name: 'Activity Member',
  };

  const nonMemberUser = {
    email: 'activitynonmember@example.com',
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

    // Register users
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

    // Create project
    const projectRes = await request(app.getHttpServer())
      .post('/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Activity Test Project', key: 'ACT' });
    const projectBody = projectRes.body as ProjectResponse;
    projectId = projectBody.id;

    // Add member
    await request(app.getHttpServer())
      .post(`/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ userId: memberId, role: ProjectRole.MEMBER });

    // Create task (this generates CREATED activity)
    const taskRes = await request(app.getHttpServer())
      .post('/tasks')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Activity Test Task',
        projectId: projectId,
      });
    const taskBody = taskRes.body as TaskResponse;
    taskId = taskBody.id;

    // Update task status (generates UPDATED activity)
    await request(app.getHttpServer())
      .patch(`/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: TaskStatus.IN_PROGRESS });

    // Assign task (generates ASSIGNED activity)
    await request(app.getHttpServer())
      .patch(`/tasks/${taskId}/assign`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ assigneeId: memberId });

    // Move task to done (generates STATUS_CHANGED activity)
    await request(app.getHttpServer())
      .patch(`/tasks/${taskId}/position`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: TaskStatus.DONE, position: 0 });
  }, 30000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('/activities (GET)', () => {
    it('should return activities for user projects', () => {
      return request(app.getHttpServer())
        .get('/activities')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          expect(res.body.length).toBeGreaterThan(0);
          // Check activity structure
          const activity = res.body[0];
          expect(activity.id).toBeDefined();
          expect(activity.action).toBeDefined();
          expect(activity.entityType).toBeDefined();
          expect(activity.entityId).toBeDefined();
          expect(activity.userId).toBeDefined();
          expect(activity.createdAt).toBeDefined();
          // User password should be removed
          if (activity.user) {
            expect(activity.user.password).toBeUndefined();
          }
        });
    });

    it('should filter by projectId', () => {
      return request(app.getHttpServer())
        .get(`/activities?projectId=${projectId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          expect(res.body.length).toBeGreaterThan(0);
        });
    });

    it('should filter by action', () => {
      return request(app.getHttpServer())
        .get(`/activities?action=${ActivityAction.CREATED}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          res.body.forEach((activity: ActivityResponse) => {
            expect(activity.action).toBe(ActivityAction.CREATED);
          });
        });
    });

    it('should filter by entityType', () => {
      return request(app.getHttpServer())
        .get('/activities?entityType=task')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          res.body.forEach((activity: ActivityResponse) => {
            expect(activity.entityType).toBe('task');
          });
        });
    });

    it('should return empty array for user with no project access', () => {
      return request(app.getHttpServer())
        .get('/activities')
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          expect(res.body.length).toBe(0);
        });
    });

    it('should return 403 when filtering by inaccessible project', () => {
      return request(app.getHttpServer())
        .get(`/activities?projectId=${projectId}`)
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(403);
    });

    it('should return 401 without token', () => {
      return request(app.getHttpServer()).get('/activities').expect(401);
    });
  });

  describe('/activities/me (GET)', () => {
    it('should return current user activities', () => {
      return request(app.getHttpServer())
        .get('/activities/me')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          expect(res.body.length).toBeGreaterThan(0);
          res.body.forEach((activity: ActivityResponse) => {
            expect(activity.userId).toBe(ownerId);
          });
        });
    });

    it('should return empty for user with no activities', () => {
      return request(app.getHttpServer())
        .get('/activities/me')
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          expect(res.body.length).toBe(0);
        });
    });
  });

  describe('/activities/task/:taskId (GET)', () => {
    it('should return activities for a specific task', () => {
      return request(app.getHttpServer())
        .get(`/activities/task/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          expect(res.body.length).toBeGreaterThan(0);
          res.body.forEach((activity: ActivityResponse) => {
            expect(activity.entityId).toBe(taskId);
            expect(activity.entityType).toBe('task');
          });
        });
    });

    it('should include multiple activity types', () => {
      return request(app.getHttpServer())
        .get(`/activities/task/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          const actions = res.body.map((a: ActivityResponse) => a.action);
          expect(actions).toContain(ActivityAction.CREATED);
          expect(actions).toContain(ActivityAction.UPDATED);
          expect(actions).toContain(ActivityAction.ASSIGNED);
        });
    });

    it('should allow project member to view task activities', () => {
      return request(app.getHttpServer())
        .get(`/activities/task/${taskId}`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(200);
    });

    it('should return 403 for non-member', () => {
      return request(app.getHttpServer())
        .get(`/activities/task/${taskId}`)
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(403);
    });

    it('should return empty array for non-existent task', () => {
      return request(app.getHttpServer())
        .get('/activities/task/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          expect(res.body.length).toBe(0);
        });
    });
  });

  describe('/activities/project/:projectId (GET)', () => {
    it('should return activities for a specific project', () => {
      return request(app.getHttpServer())
        .get(`/activities/project/${projectId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          expect(res.body.length).toBeGreaterThan(0);
        });
    });

    it('should allow project member to view project activities', () => {
      return request(app.getHttpServer())
        .get(`/activities/project/${projectId}`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(200);
    });

    it('should return 403 for non-member', () => {
      return request(app.getHttpServer())
        .get(`/activities/project/${projectId}`)
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(403);
    });

    it('should return empty array for project with no tasks', async () => {
      // Create a new project with no tasks
      const newProjectRes = await request(app.getHttpServer())
        .post('/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Empty Project', key: 'EMPTY' });
      const newProjectBody = newProjectRes.body as ProjectResponse;

      return request(app.getHttpServer())
        .get(`/activities/project/${newProjectBody.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          expect(res.body.length).toBe(0);
        });
    });
  });

  describe('Activity metadata', () => {
    it('should include metadata in activities', () => {
      return request(app.getHttpServer())
        .get(`/activities/task/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          const createdActivity = res.body.find(
            (a: ActivityResponse) => a.action === ActivityAction.CREATED,
          );
          expect(createdActivity?.metadata).toBeDefined();
          expect(
            (createdActivity?.metadata as Record<string, unknown>)?.title,
          ).toBe('Activity Test Task');
          expect(
            (createdActivity?.metadata as Record<string, unknown>)?.projectId,
          ).toBe(projectId);
        });
    });

    it('should track changes in update activities', () => {
      return request(app.getHttpServer())
        .get(`/activities/task/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          const updatedActivity = res.body.find(
            (a: ActivityResponse) => a.action === ActivityAction.UPDATED,
          );
          expect(updatedActivity?.metadata).toBeDefined();
          expect(
            (updatedActivity?.metadata as Record<string, unknown>)?.changes,
          ).toBeDefined();
        });
    });

    it('should track assignment in assign activities', () => {
      return request(app.getHttpServer())
        .get(`/activities/task/${taskId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ActivityResponse[] }) => {
          const assignedActivity = res.body.find(
            (a: ActivityResponse) => a.action === ActivityAction.ASSIGNED,
          );
          expect(assignedActivity?.metadata).toBeDefined();
          expect(
            (assignedActivity?.metadata as Record<string, unknown>)?.to,
          ).toBe(memberId);
        });
    });
  });
});
