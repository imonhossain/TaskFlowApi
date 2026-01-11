# TaskFlow Database Design

## Entity Relationship Diagram

```
┌─────────────────┐       ┌─────────────────┐       ┌─────────────────┐
│      User       │       │     Project     │       │      Task       │
├─────────────────┤       ├─────────────────┤       ├─────────────────┤
│ id (PK)         │──┐    │ id (PK)         │──┐    │ id (PK)         │
│ email           │  │    │ name            │  │    │ title           │
│ password        │  │    │ description     │  │    │ description     │
│ name            │  │    │ key             │  │    │ status          │
│ designation     │  │    │ color           │  │    │ priority        │
│ avatar          │  │    │ ownerId (FK)────┼──┘    │ projectId (FK)──┼───┐
│ role            │  │    │ isArchived      │       │ assigneeId (FK)─┼─┐ │
│ isActive        │  │    │ createdAt       │       │ creatorId (FK)──┼─┤ │
│ createdAt       │  │    │ updatedAt       │       │ dueDate         │ │ │
│ updatedAt       │  │    └─────────────────┘       │ position        │ │ │
└─────────────────┘  │             │                │ createdAt       │ │ │
        │            │             │                │ updatedAt       │ │ │
        │            │      ┌──────┴──────┐         └─────────────────┘ │ │
        │            │      │             │                │            │ │
        │            │      ▼             ▼                │            │ │
        │            │  ┌─────────────────┐                │            │ │
        │            │  │  ProjectMember  │                │            │ │
        │            │  ├─────────────────┤                │            │ │
        │            └──│ userId (FK)     │                │            │ │
        │               │ projectId (FK)  │────────────────┼────────────┼─┘
        │               │ role            │                │            │
        │               │ joinedAt        │                │            │
        │               └─────────────────┘                │            │
        │                                                  │            │
        └──────────────────────────────────────────────────┴────────────┘
                            (assignee/creator)

┌─────────────────┐
│    Activity     │
├─────────────────┤
│ id (PK)         │
│ action          │
│ entityType      │
│ entityId        │
│ userId (FK)     │
│ metadata        │
│ createdAt       │
└─────────────────┘
```

---

## Entities

### 1. User

Represents authenticated users and team members.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, Auto-generated | Unique identifier |
| email | VARCHAR(255) | UNIQUE, NOT NULL | User email address |
| password | VARCHAR(255) | NOT NULL | Hashed password |
| name | VARCHAR(100) | NOT NULL | Full name |
| designation | VARCHAR(100) | NULLABLE | Job title |
| avatar | VARCHAR(500) | NULLABLE | Avatar image URL |
| role | ENUM | NOT NULL, DEFAULT 'member' | User role (admin, member) |
| isActive | BOOLEAN | NOT NULL, DEFAULT true | Account status |
| createdAt | TIMESTAMP | NOT NULL, Auto | Creation timestamp |
| updatedAt | TIMESTAMP | NOT NULL, Auto | Last update timestamp |

**Enums:**
```typescript
enum UserRole {
  ADMIN = 'admin',
  MEMBER = 'member'
}
```

**Relations:**
- One-to-Many → Task (as assignee)
- One-to-Many → Task (as creator)
- One-to-Many → Project (as owner)
- Many-to-Many → Project (through ProjectMember)
- One-to-Many → Activity

**Indexes:**
- `idx_user_email` on `email`

---

### 2. Project

Represents a project that contains tasks.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, Auto-generated | Unique identifier |
| name | VARCHAR(100) | NOT NULL | Project name |
| description | TEXT | NULLABLE | Project description |
| key | VARCHAR(10) | UNIQUE, NOT NULL | Short key (e.g., "TF") |
| color | VARCHAR(7) | DEFAULT '#3B82F6' | Project color (hex) |
| ownerId | UUID | FK → User.id, NOT NULL | Project owner |
| isArchived | BOOLEAN | NOT NULL, DEFAULT false | Archive status |
| createdAt | TIMESTAMP | NOT NULL, Auto | Creation timestamp |
| updatedAt | TIMESTAMP | NOT NULL, Auto | Last update timestamp |

