import { Module } from '@nestjs/common';
import { RBACModule } from './rbac/rbac.module';
import { AgentGateway } from './gateways/agent.gateway';
import { SessionController } from './controllers/session.controller';

@Module({
  imports: [
    RBACModule,
  ],
  controllers: [SessionController],
  providers: [AgentGateway],
})
export class AppModule {}