import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, IsTimeZone, MaxLength } from 'class-validator';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ErrorCode } from '../common/filters/error-codes.js';
import { ApiException } from '../common/http/api.exception.js';
import { DatabaseService } from '../database/database.service.js';
import { OrdersModule } from '../orders/orders.module.js';
import { UsersModule } from '../users/users.module.js';
import { UsersService } from '../users/users.service.js';
import { FcmSender } from './fcm-sender.js';
import { NotificationsJob, NotificationsRepository } from './notifications-job.js';

/** FCM registration tokens are about 160 characters today; Firebase documents no limit, so this leaves room. */
export const MAX_TOKEN_LENGTH = 4096;
export const PLATFORMS = ['ios', 'android'] as const;

export class RegisterPushDeviceDto {
  @ApiProperty({ description: 'The FCM registration token of this app install.', maxLength: MAX_TOKEN_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_TOKEN_LENGTH)
  token!: string;

  @ApiProperty({ enum: PLATFORMS })
  @IsIn(PLATFORMS)
  platform!: (typeof PLATFORMS)[number];

  @ApiPropertyOptional({ example: 'America/New_York', description: "The phone's IANA time zone. Pushes go out between 09:00 and 21:00 there (UTC when unknown)." })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @IsTimeZone()
  time_zone?: string;
}

export class NotificationSettingsDto {
  @ApiProperty({ description: 'Cart reminders and wishlist back-in-stock alerts. On by default.' })
  @IsBoolean()
  shopping!: boolean;
}

@Injectable()
export class PushDevicesService {
  constructor(
    private readonly users: UsersService,
    private readonly database: DatabaseService,
  ) {}

  /** Saves this phone's token for the caller. A token already saved for another account moves to the caller (the phone changed hands). */
  async register(user: AuthenticatedUser, body: RegisterPushDeviceDto): Promise<void> {
    await this.users.getMe(user);
    await this.database.query(
      `insert into public.push_devices (token, user_id, platform, time_zone) values ($1, $2, $3, $4)
       on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform,
         time_zone = coalesce(excluded.time_zone, public.push_devices.time_zone), updated_at = now()`,
      [body.token, user.id, body.platform, body.time_zone ?? null],
    );
  }

  /** Forgets a token (sign-out on that phone). Only the caller's own; one that is not there changes nothing. */
  async remove(user: AuthenticatedUser, token: string): Promise<void> {
    if (!token || token.length > MAX_TOKEN_LENGTH) {
      throw new ApiException(400, ErrorCode.VALIDATION_ERROR, `The token must be 1 to ${MAX_TOKEN_LENGTH} characters.`);
    }
    await this.database.query('delete from public.push_devices where token = $1 and user_id = $2', [token, user.id]);
  }

  async settings(user: AuthenticatedUser): Promise<NotificationSettingsDto> {
    // Creates the profile row on first use, like every other profile read.
    await this.users.getMe(user);
    const rows = await this.database.query<{ shopping_notifications: boolean }>(
      'select shopping_notifications from public.user_profiles where user_id = $1',
      [user.id],
    );
    return { shopping: rows[0]?.shopping_notifications ?? true };
  }

  async saveSettings(user: AuthenticatedUser, body: NotificationSettingsDto): Promise<NotificationSettingsDto> {
    await this.users.getMe(user);
    await this.database.query('update public.user_profiles set shopping_notifications = $2 where user_id = $1', [user.id, body.shopping]);
    return { shopping: body.shopping };
  }
}

@ApiTags('Profile')
@ApiBearerAuth()
@Controller('me')
export class NotificationsController {
  constructor(private readonly devices: PushDevicesService) {}

  @Post('push-devices')
  @HttpCode(204)
  @ApiOperation({ summary: 'Register this phone for push notifications', description: 'Send it after sign-in and whenever FCM gives the app a new token. Idempotent per token.' })
  @ApiNoContentResponse()
  async register(@CurrentUser() user: AuthenticatedUser, @Body() body: RegisterPushDeviceDto): Promise<void> {
    await this.devices.register(user, body);
  }

  @Delete('push-devices/:token')
  @HttpCode(204)
  @ApiOperation({ summary: 'Stop push notifications to this phone', description: 'Send it before signing out. The token is URL-encoded in the path.' })
  @ApiNoContentResponse()
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('token') token: string): Promise<void> {
    await this.devices.remove(user, token);
  }

  @Get('notification-settings')
  @ApiOperation({ summary: 'My notification settings' })
  @ApiOkResponse({ type: NotificationSettingsDto })
  settings(@CurrentUser() user: AuthenticatedUser): Promise<NotificationSettingsDto> {
    return this.devices.settings(user);
  }

  @Put('notification-settings')
  @ApiOperation({ summary: 'Change my notification settings' })
  @ApiOkResponse({ type: NotificationSettingsDto })
  saveSettings(@CurrentUser() user: AuthenticatedUser, @Body() body: NotificationSettingsDto): Promise<NotificationSettingsDto> {
    return this.devices.saveSettings(user, body);
  }
}

@Module({
  imports: [UsersModule, OrdersModule],
  controllers: [NotificationsController],
  providers: [PushDevicesService, FcmSender, NotificationsRepository, NotificationsJob],
  // The cron controller runs the job.
  exports: [NotificationsJob],
})
export class NotificationsModule {}
