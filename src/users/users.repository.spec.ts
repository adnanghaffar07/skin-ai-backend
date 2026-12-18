import { vi } from 'vitest';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { toMe, UsersRepository } from './users.repository.js';
import type { DatabaseService } from '../database/database.service.js';

describe('UpdateProfileDto', () => {
  it('rejects a client-supplied user_id', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });
    const error = await pipe
      .transform(
        {
          user_id: '8c1f0a52-3e4b-4d7a-9f10-6b2c8d0e1a77',
          display_name: 'Amelia Jane',
        },
        { type: 'body', metatype: UpdateProfileDto },
      )
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      message: expect.arrayContaining([expect.stringMatching(/user_id/)]),
    });
  });
});

describe('toMe', () => {
  it('hides a disabled account', () => {
    expect(() =>
      toMe({
        id: '8c1f0a52-3e4b-4d7a-9f10-6b2c8d0e1a77',
        email: 'ameliajane43@gmail.com',
        role: 'customer',
        status: 'disabled',
        deleted_at: null,
        display_name: 'Amelia Jane',
        birth_date: null,
        state_province: null,
        address_line: null,
        market_code: 'US',
        locale: 'en',
        self_reported_skin_type: null,
        concerns: [],
        last_scan_at: null,
        onboarding_status: null,
        submission_id: null,
      }),
    ).toThrow(/disabled/);
  });
});

describe('UsersRepository.upsertAndLoad', () => {
  const user = {
    id: '8c1f0a52-3e4b-4d7a-9f10-6b2c8d0e1a77',
    email: 'ameliajane43@gmail.com',
    displayName: 'Amelia Jane',
  };
  const row = {
    id: user.id,
    email: user.email,
    role: 'customer',
    status: 'active',
    deleted_at: null,
    display_name: 'Amelia Jane',
    birth_date: null,
    state_province: null,
    address_line: null,
    market_code: 'US',
    locale: 'en',
    self_reported_skin_type: null,
    concerns: [],
    last_scan_at: null,
    onboarding_status: null,
    submission_id: null,
  };
  const emailRace = Object.assign(new Error('duplicate key value violates unique constraint "users_email_key"'), {
    code: '23505',
    constraint: 'users_email_key',
  });

  it('tries again when a parallel first request created the row', async () => {
    const query = vi.fn().mockRejectedValueOnce(emailRace).mockResolvedValueOnce([row]);
    const repo = new UsersRepository({ query } as unknown as DatabaseService);
    await expect(repo.upsertAndLoad(user as never)).resolves.toMatchObject({ id: user.id });
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('looks again when a parallel first request created the row and the query could not see it', async () => {
    const query = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([row]);
    const repo = new UsersRepository({ query } as unknown as DatabaseService);
    await expect(repo.upsertAndLoad(user as never)).resolves.toMatchObject({ id: user.id });
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('gives up with an error when the row is still missing after looking again', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const repo = new UsersRepository({ query } as unknown as DatabaseService);
    await expect(repo.upsertAndLoad(user as never)).rejects.toMatchObject({ message: 'An unexpected error occurred.' });
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('does not retry other unique violations', async () => {
    const other = Object.assign(new Error('dup'), { code: '23505', constraint: 'something_else' });
    const query = vi.fn().mockRejectedValue(other);
    const repo = new UsersRepository({ query } as unknown as DatabaseService);
    await expect(repo.upsertAndLoad(user as never)).rejects.toBe(other);
    expect(query).toHaveBeenCalledTimes(1);
  });
});
