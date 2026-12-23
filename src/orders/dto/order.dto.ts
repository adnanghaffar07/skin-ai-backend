import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

/**
 * Delivery options (see delivery.ts). Inside the USA/Canada: standard, express, next_day. Anywhere else: intl_standard,
 * intl_fast. The delivery country decides which ones an order may use.
 */
export const SHIPPING_OPTIONS = ['standard', 'express', 'next_day', 'intl_standard', 'intl_fast'] as const;
export const PAYMENT_FLOWS = ['sheet', 'page'] as const;
export type PaymentFlow = (typeof PAYMENT_FLOWS)[number];
export type ShippingOption = (typeof SHIPPING_OPTIONS)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class OrderItemInputDto {
  @ApiProperty({ example: '4f8c1d2a-6b7e-4a91-9c0d-11e2f3a4b5c6' })
  @IsUUID()
  product_id!: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: 10 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  quantity!: number;
}

export class CreateOrderDto {
  @ApiProperty({ type: [OrderItemInputDto] })
  @ValidateNested({ each: true })
  @Type(() => OrderItemInputDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  items!: OrderItemInputDto[];

  @ApiProperty({ enum: SHIPPING_OPTIONS, example: 'standard', description: 'Must be one offered for the delivery country.' })
  @IsIn(SHIPPING_OPTIONS)
  shipping_option!: ShippingOption;

  @ApiProperty({
    required: false,
    example: 'US',
    description: 'Where the order is delivered (ISO 3166 code). US or CA is domestic delivery; anything else is international. Defaults to US (older apps).',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/, { message: 'shipping_country must be a two-letter country code.' })
  shipping_country?: string;

  @ApiProperty({ example: 'US', description: 'Only US delivery for now.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @Matches(/^US$/, { message: 'Orders can only be delivered in the US for now.' })
  market_code!: string;

  @ApiProperty({ example: 'Jane Doe' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  full_name!: string;

  @ApiProperty({ example: 'jane@example.com' })
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: '+1 555 010 0100' })
  @Transform(trim)
  @Matches(/^\+?[0-9 ()-]{7,32}$/, { message: 'phone must be a valid phone number' })
  phone!: string;

  @ApiProperty({ example: '1 Main St, Apt 2, Springfield, IL 62701' })
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  shipping_address!: string;

  @ApiProperty({ required: false, example: 'Leave at the front desk.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  delivery_note?: string;

  @ApiProperty({
    required: false,
    enum: PAYMENT_FLOWS,
    default: 'page',
    description: "sheet = pay inside the app with Stripe's payment sheet (the answer carries payment_sheet); page = Stripe's payment page in the browser.",
  })
  @IsOptional()
  @IsIn(PAYMENT_FLOWS)
  payment_flow?: PaymentFlow;
}

export class OrderItemDto {
  @ApiProperty() product_id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() brand!: string;
  @ApiProperty({ type: String, nullable: true }) image_url!: string | null;
  @ApiProperty() quantity!: number;
  @ApiProperty({ example: '19.52' }) unit_amount!: string;
  @ApiProperty({ example: '39.04' }) line_amount!: string;
}

export class OrderDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: '100001', description: 'Short number shown to the customer.' }) number!: string;
  @ApiProperty({
    enum: ['pending_payment', 'paid', 'ordered_from_store', 'shipped', 'delivered', 'cancelled', 'refunded'],
  })
  status!: string;
  @ApiProperty({ example: 'USD' }) currency_code!: string;
  @ApiProperty({ example: '39.04' }) subtotal_amount!: string;
  @ApiProperty({ enum: SHIPPING_OPTIONS }) shipping_option!: string;
  @ApiProperty({ example: '0.00' }) shipping_amount!: string;
  @ApiProperty({ example: '39.04' }) total_amount!: string;
  @ApiProperty() full_name!: string;
  @ApiProperty() email!: string;
  @ApiProperty() phone!: string;
  @ApiProperty() shipping_address!: string;
  @ApiProperty({ example: 'US', description: 'Where the order is delivered (ISO 3166 code).' }) shipping_country!: string;
  @ApiProperty({ type: String, nullable: true }) delivery_note!: string | null;
  @ApiProperty({ type: String, nullable: true }) carrier!: string | null;
  @ApiProperty({ type: String, nullable: true }) tracking_number!: string | null;
  @ApiProperty({ type: String, nullable: true }) paid_at!: string | null;
  @ApiProperty({ type: String, nullable: true }) ordered_from_store_at!: string | null;
  @ApiProperty({ type: String, nullable: true }) shipped_at!: string | null;
  @ApiProperty({ type: String, nullable: true }) delivered_at!: string | null;
  @ApiProperty({ type: String, nullable: true }) cancelled_at!: string | null;
  @ApiProperty() created_at!: string;
  @ApiProperty({ type: [OrderItemDto] }) items!: OrderItemDto[];
}

export class CreatedOrderDto extends OrderDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: "Stripe's payment page. Open it in the browser; null once the order is no longer waiting for payment.",
  })
  checkout_url!: string | null;

