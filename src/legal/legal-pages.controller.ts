import { Controller, Get, Module, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/public.decorator.js';
import { legalPage, PRIVACY, TERMS } from './legal-pages.js';

/**
 * The public contact address on the legal pages. It stays the same as on Google Play, the App Store and the website,
 * whatever EMAIL_REPLY_TO is set to (that only decides where replies to Clara's emails go).
 */
export const SUPPORT_EMAIL = 'hello@claraskin.ai';

/** The privacy policy and terms of service, public pages the app and the store listings link to. */
@ApiExcludeController()
@Controller('legal')
export class LegalPagesController {
  @Public()
  @Get('privacy')
  privacy(@Res() response: Response): void {
    this.send(response, legalPage('Privacy Policy', PRIVACY, SUPPORT_EMAIL));
  }

  @Public()
  @Get('terms')
  terms(@Res() response: Response): void {
    this.send(response, legalPage('Terms of Service', TERMS, SUPPORT_EMAIL));
  }

  private send(response: Response, html: string): void {
    // No scripts at all; the pages may be cached briefly by browsers and the stores' review tools.
    response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    response.setHeader('Cache-Control', 'public, max-age=300');
    response.status(200).type('html').send(html);
  }
}

@Module({ controllers: [LegalPagesController] })
export class LegalPagesModule {}
