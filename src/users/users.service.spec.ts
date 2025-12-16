import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UsersService } from './users.service';
import { User } from './entities/user.entity';
import { Repository, QueryFailedError } from 'typeorm';
import { CreateUserDto } from './dto/create-user.dto';

type MockRepo = Partial<Record<keyof Repository<User>, jest.Mock>>;

const mockRepo = (): MockRepo => ({
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  findOne: jest.fn(),
  preload: jest.fn(),
});

const makeQueryError = (code: string) => {
  const err = new QueryFailedError('', [], new Error('db error'));
  return Object.assign(err, { code });
};

describe('UsersService', () => {
  let service: UsersService;
  let repo: MockRepo;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: mockRepo() },
      ],
    }).compile();

    service = moduleRef.get(UsersService);
    repo = moduleRef.get(getRepositoryToken(User));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('creates a user', async () => {
      const dto = { name: 'A', email: 'a@a.com' };
      const entity = { id: 1, ...dto } as User;
      repo.create!.mockReturnValue(entity);
      repo.save!.mockResolvedValue(entity);

      const res = await service.create(dto);

      expect(repo.create).toHaveBeenCalledWith(dto);
      expect(repo.save).toHaveBeenCalledWith(entity);
      expect(res.data).toEqual(entity);
    });

    it('throws on duplicate email', async () => {
      const dto = { name: 'A', email: 'a@a.com' };
      repo.create!.mockReturnValue(dto as any);
      repo.save!.mockRejectedValue(makeQueryError('23505'));

      await expect(service.create(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('wraps unexpected errors in HttpException', async () => {
      const dto = { name: 'A', email: 'a@a.com' };
      repo.create!.mockReturnValue(dto as any);
      repo.save!.mockRejectedValue(new Error('boom'));

      await expect(service.create(dto)).rejects.toHaveProperty(
        'status',
        500,
      );
    });

    it('validates email format (DTO)', async () => {
      const dto = plainToInstance(CreateUserDto, {
        name: 'A',
        email: 'not-an-email',
      });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('email');
    });
  });

  describe('findOne', () => {
    it('returns user when found', async () => {
      const user = { id: 1 } as User;
      repo.findOne!.mockResolvedValue(user);

      const res = await service.findOne(1);

      expect(repo.findOne).toHaveBeenCalledWith({
        where: { id: 1 },
        relations: ['transactions'],
      });
      expect(res.data).toBe(user);
    });

    it('throws when not found', async () => {
      repo.findOne!.mockResolvedValue(null);

      await expect(service.findOne(99)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('throws when user missing', async () => {
      repo.preload!.mockResolvedValue(null);
      await expect(service.update(1, { name: 'x', email: 'x@x.com' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('throws on duplicate email', async () => {
      const user = { id: 1 } as User;
      repo.preload!.mockResolvedValue(user);
      repo.save!.mockRejectedValue(makeQueryError('23505'));

      await expect(service.update(1, { name: 'x', email: 'x@x.com' })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('updates when ok', async () => {
      const user = { id: 1 } as User;
      repo.preload!.mockResolvedValue(user);
      repo.save!.mockResolvedValue({ ...user, name: 'new' });

      const res = await service.update(1, { name: 'new', email: 'e@e.com' });

      expect(repo.preload).toHaveBeenCalledWith({ id: 1, name: 'new', email: 'e@e.com' });
      expect(repo.save).toHaveBeenCalled();
      expect(res.data?.name).toBe('new');
    });
  });

  describe('findAll', () => {
    it('returns all users', async () => {
      repo.find!.mockResolvedValue([{ id: 1 }]);
      const res = await service.findAll();
      expect(repo.find).toHaveBeenCalledWith({ relations: ['transactions'] });
      expect(res.data).toEqual([{ id: 1 }]);
    });
  });
});