**Relations:**
- Many-to-One → User (owner)
- One-to-Many → Task
- Many-to-Many → User (through ProjectMember)

**Indexes:**
- `idx_project_key` on `key`
- `idx_project_owner` on `ownerId`

---

### 3. ProjectMember

Junction table for Project-User many-to-many relationship.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, Auto-generated | Unique identifier |
| projectId | UUID | FK → Project.id, NOT NULL | Project reference |
| userId | UUID | FK → User.id, NOT NULL | User reference |
| role | ENUM | NOT NULL, DEFAULT 'member' | Role in project |
| joinedAt | TIMESTAMP | NOT NULL, Auto | When user joined |

**Enums:**
```typescript
enum ProjectRole {
  ADMIN = 'admin',
  MEMBER = 'member',
  VIEWER = 'viewer'
}
```

**Constraints:**
- UNIQUE(projectId, userId)

**Indexes:**
- `idx_pm_project` on `projectId`
- `idx_pm_user` on `userId`

---

### 4. Task

Core entity representing a task/issue.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, Auto-generated | Unique identifier |
| title | VARCHAR(255) | NOT NULL | Task title |
| description | TEXT | NULLABLE | Task description |
| status | ENUM | NOT NULL, DEFAULT 'todo' | Task status |
| priority | ENUM | NOT NULL, DEFAULT 'medium' | Task priority |
| projectId | UUID | FK → Project.id, NULLABLE | Parent project |
| assigneeId | UUID | FK → User.id, NULLABLE | Assigned user |
| creatorId | UUID | FK → User.id, NOT NULL | Task creator |
| dueDate | TIMESTAMP | NULLABLE | Due date |
| position | INTEGER | NOT NULL, DEFAULT 0 | Order within column |
| createdAt | TIMESTAMP | NOT NULL, Auto | Creation timestamp |
| updatedAt | TIMESTAMP | NOT NULL, Auto | Last update timestamp |

**Enums:**
```typescript
enum TaskStatus {
  TODO = 'todo',
  IN_PROGRESS = 'in_progress',
  DONE = 'done'
}

enum TaskPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high'
}
```

**Relations:**
- Many-to-One → User (assignee)
- Many-to-One → User (creator)
- Many-to-One → Project

**Indexes:**
- `idx_task_project` on `projectId`
- `idx_task_assignee` on `assigneeId`
- `idx_task_status` on `status`
- `idx_task_position` on `projectId, status, position`

---

### 5. Activity

Audit log for tracking changes.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, Auto-generated | Unique identifier |
| action | ENUM | NOT NULL | Action type |
| entityType | VARCHAR(50) | NOT NULL | Entity type (task, project, user) |
| entityId | UUID | NOT NULL | Entity ID |
| userId | UUID | FK → User.id, NOT NULL | User who performed action |
| metadata | JSONB | NULLABLE | Additional data (old/new values) |
| createdAt | TIMESTAMP | NOT NULL, Auto | When action occurred |

**Enums:**
```typescript
enum ActivityAction {
  CREATED = 'created',
  UPDATED = 'updated',
  DELETED = 'deleted',
  ASSIGNED = 'assigned',
  UNASSIGNED = 'unassigned',
  STATUS_CHANGED = 'status_changed'
}
```

**Indexes:**
- `idx_activity_entity` on `entityType, entityId`
- `idx_activity_user` on `userId`
- `idx_activity_created` on `createdAt`

---

## Relationships Summary

| Relationship | Type | Description |
|--------------|------|-------------|
| User → Task (assignee) | One-to-Many | User can be assigned many tasks |
| User → Task (creator) | One-to-Many | User can create many tasks |
| User → Project (owner) | One-to-Many | User can own many projects |
| User ↔ Project | Many-to-Many | Through ProjectMember |
| User → Activity | One-to-Many | User can have many activities |
| Project → Task | One-to-Many | Project contains many tasks |

