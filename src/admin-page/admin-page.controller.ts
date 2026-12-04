import { randomBytes } from 'node:crypto';
import { Controller, Get, Module, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/public.decorator.js';
import { adminPage } from './admin-page.html.js';

/**
 * Serves the team's orders page at /api/v1/admin. The page itself is public (it is only a sign-in form and a script);
 * the orders come from /api/v1/admin/orders, which needs a signed-in account with the admin role.
 */
@ApiExcludeController()
@Controller('admin')
export class AdminPageController {
  constructor(private readonly config: ConfigService) {}

  @Public()
  @Get()
  page(@Res() response: Response): void {
    const supabaseUrl = this.config.get<string>('SUPABASE_URL')!;
    const key = this.config.get<string>('SUPABASE_PUBLISHABLE_KEY')!;
    const nonce = randomBytes(16).toString('base64');
    // Only this page's own script runs, it may talk only to this API and Supabase sign-in, images only from this API (the
    // logo) and https product photos, and no other site may frame it.
    response.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' https:; script-src 'nonce-${nonce}'; connect-src 'self' ${supabaseUrl}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    );
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Robots-Tag', 'noindex, nofollow');
    response.status(200).type('html').send(adminPage(nonce, supabaseUrl, key));
  }
}

@Module({ controllers: [AdminPageController] })
export class AdminPageModule {}
