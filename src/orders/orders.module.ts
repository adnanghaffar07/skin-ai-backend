import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiModule } from '../ai/ai.module.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { UsersModule } from '../users/users.module.js';
import { AdminInventoryController } from './admin-inventory.controller.js';
import { AdminOrdersController } from './admin-orders.controller.js';
import { AdminOrdersService } from './admin-orders.service.js';
import { OrderEmailsService } from './order-emails.js';
import { OrdersController } from './orders.controller.js';
import { OrdersRepository } from './orders.repository.js';
import { OrdersService } from './orders.service.js';
import { PaymentsController } from './payments.controller.js';
import { StripeCustomersService } from './stripe-customers.js';
import { STRIPE_CLIENT, StripeClient } from './stripe.js';

@Module({
  imports: [UsersModule, AiModule],
  controllers: [OrdersController, PaymentsController, AdminOrdersController, AdminInventoryController],
  providers: [
    OrdersRepository,
    OrdersService,
    AdminOrdersService,
    OrderEmailsService,
    StripeCustomersService,
    AdminGuard,
    {
      // No Stripe client while payments are off: checkout reports itself unavailable.
      provide: STRIPE_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const key = config.get<string>('STRIPE_SECRET_KEY');
        return config.get<string>('PAYMENTS_MODE') === 'stripe' && key ? new StripeClient(key) : null;
      },
    },
  ],
  // The daily job checks unpaid orders with Stripe.
  exports: [OrdersService],
})
export class OrdersModule {}