  @ApiProperty({
    type: Object,
    nullable: true,
    description:
      "For payment_flow sheet: what Stripe's payment sheet needs. client_secret can pay this order's total once and nothing else. " +
      "customer_id and customer_session_client_secret (Stripe Customer and CustomerSession) let the sheet show, save and remove the buyer's cards; " +
      'they are left out when saved cards are not available right now, and the sheet then works without them. Null when the order is not waiting for an in-app payment.',
    example: {
      client_secret: 'pi_123_secret_456',
      publishable_key: 'pk_test_123',
      customer_id: 'cus_123',
      customer_session_client_secret: 'cuss_secret_123',
    },
  })
  payment_sheet!: { client_secret: string; publishable_key: string; customer_id?: string; customer_session_client_secret?: string } | null;
}

/** A card the person saved with Stripe in the payment sheet. Clara never sees the card number. */
export class SavedCardDto {
  @ApiProperty({ example: 'pm_123', description: "Stripe's id for the card; use it to remove the card." }) id!: string;
  @ApiProperty({ example: 'visa', description: 'visa, mastercard, amex, discover, ...' }) brand!: string;
  @ApiProperty({ example: '4242' }) last4!: string;
  @ApiProperty({ example: 12 }) exp_month!: number;
  @ApiProperty({ example: 2030 }) exp_year!: number;
}

/** POST /payments/methods/setup: what the app needs to open Stripe's sheet for saving a card. Nothing is charged. */
export class CardSetupDto {
  @ApiProperty({ description: 'One-time secret of the SetupIntent.' }) client_secret!: string;
  @ApiProperty({ example: 'pk_live_...' }) publishable_key!: string;
  @ApiProperty({ example: 'cus_123' }) customer_id!: string;
  @ApiProperty() customer_session_client_secret!: string;
}

export class OrderListDto {
  @ApiProperty({ type: [OrderDto] }) items!: OrderDto[];
}

export class PaymentsConfigDto {
  @ApiProperty({ description: 'False while checkout is switched off (no payment provider configured).' })
  checkout_enabled!: boolean;
  @ApiProperty({ type: String, nullable: true, enum: ['stripe', null] }) provider!: string | null;
  @ApiProperty({ description: "True when the app can take payment inside the app with Stripe's payment sheet." })
  payment_sheet_enabled!: boolean;
  @ApiProperty({
    description:
      'Delivery options. `region` is domestic (delivery inside the USA or Canada) or international (anywhere else); the app offers ' +
      'only the options for the delivery country. `amount` is the fee for the order; `free_over` is the items total from which ' +
      'the option is free (null: never free).',
    example: [
      { id: 'standard', region: 'domestic', title: 'Standard delivery', eta: '3-7 business days', amount: '5.99', free_over: '50.00' },
      { id: 'intl_fast', region: 'international', title: 'International fast delivery', eta: '1-2 weeks', amount: '45.00', free_over: null },
    ],
  })
  shipping_options!: { id: string; region: string; title: string; eta: string; amount: string; free_over: string | null }[];
}

/** POST /orders/stock-check: products to recheck with the store (the wishlist, when it opens). */
export class StockCheckDto {
  @ApiProperty({ type: [String], description: 'Clara product ids, at most 50.' })
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  product_ids!: string[];

  @ApiProperty({ example: 'US' })
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  market_code!: string;
}

export class StockCheckItemDto {
  @ApiProperty() product_id!: string;
  @ApiProperty({ nullable: true, description: 'False when no store has it right now; null when Clara has no store offer.' })
  in_stock!: boolean | null;
  @ApiProperty({ nullable: true, example: '17.57', description: "Clara's price now (store price plus markup)." })
  amount!: string | null;
  @ApiProperty({ nullable: true, example: 'USD' })
  currency_code!: string | null;
}

export class StockCheckResultDto {
  @ApiProperty({ type: [StockCheckItemDto] }) items!: StockCheckItemDto[];
  @ApiProperty({ description: 'False when the store could not be reached: the items are the last known values.' })
  checked!: boolean;
}
