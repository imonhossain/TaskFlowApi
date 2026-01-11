import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { UsersModule } from '../src/users/users.module';
import { User } from '../src/users/user.entity';
import { Task } from '../src/tasks/task.entity';
import { Project } from '../src/projects/project.entity';
import { ProjectMember } from '../src/projects/project-member.entity';
import { Activity } from '../src/activities/activity.entity';
import { UserRole } from '../src/common/enums';

interface UserResponse {
  id: string;
  email: string;
  name: string;
  designation?: string;
  role: string;
  isActive: boolean;
  password?: string;
}

interface ErrorResponse {
  message: string;
}

describe('UsersController (e2e)', () => {
  let app: INestApplication<App>;
  let createdUserId: string;

  const testUser = {
    email: 'test@example.com',
    password: 'password123',
    name: 'Test User',
    designation: 'Software Engineer',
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
        UsersModule,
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
  }, 30000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('/users (POST)', () => {
    it('should create a new user', () => {
      return request(app.getHttpServer())
        .post('/users')
        .send(testUser)
        .expect(201)
        .expect((res: { body: UserResponse }) => {
          expect(res.body.id).toBeDefined();
          expect(res.body.email).toBe(testUser.email);
          expect(res.body.name).toBe(testUser.name);
          expect(res.body.designation).toBe(testUser.designation);
          expect(res.body.role).toBe(UserRole.MEMBER);
          expect(res.body.isActive).toBe(true);
          expect(res.body.password).toBeUndefined();
          createdUserId = res.body.id;
        });
    });

    it('should return 409 if email already exists', () => {
      return request(app.getHttpServer())
        .post('/users')
        .send(testUser)
        .expect(409)
        .expect((res: { body: ErrorResponse }) => {
          expect(res.body.message).toBe('User with this email already exists');
        });
    });

    it('should return 400 if email is invalid', () => {
      return request(app.getHttpServer())
        .post('/users')
        .send({ ...testUser, email: 'invalid-email' })
        .expect(400);
    });

    it('should return 400 if password is too short', () => {
      return request(app.getHttpServer())
        .post('/users')
        .send({ ...testUser, email: 'new@example.com', password: '123' })
        .expect(400);
    });

    it('should return 400 if name is missing', () => {
      return request(app.getHttpServer())
        .post('/users')
        .send({ email: 'another@example.com', password: 'password123' })
        .expect(400);
    });

    it('should create user with admin role', () => {
      return request(app.getHttpServer())
        .post('/users')
        .send({
          email: 'admin@example.com',
          password: 'password123',
          name: 'Admin User',
          role: UserRole.ADMIN,
        })
        .expect(201)
        .expect((res: { body: UserResponse }) => {
          expect(res.body.role).toBe(UserRole.ADMIN);
        });
    });
  });

  describe('/users (GET)', () => {
    it('should return all users', () => {
      return request(app.getHttpServer())
        .get('/users')
        .expect(200)
        .expect((res: { body: UserResponse[] }) => {
          expect(Array.isArray(res.body)).toBe(true);
          expect(res.body.length).toBeGreaterThanOrEqual(2);
          res.body.forEach((user: UserResponse) => {
            expect(user.password).toBeUndefined();
          });
        });
    });
  });

  describe('/users/:id (GET)', () => {
    it('should return a user by id', () => {
      return request(app.getHttpServer())
        .get(`/users/${createdUserId}`)
        .expect(200)
        .expect((res: { body: UserResponse }) => {
          expect(res.body.id).toBe(createdUserId);
          expect(res.body.email).toBe(testUser.email);
          expect(res.body.name).toBe(testUser.name);
          expect(res.body.password).toBeUndefined();
        });
    });

    it('should return 404 for non-existent user', () => {
      return request(app.getHttpServer())
        .get('/users/00000000-0000-0000-0000-000000000000')
        .expect(404)
        .expect((res: { body: ErrorResponse }) => {
          expect(res.body.message).toContain('not found');
        });
    });

    it('should return 400 for invalid UUID', () => {
      return request(app.getHttpServer())
        .get('/users/invalid-uuid')
        .expect(400);
    });
  });

  describe('/users/:id (PATCH)', () => {
    it('should update a user', () => {
      return request(app.getHttpServer())
        .patch(`/users/${createdUserId}`)
        .send({
          name: 'Updated Name',
          designation: 'Senior Engineer',
        })
        .expect(200)
        .expect((res: { body: UserResponse }) => {
          expect(res.body.name).toBe('Updated Name');
          expect(res.body.designation).toBe('Senior Engineer');
          expect(res.body.email).toBe(testUser.email);
          expect(res.body.password).toBeUndefined();
        });
    });

    it('should update user isActive status', () => {
      return request(app.getHttpServer())
        .patch(`/users/${createdUserId}`)
        .send({ isActive: false })
        .expect(200)
        .expect((res: { body: UserResponse }) => {
          expect(res.body.isActive).toBe(false);
        });
    });

    it('should update user password', () => {
      return request(app.getHttpServer())
        .patch(`/users/${createdUserId}`)
        .send({ password: 'newpassword123' })
        .expect(200)
        .expect((res: { body: UserResponse }) => {
          expect(res.body.password).toBeUndefined();
        });
    });

    it('should return 404 for non-existent user', () => {
      return request(app.getHttpServer())
        .patch('/users/00000000-0000-0000-0000-000000000000')
        .send({ name: 'Updated' })
        .expect(404);
    });

    it('should return 400 for invalid UUID', () => {
      return request(app.getHttpServer())
        .patch('/users/invalid-uuid')
        .send({ name: 'Updated' })
        .expect(400);
    });
  });

  describe('/users/:id (DELETE)', () => {
    it('should delete a user', () => {
      return request(app.getHttpServer())
        .delete(`/users/${createdUserId}`)
        .expect(204);
    });

    it('should return 404 after deletion', () => {
      return request(app.getHttpServer())
        .get(`/users/${createdUserId}`)
        .expect(404);
    });

    it('should return 404 for non-existent user', () => {
      return request(app.getHttpServer())
        .delete('/users/00000000-0000-0000-0000-000000000000')
        .expect(404);
    });

    it('should return 400 for invalid UUID', () => {
      return request(app.getHttpServer())
        .delete('/users/invalid-uuid')
        .expect(400);
    });
  });
});
