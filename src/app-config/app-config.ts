import { Controller, Get, Header, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator.js';

export class AppConfigDto {
  @ApiProperty({ example: 'https://abcdefghijklmnopqrst.supabase.co', description: 'Supabase project the app signs in with.' })
  supabase_url!: string;

  @ApiProperty({ example: 'sb_publishable_...', description: "That project's publishable key. It is public by design." })
  supabase_publishable_key!: string;
}

/**
 * Tells the app which Supabase project to sign in with, so moving to another project (for example another region) needs
 * new hosting settings and not a new app release. Only public values: never add a secret here.
 */
@ApiTags('App config')
@Public()
@Controller('app-config')
export class AppConfigController {
  constructor(private readonly config: ConfigService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Public settings the app reads before signing in' })
  @ApiOkResponse({ type: AppConfigDto })
  get(): AppConfigDto {
    return {
      supabase_url: new URL(this.config.get<string>('SUPABASE_URL')!).origin,
      supabase_publishable_key: this.config.get<string>('SUPABASE_PUBLISHABLE_KEY')!,
    };
  }
}

@Module({ controllers: [AppConfigController] })
export class AppConfigModule {}
