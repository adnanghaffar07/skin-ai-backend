import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { CreatedOrderDto, CreateOrderDto, OrderListDto, StockCheckDto, StockCheckResultDto } from './dto/order.dto.js';
import { OrdersService } from './orders.service.js';

@ApiTags('Orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @ApiOperation({
    summary: 'Place an order and get the payment page',
    description:
      "Prices and delivery come from Clara, not from the app. The order waits for payment; open `checkout_url` (Stripe's own page) to pay. The same Idempotency-Key returns the same order and the same payment page.",
  })
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiCreatedResponse({ type: CreatedOrderDto })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: CreateOrderDto,
  ): Promise<CreatedOrderDto> {
    return this.orders.create(user, key, body);
  }

  @Post('stock-check')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Recheck store stock and price for some products (the wishlist)',
    description:
      'At most 50 products. Asks the store now (POST /v1/product-check on the AI service), saves what it says and returns each product: an out-of-stock one can be back in stock or have a new price. `checked` is false when the store could not be reached; the values are then the last known ones.',
  })
  @ApiOkResponse({ type: StockCheckResultDto })
  stockCheck(@Body() body: StockCheckDto): Promise<StockCheckResultDto> {
    return this.orders.checkStock(body.product_ids, body.market_code);
  }

  @Get()
  @ApiOperation({ summary: "The signed-in person's orders, newest first" })
  @ApiOkResponse({ type: OrderListDto })
  list(@CurrentUser() user: AuthenticatedUser): Promise<OrderListDto> {
    return this.orders.list(user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One order with its items and status', description: 'Poll this after the payment page closes.' })
  @ApiOkResponse({ type: CreatedOrderDto })
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<CreatedOrderDto> {
    return this.orders.get(user, id);
  }

  @Post(':id/pay')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Open the payment again for an order that is not paid yet',
    description:
      "Only the order's owner. Answers with the order and what the payment form needs (`payment_sheet`), or Stripe's page (`checkout_url`) for an order that was started there. " +
      'Both are null when the order is no longer waiting for payment, e.g. because it was just paid.',
  })
  @ApiOkResponse({ type: CreatedOrderDto })
  pay(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<CreatedOrderDto> {
    return this.orders.pay(user, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cancel an order that is not paid yet',
    description:
      "Only the order's owner, and only while it is waiting for payment. Its Stripe payment is stopped first, so it can no longer be paid. " +
      'Answers 409 when the order is already paid (contact us for a refund), already cancelled or refunded, or its payment is still being processed. ' +
      'Returns the cancelled order, the same shape as GET /orders/:id.',
  })
  @ApiOkResponse({ type: CreatedOrderDto })
  @ApiConflictResponse({ description: 'The order can no longer be cancelled here; `message` says why.' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<CreatedOrderDto> {
    return this.orders.cancel(user, id);
  }
}
