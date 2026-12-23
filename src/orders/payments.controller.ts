import { Controller, Delete, Get, Headers, HttpCode, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { CardSetupDto, PaymentsConfigDto, SavedCardDto } from './dto/order.dto.js';
import { OrdersService } from './orders.service.js';
import { StripeCustomersService } from './stripe-customers.js';

const RETURN_PAGE = (title: string, body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title></head>
<body style="font-family:-apple-system,system-ui,sans-serif;background:#FDF4F2;color:#2B1F22;margin:0;padding:48px 24px;text-align:center">
<h1 style="font-size:24px;margin:0 0 12px">${title}</h1><p style="font-size:16px;line-height:1.5;margin:0">${body}</p>
</body></html>`;

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly orders: OrdersService,
    private readonly customers: StripeCustomersService,
  ) {}

  @Public()
  @Get('config')
  @ApiOperation({ summary: 'Whether checkout is on, and the delivery prices' })
  @ApiOkResponse({ type: PaymentsConfigDto })
  config(): PaymentsConfigDto {
    return this.orders.paymentsConfig();
  }

  @Get('methods')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'The cards the signed-in person saved',
    description: 'Cards saved with Stripe in the payment sheet (Clara never sees card numbers). Empty when none are saved or checkout is off.',
  })
  @ApiOkResponse({ type: [SavedCardDto] })
  methods(@CurrentUser() user: AuthenticatedUser): Promise<SavedCardDto[]> {
    return this.customers.listCards(user);
  }

  @Post('methods/setup')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Start saving a card, without an order',
    description: "Open Stripe's payment sheet with these values. Nothing is charged. The card then shows in GET /payments/methods and at checkout. 503 while checkout is off.",
  })
  @ApiOkResponse({ type: CardSetupDto })
  setupMethod(@CurrentUser() user: AuthenticatedUser): Promise<CardSetupDto> {
    return this.orders.startCardSetup(user);
  }

  @Delete('methods/:id')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Remove a saved card',
    description: "Only one of the person's own cards; any other id answers 404. 503 while checkout is off.",
  })
  @ApiNoContentResponse()
  async removeMethod(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string): Promise<void> {
    await this.customers.removeCard(user, id);
  }

  /** Stripe calls this; the signature proves it. Needs the untouched request body, so the app keeps rawBody on. */
  @Public()
  @Post('stripe/webhook')
  @HttpCode(200)
  @ApiExcludeEndpoint()
  stripeWebhook(
    @Req() request: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ): Promise<{ received: true }> {
    return this.orders.handleStripeEvent(request.rawBody, signature);
  }

  /** Where Stripe's page sends the customer afterwards. The app checks the order itself when it comes back. */
  @Public()
  @Get('return')
  @ApiExcludeEndpoint()
  paymentReturn(@Query('result') result: string | undefined, @Res() response: Response): void {
    const paid = result === 'success';
    // The page's own inline styles only; nothing else may load.
    response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
    response
      .status(200)
      .type('html')
      .send(
        paid
          ? RETURN_PAGE('Payment received', 'Thank you. You can go back to the Clara app to see your order.')
          : RETURN_PAGE('Payment not completed', 'No payment was taken. Go back to the Clara app to try again.'),
      );
  }
}