---

## API Endpoints

### Auth

#### POST /auth/register
Register a new user.

**Payload:**
```json
{
  "email": "john@example.com",
  "password": "securePassword123",
  "name": "John Doe",
  "designation": "Software Engineer"
}
```

**Response:** `User` (without password)

---

#### POST /auth/login
Login user and get tokens.

**Payload:**
```json
{
  "email": "john@example.com",
  "password": "securePassword123"
}
```

**Response:**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIs...",
  "user": "User"
}
```

---

#### POST /auth/logout
Logout user and invalidate tokens.

**Payload:** None (uses Authorization header)

**Response:**
```json
{
  "message": "Logged out successfully"
}
```

---

#### GET /auth/me
Get current authenticated user.

**Payload:** None

**Response:** `User`

---

#### POST /auth/refresh
Refresh access token.

**Payload:**
```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
}
```

**Response:**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
}
```

---

### Users

#### GET /users
Get all users.

**Query Params:**
| Param | Type | Description |
|-------|------|-------------|
| search | string | Search by name/email |
| page | number | Page number (default: 1) |
| limit | number | Items per page (default: 10) |

**Response:**
```json
{
  "data": "User[]",
  "meta": {
    "total": 50,
    "page": 1,
    "limit": 10,
    "totalPages": 5
  }
}
```

---

#### GET /users/:id
Get user by ID.

**Payload:** None

**Response:** `User`

---

#### PATCH /users/:id
Update user.

**Payload:**
```json
{
  "name": "John Updated",
  "designation": "Senior Engineer",
  "avatar": "https://example.com/avatar.jpg"
}
```

**Response:** `User`

---

#### DELETE /users/:id
Delete user.

**Payload:** None

**Response:**
```json
{
  "message": "User deleted successfully"
}
```

---

### Projects

#### GET /projects
Get all projects for current user.

**Query Params:**
| Param | Type | Description |
|-------|------|-------------|
| search | string | Search by name |
| isArchived | boolean | Filter archived projects |
| page | number | Page number |
| limit | number | Items per page |

**Response:**
```json
{
  "data": "Project[]",
  "meta": { "total": 10, "page": 1, "limit": 10, "totalPages": 1 }
}
```

---

#### POST /projects
Create a new project.

**Payload:**
```json
{
  "name": "TaskFlow",
  "description": "A task management application",
  "key": "TF",
  "color": "#3B82F6"
}
```

**Response:** `Project`

---

#### GET /projects/:id
Get project by ID.

**Payload:** None

**Response:** `Project` (with members count)

---

#### PATCH /projects/:id
Update project.

**Payload:**
```json
{
  "name": "TaskFlow Updated",
  "description": "Updated description",
  "isArchived": false
}
```

**Response:** `Project`

---

#### DELETE /projects/:id
Delete project and all its tasks.

**Payload:** None

**Response:**
```json
{
  "message": "Project deleted successfully"
}
```

---

#### GET /projects/:id/members
Get all members of a project.

**Payload:** None

**Response:** `ProjectMember[]` (with User details)

---

#### POST /projects/:id/members
Add member to project.

**Payload:**
```json
{
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "role": "member"
}
```

**Response:** `ProjectMember`

---

#### PATCH /projects/:id/members/:userId
Update member role.

**Payload:**
```json
{
  "role": "admin"
}
```

**Response:** `ProjectMember`

---

#### DELETE /projects/:id/members/:userId
Remove member from project.

**Payload:** None

**Response:**
```json
{
  "message": "Member removed successfully"
}
```

---

### Tasks

#### GET /tasks
Get all tasks with filters.

**Query Params:**
| Param | Type | Description |
|-------|------|-------------|
| projectId | UUID | Filter by project |
| status | enum | Filter by status (todo, in_progress, done) |
| priority | enum | Filter by priority (low, medium, high) |
| assigneeId | UUID | Filter by assignee |
| search | string | Search in title/description |
| page | number | Page number |
| limit | number | Items per page |

