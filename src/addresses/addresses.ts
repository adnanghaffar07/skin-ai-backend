import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ErrorCode } from '../common/filters/error-codes.js';
import { ApiException } from '../common/http/api.exception.js';
import { DatabaseService, type Queryable } from '../database/database.service.js';
import { UsersModule } from '../users/users.module.js';
import { UsersService } from '../users/users.service.js';

const ADDRESS_LIMIT = 10;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** A whole address: sent to add one and to replace one. */
export class SaveAddressDto {
  @ApiProperty({ example: 'Jane Doe' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  full_name!: string;

  @ApiProperty({ example: '2135550100', description: 'Digits only, without the dialling code.' })
  @Matches(/^\d{4,15}$/, { message: 'phone must be 4 to 15 digits' })
  phone!: string;

  @ApiProperty({ example: 'US', description: 'The country whose dialling code the phone number uses.' })
  @Matches(/^[A-Z]{2}$/)
  phone_country!: string;

  @ApiProperty({ example: 'US', description: 'Delivery country (ISO 3166 code).' })
  @Matches(/^[A-Z]{2}$/)
  country!: string;

  @ApiProperty({ example: '12 Main Street' })
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  street!: string;

  @ApiProperty({ required: false, example: 'Apt 4B' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  unit?: string;

  @ApiProperty({ example: 'Los Angeles' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city!: string;

  @ApiProperty({ required: false, example: 'California' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  region?: string;

  @ApiProperty({ required: false, example: '90012' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(16)
  postal_code?: string;

  @ApiProperty({ required: false, description: 'Use this address first at checkout. The first address saved always is.' })
  @IsOptional()
  @IsBoolean()
  is_default?: boolean;
}

export class AddressDto {
  @ApiProperty() id!: string;
  @ApiProperty() full_name!: string;
  @ApiProperty() phone!: string;
  @ApiProperty() phone_country!: string;
  @ApiProperty() country!: string;
  @ApiProperty() street!: string;
  @ApiProperty({ type: String, nullable: true }) unit!: string | null;
  @ApiProperty() city!: string;
  @ApiProperty({ type: String, nullable: true }) region!: string | null;
  @ApiProperty({ type: String, nullable: true }) postal_code!: string | null;
  @ApiProperty() is_default!: boolean;
}

export class AddressListDto {
  @ApiProperty({ type: [AddressDto] }) items!: AddressDto[];
}

const COLUMNS = 'id, full_name, phone, phone_country, country, street, unit, city, region, postal_code, is_default';
const LIST = `select ${COLUMNS} from public.user_addresses where user_id = $1 order by is_default desc, created_at desc`;
const values = (body: SaveAddressDto) => [
  body.full_name,
  body.phone,
  body.phone_country,
  body.country,
  body.street,
  body.unit || null,
  body.city,
  body.region || null,
  body.postal_code || null,
];

/** Every change answers with the whole list: a change to one address can move the default to another. */
@Injectable()
export class AddressesService {
  constructor(
    private readonly users: UsersService,
    private readonly database: DatabaseService,
  ) {}

  async list(user: AuthenticatedUser): Promise<AddressListDto> {
    await this.users.getMe(user);
    return { items: await this.database.query<AddressDto>(LIST, [user.id]) };
  }

  async add(user: AuthenticatedUser, body: SaveAddressDto): Promise<AddressListDto> {
    await this.users.getMe(user);
    return this.change(user, async (db) => {
      const [{ n }] = await db.query<{ n: number }>('select count(*)::int as n from public.user_addresses where user_id = $1', [user.id]);
      if (n >= ADDRESS_LIMIT) {
        throw new ApiException(409, ErrorCode.CONFLICT, `You can save up to ${ADDRESS_LIMIT} addresses. Remove one first.`);
      }
      const isDefault = n === 0 || body.is_default === true;
      if (isDefault) {
        await this.clearDefault(db, user.id);
      }
      await db.query(
        `insert into public.user_addresses (user_id, full_name, phone, phone_country, country, street, unit, city, region, postal_code, is_default)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [user.id, ...values(body), isDefault],
      );
    });
  }

  /** Replaces the address. `is_default: true` makes it the default; false changes nothing, as one address must be it. */
  async replace(user: AuthenticatedUser, id: string, body: SaveAddressDto): Promise<AddressListDto> {
    return this.change(user, async (db) => {
      if (body.is_default) {
        await this.clearDefault(db, user.id);
      }
      const rows = await db.query(
        `update public.user_addresses
         set full_name = $3, phone = $4, phone_country = $5, country = $6, street = $7, unit = $8, city = $9, region = $10,
             postal_code = $11, is_default = is_default or $12
         where user_id = $1 and id = $2
         returning id`,
        [user.id, id, ...values(body), body.is_default === true],
      );
      if (!rows[0]) {
        // Thrown inside the transaction, so the old default comes back.
        throw new ApiException(404, ErrorCode.NOT_FOUND, 'Address not found.');
      }
    });
  }

  /** Removes the address; when it was the default, the newest one left takes over. */
  async remove(user: AuthenticatedUser, id: string): Promise<AddressListDto> {
    return this.change(user, async (db) => {
      await db.query('delete from public.user_addresses where user_id = $1 and id = $2', [user.id, id]);
      await db.query(
        `update public.user_addresses set is_default = true
         where id = (select id from public.user_addresses where user_id = $1 order by created_at desc limit 1)
           and not exists (select 1 from public.user_addresses where user_id = $1 and is_default)`,
        [user.id],
      );
    });
  }

  /** One change at a time per person (the row lock), so two phones cannot both set a default. */
  private change(user: AuthenticatedUser, work: (db: Queryable) => Promise<void>): Promise<AddressListDto> {
    return this.database.transaction(async (db) => {
      await db.query('select id from public.users where id = $1 for update', [user.id]);
      await work(db);
      return { items: await db.query<AddressDto>(LIST, [user.id]) };
    });
  }

  private async clearDefault(db: Queryable, userId: string): Promise<void> {
    await db.query('update public.user_addresses set is_default = false where user_id = $1 and is_default', [userId]);
  }
}

@ApiTags('Profile')
@ApiBearerAuth()
@Controller('me/addresses')
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  @ApiOperation({ summary: 'My saved delivery addresses', description: 'The default first, then newest first.' })
  @ApiOkResponse({ type: AddressListDto })
  list(@CurrentUser() user: AuthenticatedUser): Promise<AddressListDto> {
    return this.addresses.list(user);
  }

  @Post()
  @ApiOperation({ summary: 'Save a delivery address', description: `Up to ${ADDRESS_LIMIT}. Answers with the whole list.` })
  @ApiCreatedResponse({ type: AddressListDto })
  add(@CurrentUser() user: AuthenticatedUser, @Body() body: SaveAddressDto): Promise<AddressListDto> {
    return this.addresses.add(user, body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Change a saved address', description: 'Send the whole address. Answers with the whole list.' })
  @ApiOkResponse({ type: AddressListDto })
  replace(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: SaveAddressDto): Promise<AddressListDto> {
    return this.addresses.replace(user, id, body);
  }

  @Delete(':id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Remove a saved address', description: 'Past orders keep their own copy. Answers with the addresses left.' })
  @ApiOkResponse({ type: AddressListDto })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string): Promise<AddressListDto> {
    return this.addresses.remove(user, id);
  }
}

@Module({
  imports: [UsersModule],
  controllers: [AddressesController],
  providers: [AddressesService],
})
export class AddressesModule {}
