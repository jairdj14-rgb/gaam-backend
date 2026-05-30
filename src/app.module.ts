import { UsersModule } from './users/users.module';
import { CompanyModule } from './company/company.module';
import { AuthModule } from './auth/auth.module';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware';
import { ZonesModule } from './zones/zones.module';
import { TrackingModule } from './tracking/tracking.module';
import { AlertsGateway } from './alerts/alerts.gateway';
import { EvidenceModule } from './evidence/evidence.module';
import { CompanySettingsModule } from './company-settings/company-settings.module';
import { ReportsModule } from './reports/reports.module';
import { MapsController } from './maps/maps.controller';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuditModule } from './audit/audit.module';
import { AttendanceModule } from './attendance/attendance.module';

@Module({
  imports: [
    UsersModule,
    CompanyModule,
    AuthModule,
    ZonesModule,
    TrackingModule,
    EvidenceModule,
    CompanySettingsModule,
    ReportsModule,
    CompanyModule,
    AuditModule,
    AttendanceModule,
  ],
  controllers: [AppController, MapsController],
  providers: [AlertsGateway, AppService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
