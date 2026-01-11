import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import request from 'supertest';
import { App } from 'supertest/types';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from '../src/auth/auth.module';
import { UsersModule } from '../src/users/users.module';
import { ProjectsModule } from '../src/projects/projects.module';
import { User } from '../src/users/user.entity';
import { Task } from '../src/tasks/task.entity';
import { Project } from '../src/projects/project.entity';
import { ProjectMember } from '../src/projects/project-member.entity';
import { Activity } from '../src/activities/activity.entity';
import { ProjectRole } from '../src/common/enums';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';

interface AuthResponse {
  accessToken: string;
  user: { id: string };
}

interface ProjectResponse {
  id: string;
  name: string;
  description?: string;
  key: string;
  color?: string;
  ownerId: string;
  owner?: { password?: string };
  members?: Array<{
    role: string;
    user?: { password?: string };
    userId?: string;
  }>;
}

interface MemberResponse {
  userId: string;
  role: string;
  user?: { password?: string };
}

interface ErrorResponse {
  message: string;
}

describe('ProjectsController (e2e)', () => {
  let app: INestApplication<App>;
  let ownerToken: string;
  let memberToken: string;
  let nonMemberToken: string;
  let ownerId: string;
  let memberId: string;
  let nonMemberId: string;
  let projectId: string;

  const ownerUser = {
    email: 'owner@example.com',
    password: 'password123',
    name: 'Project Owner',
  };

  const memberUser = {
    email: 'member@example.com',
    password: 'password123',
    name: 'Project Member',
  };

  const nonMemberUser = {
    email: 'nonmember@example.com',
    password: 'password123',
    name: 'Non Member',
  };

  const testProject = {
    name: 'Test Project',
    description: 'A test project',
    key: 'TEST',
    color: '#FF5733',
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
    nonMemberId = nonMemberBody.user.id;
  }, 30000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('/projects (POST)', () => {
    it('should create a new project', () => {
      return request(app.getHttpServer())
        .post('/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send(testProject)
        .expect(201)
        .expect((res: { body: ProjectResponse }) => {
          expect(res.body.id).toBeDefined();
          expect(res.body.name).toBe(testProject.name);
          expect(res.body.description).toBe(testProject.description);
          expect(res.body.key).toBe(testProject.key);
          expect(res.body.color).toBe(testProject.color);
          expect(res.body.ownerId).toBe(ownerId);
          expect(res.body.owner).toBeDefined();
          expect(res.body.owner?.password).toBeUndefined();
          expect(res.body.members).toBeDefined();
          expect(res.body.members?.length).toBe(1);
          expect(res.body.members?.[0].role).toBe(ProjectRole.ADMIN);
          projectId = res.body.id;
        });
    });

    it('should return 409 if project key already exists', () => {
      return request(app.getHttpServer())
        .post('/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send(testProject)
        .expect(409)
        .expect((res: { body: ErrorResponse }) => {
          expect(res.body.message).toContain('already exists');
        });
    });

    it('should return 400 if name is missing', () => {
      return request(app.getHttpServer())
        .post('/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ key: 'NEW' })
        .expect(400);
    });

    it('should return 400 if key is missing', () => {
      return request(app.getHttpServer())
        .post('/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'New Project' })
        .expect(400);
    });

    it('should return 400 if key format is invalid', () => {
      return request(app.getHttpServer())
        .post('/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'New Project', key: 'invalid-key' })
        .expect(400);
    });

    it('should return 401 without token', () => {
      return request(app.getHttpServer())
        .post('/projects')
        .send(testProject)
        .expect(401);
    });
  });

  describe('/projects (GET)', () => {
    it('should return all projects for user', () => {
      return request(app.getHttpServer())
        .get('/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ProjectResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          expect(res.body.length).toBeGreaterThanOrEqual(1);
          expect(res.body[0].owner?.password).toBeUndefined();
        });
    });

    it('should return empty array for user with no projects', () => {
      return request(app.getHttpServer())
        .get('/projects')
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(200)
        .expect((res: { body: ProjectResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          expect(res.body.length).toBe(0);
        });
    });

    it('should return 401 without token', () => {
      return request(app.getHttpServer()).get('/projects').expect(401);
    });
  });

  describe('/projects/:id (GET)', () => {
    it('should return project by ID for owner', () => {
      return request(app.getHttpServer())
        .get(`/projects/${projectId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ProjectResponse }) => {
          expect(res.body.id).toBe(projectId);
          expect(res.body.name).toBe(testProject.name);
          expect(res.body.owner?.password).toBeUndefined();
          expect(res.body.members).toBeDefined();
        });
    });

    it('should return 403 for non-member', () => {
      return request(app.getHttpServer())
        .get(`/projects/${projectId}`)
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(403);
    });

    it('should return 404 for non-existent project', () => {
      return request(app.getHttpServer())
        .get('/projects/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
    });

    it('should return 400 for invalid UUID', () => {
      return request(app.getHttpServer())
        .get('/projects/invalid-id')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400);
    });
  });

  describe('/projects/:id (PATCH)', () => {
    it('should update project as owner', () => {
      return request(app.getHttpServer())
        .patch(`/projects/${projectId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Updated Project Name',
          description: 'Updated description',
        })
        .expect(200)
        .expect((res: { body: ProjectResponse }) => {
          expect(res.body.name).toBe('Updated Project Name');
          expect(res.body.description).toBe('Updated description');
        });
    });

    it('should return 403 for non-member', () => {
      return request(app.getHttpServer())
        .patch(`/projects/${projectId}`)
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .send({ name: 'Hacked Name' })
        .expect(403);
    });

    it('should return 404 for non-existent project', () => {
      return request(app.getHttpServer())
        .patch('/projects/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'New Name' })
        .expect(404);
    });
  });

  describe('/projects/:id/members (GET)', () => {
    it('should return project members', () => {
      return request(app.getHttpServer())
        .get(`/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: MemberResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          expect(res.body.length).toBeGreaterThanOrEqual(1);
          expect(res.body[0].user?.password).toBeUndefined();
        });
    });

    it('should return 403 for non-member', () => {
      return request(app.getHttpServer())
        .get(`/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(403);
    });
  });

  describe('/projects/:id/members (POST)', () => {
    it('should add a member to the project', () => {
      return request(app.getHttpServer())
        .post(`/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: memberId, role: ProjectRole.MEMBER })
        .expect(201)
        .expect((res: { body: MemberResponse }) => {
          expect(res.body.userId).toBe(memberId);
          expect(res.body.role).toBe(ProjectRole.MEMBER);
          expect(res.body.user?.password).toBeUndefined();
        });
    });

    it('should return 409 if user is already a member', () => {
      return request(app.getHttpServer())
        .post(`/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: memberId })
        .expect(409);
    });

    it('should return 404 if user to add does not exist', () => {
      return request(app.getHttpServer())
        .post(`/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: '00000000-0000-0000-0000-000000000000' })
        .expect(404);
    });

    it('should return 403 for non-admin member', () => {
      return request(app.getHttpServer())
        .post(`/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ userId: nonMemberId })
        .expect(403);
    });

    it('should return 400 if userId is invalid', () => {
      return request(app.getHttpServer())
        .post(`/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: 'invalid-uuid' })
        .expect(400);
    });
  });

  describe('/projects/:id/members/:memberId (PATCH)', () => {
    it('should update member role', () => {
      return request(app.getHttpServer())
        .patch(`/projects/${projectId}/members/${memberId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ role: ProjectRole.ADMIN })
        .expect(200)
        .expect((res: { body: MemberResponse }) => {
          expect(res.body.role).toBe(ProjectRole.ADMIN);
        });
    });

    it('should return 400 when trying to change owner role', () => {
      return request(app.getHttpServer())
        .patch(`/projects/${projectId}/members/${ownerId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ role: ProjectRole.MEMBER })
        .expect(400);
    });

    it('should return 404 for non-existent member', () => {
      return request(app.getHttpServer())
        .patch(`/projects/${projectId}/members/${nonMemberId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ role: ProjectRole.ADMIN })
        .expect(404);
    });

    it('should return 400 for invalid role', () => {
      return request(app.getHttpServer())
        .patch(`/projects/${projectId}/members/${memberId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ role: 'INVALID_ROLE' })
        .expect(400);
    });
  });

  describe('/projects/:id (GET) - member access', () => {
    it('should allow member to view project', () => {
      return request(app.getHttpServer())
        .get(`/projects/${projectId}`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(200)
        .expect((res: { body: ProjectResponse }) => {
          expect(res.body.id).toBe(projectId);
        });
    });

    it('should include project in member list', () => {
      return request(app.getHttpServer())
        .get('/projects')
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(200)
        .expect((res: { body: ProjectResponse[] }) => {
          expect(res.body.length).toBeGreaterThanOrEqual(1);
          const found = res.body.some(
            (p: ProjectResponse) => p.id === projectId,
          );
          expect(found).toBe(true);
        });
    });
  });

  describe('/projects/:id/leave (POST)', () => {
    it('should return 400 when owner tries to leave', () => {
      return request(app.getHttpServer())
        .post(`/projects/${projectId}/leave`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400)
        .expect((res: { body: ErrorResponse }) => {
          expect(res.body.message).toContain('owner');
        });
    });

    it('should allow member to leave project', () => {
      return request(app.getHttpServer())
        .post(`/projects/${projectId}/leave`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(204);
    });

    it('should return 404 after leaving project', () => {
      return request(app.getHttpServer())
        .post(`/projects/${projectId}/leave`)
        .set('Authorization', `Bearer ${memberToken}`)
        .expect(404);
    });
  });

  describe('/projects/:id/members/:memberId (DELETE)', () => {
    let tempMemberId: string;

    beforeAll(async () => {
      // Re-add member for this test
      await request(app.getHttpServer())
        .post(`/projects/${projectId}/members`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ userId: memberId });
      tempMemberId = memberId;
    });

    it('should return 400 when trying to remove owner', () => {
      return request(app.getHttpServer())
        .delete(`/projects/${projectId}/members/${ownerId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(400)
        .expect((res: { body: ErrorResponse }) => {
          expect(res.body.message).toContain('owner');
        });
    });

    it('should remove member from project', () => {
      return request(app.getHttpServer())
        .delete(`/projects/${projectId}/members/${tempMemberId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(204);
    });

    it('should return 404 after member is removed', () => {
      return request(app.getHttpServer())
        .delete(`/projects/${projectId}/members/${tempMemberId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
    });
  });

  describe('/projects/:id (DELETE)', () => {
    let projectToDelete: string;

    beforeAll(async () => {
      // Create a project to delete
      const res = await request(app.getHttpServer())
        .post('/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Delete Me', key: 'DEL' });
      const resBody = res.body as ProjectResponse;
      projectToDelete = resBody.id;
    });

    it('should return 403 when non-owner tries to delete', () => {
      return request(app.getHttpServer())
        .delete(`/projects/${projectToDelete}`)
        .set('Authorization', `Bearer ${nonMemberToken}`)
        .expect(403);
    });

    it('should delete project as owner', () => {
      return request(app.getHttpServer())
        .delete(`/projects/${projectToDelete}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(204);
    });

    it('should return 404 after project is deleted', () => {
      return request(app.getHttpServer())
        .get(`/projects/${projectToDelete}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(404);
    });
  });

  describe('Archive functionality', () => {
    let archivedProjectId: string;

    beforeAll(async () => {
      // Create and archive a project
      const res = await request(app.getHttpServer())
        .post('/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Archived Project', key: 'ARCH' });
      const resBody = res.body as ProjectResponse;
      archivedProjectId = resBody.id;

      await request(app.getHttpServer())
        .patch(`/projects/${archivedProjectId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ isArchived: true });
    });

    it('should not include archived projects by default', () => {
      return request(app.getHttpServer())
        .get('/projects')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ProjectResponse[] }) => {
          const found = res.body.some(
            (p: ProjectResponse) => p.id === archivedProjectId,
          );
          expect(found).toBe(false);
        });
    });

    it('should include archived projects when requested', () => {
      return request(app.getHttpServer())
        .get('/projects?includeArchived=true')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200)
        .expect((res: { body: ProjectResponse[] }) => {
          const found = res.body.some(
            (p: ProjectResponse) => p.id === archivedProjectId,
          );
          expect(found).toBe(true);
        });
    });
  });
});
