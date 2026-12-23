import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AccountModule } from './account/account.module.js';
import { AppConfigModule } from './app-config/app-config.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { ConsentsModule } from './consents/consents.module.js';
import { validateEnv } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { OnboardingModule } from './onboarding/onboarding.module.js';
import { PreferencesModule } from './preferences/preferences.module.js';
import { ScansModule } from './scans/scans.module.js';
import { StorageModule } from './storage/storage.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { AnalyticsModule } from './analytics/analytics.js';
import { EmailModule } from './email/email.module.js';
import { AdminPageModule } from './admin-page/admin-page.controller.js';
import { BrandModule } from './brand/brand.controller.js';
import { AuthPagesModule } from './auth-pages/auth-pages.controller.js';
import { LegalPagesModule } from './legal/legal-pages.controller.js';
import { ReviewsModule } from './reviews/reviews.js';
import { SavedListsModule } from './saved-lists/saved-lists.js';
import { CareModule } from './care/care.js';
import { AddressesModule } from './addresses/addresses.js';
import { ShelfModule } from './shelf/shelf.js';
import { RetentionModule } from './retention/retention.js';
import { NotificationsModule } from './notifications/notifications.js';
import { AlertsModule } from './alerts/alerts.js';
import { ScanResultsModule } from './scan-results/scan-results.js';
import { DiaryModule } from './diary/diary.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { RecommendationsModule } from './recommendations/recommendations.module.js';
import { RoutinesModule } from './routines/routines.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env'],
      validate: validateEnv,
    }),
    DatabaseModule,
    AuthModule,
    AuditModule,
    HealthModule,
    AppConfigModule,
    UsersModule,
    AccountModule,
    ConsentsModule,
    PreferencesModule,
    OnboardingModule,
    StorageModule,
    ScansModule,
    CatalogModule,
    RecommendationsModule,
    OrdersModule,
    DiaryModule,
    AuthPagesModule,
    AdminPageModule,
    BrandModule,
    LegalPagesModule,
    ScanResultsModule,
    ReviewsModule,
    SavedListsModule,
    CareModule,
    ShelfModule,
    AddressesModule,
    RetentionModule,
    NotificationsModule,
    AlertsModule,
    AnalyticsModule,
    EmailModule,
    RoutinesModule,
    DashboardModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
