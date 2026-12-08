import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOkResponse, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '../auth/admin.guard.js';
import { OrdersRepository } from './orders.repository.js';

/** The market the shop sells in today (the app's DEFAULT_MARKET). */
const MARKET = 'US';

export class OutOfStockProductDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() brand!: string;
  @ApiPropertyOptional({ nullable: true }) image_url!: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'The store it was last checked at.' }) retailer_name!: string | null;
  @ApiPropertyOptional({ nullable: true }) retailer_url!: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'When the store was last checked.' }) checked_at!: string | null;
  @ApiProperty({ description: 'How many customers have it on their wishlist, waiting for it.' }) wishlisted!: number;
}

export class OutOfStockListDto {
  @ApiProperty({ type: [OutOfStockProductDto] }) items!: OutOfStockProductDto[];
}

/**
 * Inventory for the team (CEO, Dec 2026): products out of stock at the stores. Customers can only wishlist them in the
 * app; the team sees them here, most-wished first, to restock or replace them.
 */
@ApiTags('Admin: inventory')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Only accounts with the admin role.' })
@UseGuards(AdminGuard)
@Controller('admin/inventory')
export class AdminInventoryController {
  constructor(private readonly repo: OrdersRepository) {}

  @Get('out-of-stock')
  @ApiOperation({ summary: 'Products out of stock at every store', description: 'Most-wished first, up to 500.' })
  @ApiOkResponse({ type: OutOfStockListDto })
  async outOfStock(): Promise<OutOfStockListDto> {
    const rows = await this.repo.adminOutOfStock(MARKET);
    return {
      items: rows.map((row) => ({ ...row, checked_at: row.checked_at ? new Date(row.checked_at).toISOString() : null, wishlisted: Number(row.wishlisted) || 0 })),
    };
  }
}
