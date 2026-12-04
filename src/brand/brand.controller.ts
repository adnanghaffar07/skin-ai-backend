import { Controller, Get, Module, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/public.decorator.js';
import { LOGO_PNG_BASE64 } from './logo.js';

const LOGO = Buffer.from(LOGO_PNG_BASE64, 'base64');

/** Public brand images: the logo at the top of every email and of the team's orders page. */
@ApiExcludeController()
@Controller('brand')
export class BrandController {
  @Public()
  @Get('logo.png')
  logo(@Res() response: Response): void {
    // Email apps fetch it each time an email is opened, so it is cached for a day.
    response.setHeader('Cache-Control', 'public, max-age=86400');
    response.status(200).type('png').send(LOGO);
  }
}

@Module({ controllers: [BrandController] })
export class BrandModule {}
