import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Project } from './project.entity';
import { ProjectMember } from './project-member.entity';
import { User } from '../users/user.entity';
import {
  CreateProjectDto,
  UpdateProjectDto,
  AddMemberDto,
  UpdateMemberRoleDto,
} from './dto';
import { ProjectRole } from '../common/enums';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>,
    @InjectRepository(ProjectMember)
    private readonly projectMemberRepository: Repository<ProjectMember>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(
    createProjectDto: CreateProjectDto,
    userId: string,
  ): Promise<Project> {
    // Check if project key already exists
    const existingProject = await this.projectRepository.findOne({
      where: { key: createProjectDto.key },
    });

    if (existingProject) {
      throw new ConflictException(
        `Project with key "${createProjectDto.key}" already exists`,
      );
    }

    // Create project
    const project = this.projectRepository.create({
      ...createProjectDto,
      ownerId: userId,
    });

    const savedProject = await this.projectRepository.save(project);

    // Add owner as admin member
    const projectMember = this.projectMemberRepository.create({
      projectId: savedProject.id,
      userId: userId,
      role: ProjectRole.ADMIN,
    });

    await this.projectMemberRepository.save(projectMember);

    return this.findOne(savedProject.id, userId);
  }

  async findAll(userId: string, includeArchived = false): Promise<Project[]> {
    const queryBuilder = this.projectRepository
      .createQueryBuilder('project')
      .leftJoinAndSelect('project.owner', 'owner')
      .leftJoin('project.members', 'member')
      .where('(project.ownerId = :userId OR member.userId = :userId)', {
        userId,
      });

    if (!includeArchived) {
      queryBuilder.andWhere('project.isArchived = :isArchived', {
        isArchived: false,
      });
    }

    queryBuilder.orderBy('project.createdAt', 'DESC');

    const projects = await queryBuilder.getMany();

    // Remove sensitive data from owner
    return projects.map((project) => {
      if (project.owner) {
        delete (project.owner as Partial<{ password: string }>).password;
      }
      return project;
    });
  }

  async findOne(id: string, userId: string): Promise<Project> {
    const project = await this.projectRepository.findOne({
      where: { id },
      relations: ['owner', 'members', 'members.user'],
    });

    if (!project) {
      throw new NotFoundException(`Project with ID "${id}" not found`);
    }

    // Check if user has access to this project
    const hasAccess = await this.checkUserAccess(id, userId);
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this project');
    }

    // Remove sensitive data
    if (project.owner) {
      delete (project.owner as Partial<{ password: string }>).password;
    }
    project.members?.forEach((member) => {
      if (member.user) {
        delete (member.user as Partial<{ password: string }>).password;
      }
    });

    return project;
  }

  async update(
    id: string,
    updateProjectDto: UpdateProjectDto,
    userId: string,
  ): Promise<Project> {
    const project = await this.projectRepository.findOne({
      where: { id },
    });

    if (!project) {
      throw new NotFoundException(`Project with ID "${id}" not found`);
    }

    // Check if user is owner or admin
    const canModify = await this.canModifyProject(id, userId);
    if (!canModify) {
      throw new ForbiddenException(
        'Only project owner or admin can modify the project',
      );
    }

    Object.assign(project, updateProjectDto);
    await this.projectRepository.save(project);

    return this.findOne(id, userId);
  }

  async remove(id: string, userId: string): Promise<void> {
    const project = await this.projectRepository.findOne({
      where: { id },
    });

    if (!project) {
      throw new NotFoundException(`Project with ID "${id}" not found`);
    }

    // Only owner can delete project
    if (project.ownerId !== userId) {
      throw new ForbiddenException('Only project owner can delete the project');
    }

    await this.projectRepository.remove(project);
  }

  // Member Management
  async getMembers(
    projectId: string,
    userId: string,
  ): Promise<ProjectMember[]> {
    // Check if user has access
    const hasAccess = await this.checkUserAccess(projectId, userId);
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this project');
    }

    const members = await this.projectMemberRepository.find({
      where: { projectId },
      relations: ['user'],
      order: { joinedAt: 'ASC' },
    });

    // Remove sensitive data
    members.forEach((member) => {
      if (member.user) {
        delete (member.user as Partial<{ password: string }>).password;
      }
    });

    return members;
  }

  async addMember(
    projectId: string,
    addMemberDto: AddMemberDto,
    userId: string,
  ): Promise<ProjectMember | null> {
    // Check if project exists
    const project = await this.projectRepository.findOne({
      where: { id: projectId },
    });

    if (!project) {
      throw new NotFoundException(`Project with ID "${projectId}" not found`);
    }

    // Check if user can manage members (owner or admin)
    const canManage = await this.canModifyProject(projectId, userId);
    if (!canManage) {
      throw new ForbiddenException(
        'Only project owner or admin can add members',
      );
    }

    // Check if user to add exists
    const userToAdd = await this.userRepository.findOne({
      where: { id: addMemberDto.userId },
    });

    if (!userToAdd) {
      throw new NotFoundException(
        `User with ID "${addMemberDto.userId}" not found`,
      );
    }

    // Check if user is already a member
    const existingMember = await this.projectMemberRepository.findOne({
      where: { projectId, userId: addMemberDto.userId },
    });

    if (existingMember) {
      throw new ConflictException('User is already a member of this project');
    }

    // Add member
    const member = this.projectMemberRepository.create({
      projectId,
      userId: addMemberDto.userId,
      role: addMemberDto.role || ProjectRole.MEMBER,
    });

    const savedMember = await this.projectMemberRepository.save(member);

    // Return with user relation
    const memberWithUser = await this.projectMemberRepository.findOne({
      where: { id: savedMember.id },
      relations: ['user'],
    });

    // Remove sensitive data
    if (memberWithUser?.user) {
      delete (memberWithUser.user as Partial<{ password: string }>).password;
    }

    return memberWithUser;
  }

  async updateMemberRole(
    projectId: string,
    memberId: string,
    updateMemberRoleDto: UpdateMemberRoleDto,
    userId: string,
  ): Promise<ProjectMember> {
    // Check if project exists
    const project = await this.projectRepository.findOne({
      where: { id: projectId },
    });

    if (!project) {
      throw new NotFoundException(`Project with ID "${projectId}" not found`);
    }

    // Check if user can manage members
    const canManage = await this.canModifyProject(projectId, userId);
    if (!canManage) {
      throw new ForbiddenException(
        'Only project owner or admin can update member roles',
      );
    }

    // Find member
    const member = await this.projectMemberRepository.findOne({
      where: { projectId, userId: memberId },
      relations: ['user'],
    });

    if (!member) {
      throw new NotFoundException('Member not found in this project');
    }

    // Cannot change owner's role
    if (member.userId === project.ownerId) {
      throw new BadRequestException('Cannot change the role of project owner');
    }

    member.role = updateMemberRoleDto.role;
    await this.projectMemberRepository.save(member);

    // Remove sensitive data
    if (member.user) {
      delete (member.user as Partial<{ password: string }>).password;
    }

    return member;
  }

  async removeMember(
    projectId: string,
    memberId: string,
    userId: string,
  ): Promise<void> {
    // Check if project exists
    const project = await this.projectRepository.findOne({
      where: { id: projectId },
    });

    if (!project) {
      throw new NotFoundException(`Project with ID "${projectId}" not found`);
    }

    // Check if user can manage members
    const canManage = await this.canModifyProject(projectId, userId);
    if (!canManage) {
      throw new ForbiddenException(
        'Only project owner or admin can remove members',
      );
    }

    // Find member
    const member = await this.projectMemberRepository.findOne({
      where: { projectId, userId: memberId },
    });

    if (!member) {
      throw new NotFoundException('Member not found in this project');
    }

    // Cannot remove owner
    if (member.userId === project.ownerId) {
      throw new BadRequestException(
        'Cannot remove project owner from the project',
      );
    }

    await this.projectMemberRepository.remove(member);
  }

  // Leave project (for non-owners)
  async leaveProject(projectId: string, userId: string): Promise<void> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId },
    });

    if (!project) {
      throw new NotFoundException(`Project with ID "${projectId}" not found`);
    }

    // Owner cannot leave, must delete or transfer ownership
    if (project.ownerId === userId) {
      throw new BadRequestException(
        'Project owner cannot leave. Transfer ownership or delete the project.',
      );
    }

    const member = await this.projectMemberRepository.findOne({
      where: { projectId, userId },
    });

    if (!member) {
      throw new NotFoundException('You are not a member of this project');
    }

    await this.projectMemberRepository.remove(member);
  }

  // Helper methods
  private async checkUserAccess(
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

  private async canModifyProject(
    projectId: string,
    userId: string,
  ): Promise<boolean> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId },
    });

    if (!project) {
      return false;
    }

    // Owner can always modify
    if (project.ownerId === userId) {
      return true;
    }

    // Check if user is an admin member
    const member = await this.projectMemberRepository.findOne({
      where: { projectId, userId, role: ProjectRole.ADMIN },
    });

    return !!member;
  }

  // Get user's role in project
  async getUserRole(
    projectId: string,
    userId: string,
  ): Promise<ProjectRole | null> {
    const project = await this.projectRepository.findOne({
      where: { id: projectId },
    });

    if (!project) {
      return null;
    }

    // Owner is always admin
    if (project.ownerId === userId) {
      return ProjectRole.ADMIN;
    }

    const member = await this.projectMemberRepository.findOne({
      where: { projectId, userId },
    });

    return member?.role || null;
  }
}