**Response:**
```json
{
  "data": "Task[]",
  "meta": { "total": 25, "page": 1, "limit": 10, "totalPages": 3 }
}
```

---

#### POST /tasks
Create a new task.

**Payload:**
```json
{
  "title": "Implement login page",
  "description": "Create login page with email and password fields",
  "status": "todo",
  "priority": "high",
  "projectId": "550e8400-e29b-41d4-a716-446655440000",
  "assigneeId": "550e8400-e29b-41d4-a716-446655440001",
  "dueDate": "2024-12-31T23:59:59Z"
}
```

**Response:** `Task`

---

#### GET /tasks/:id
Get task by ID.

**Payload:** None

**Response:** `Task` (with assignee and creator User details)

---

#### PATCH /tasks/:id
Update task.

**Payload:**
```json
{
  "title": "Updated title",
  "description": "Updated description",
  "priority": "medium",
  "dueDate": "2024-12-15T23:59:59Z"
}
```

**Response:** `Task`

---

#### DELETE /tasks/:id
Delete task.

**Payload:** None

**Response:**
```json
{
  "message": "Task deleted successfully"
}
```

---

#### PATCH /tasks/:id/status
Update task status.

**Payload:**
```json
{
  "status": "in_progress"
}
```

**Response:** `Task`

---

#### PATCH /tasks/:id/assign
Assign or unassign task.

**Payload:**
```json
{
  "assigneeId": "550e8400-e29b-41d4-a716-446655440001"
}
```
*Set `assigneeId` to `null` to unassign.*

**Response:** `Task`

---

#### PATCH /tasks/:id/position
Update task position (for drag & drop).

**Payload:**
```json
{
  "status": "in_progress",
  "position": 2
}
```

**Response:** `Task`

---

### Analytics

#### GET /analytics/overview
Get overview statistics.

**Query Params:**
| Param | Type | Description |
|-------|------|-------------|
| projectId | UUID | Filter by project (optional) |

**Response:**
```json
{
  "totalTasks": 50,
  "completedTasks": 20,
  "inProgressTasks": 15,
  "todoTasks": 15,
  "totalProjects": 5,
  "totalMembers": 10
}
```

---

#### GET /analytics/tasks
Get task statistics.

**Query Params:**
| Param | Type | Description |
|-------|------|-------------|
| projectId | UUID | Filter by project (optional) |
| period | string | Period: week, month, year (default: week) |

**Response:**
```json
{
  "byStatus": {
    "todo": 15,
    "in_progress": 15,
    "done": 20
  },
  "byPriority": {
    "low": 10,
    "medium": 25,
    "high": 15
  },
  "timeline": [
    { "date": "2024-01-15", "created": 5, "completed": 3 },
    { "date": "2024-01-16", "created": 3, "completed": 4 }
  ]
}
```

---

#### GET /analytics/activity
Get recent activity log.

**Query Params:**
| Param | Type | Description |
|-------|------|-------------|
| projectId | UUID | Filter by project (optional) |
| limit | number | Number of activities (default: 20) |

**Response:** `Activity[]` (with User details)

---

## Notes

1. **UUIDs**: All primary keys use UUID for better security and distributed systems compatibility.

2. **Soft Delete**: Consider adding `deletedAt` column for soft deletes on User, Project, and Task entities.

3. **Timestamps**: All entities include `createdAt` and `updatedAt` for auditing.

4. **Password Hashing**: User passwords must be hashed using bcrypt before storing.

5. **Position Field**: The `position` field in Task enables drag-and-drop reordering within Kanban columns.

6. **JSONB for Metadata**: Activity metadata uses JSONB for flexible storage of change details.

7. **Cascade Deletes**:
   - Deleting a Project → Deletes all related Tasks and ProjectMembers
   - Deleting a User → Set assigneeId to NULL on Tasks, cascade delete ProjectMembers
