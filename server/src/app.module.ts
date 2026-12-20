import { Module } from '@nestjs/common';
import { ServeStaticModule } from '@nestjs/serve-static';
import { AlertsModule } from './alerts/alerts.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { ErrorsModule } from './errors/errors.module';
import { FeedbackModule } from './feedback/feedback.module';
import { MockDataModule } from './mock-data/mock-data.module';
import { SERVER_CONFIG } from './server-config';
import { TelemetryModule } from './telemetry/telemetry.module';
import { TrackedAppsModule } from './tracked-apps/tracked-apps.module';

@Module({
  imports: [
    // Serves the built Angular app for every path that is not an API call.
    ServeStaticModule.forRoot({
      rootPath: SERVER_CONFIG.clientBuildDirectory,
      exclude: [`/${SERVER_CONFIG.apiPrefix}/{*path}`],
    }),
    MockDataModule,
    TrackedAppsModule,
    DashboardModule,
    FeedbackModule,
    ErrorsModule,
    TelemetryModule,
    AlertsModule,
  ],
})
export class AppModule {}
