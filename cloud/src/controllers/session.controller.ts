import { Controller, Post, Body, Get, Param } from '@nestjs/common';
import { AgentGateway } from '../gateways/agent.gateway';

@Controller('api/sessions')
export class SessionController {
  constructor(private readonly agentGateway: AgentGateway) {}

  @Post(':sessionId/events')
  async createEvent(
    @Param('sessionId') sessionId: string,
    @Body() event: any
  ) {
    // TODO: Implement HTTP fallback for events
    return { message: 'HTTP event endpoint not yet implemented' };
  }

  @Get(':sessionId/status')
  async getSessionStatus(@Param('sessionId') sessionId: string) {
    // TODO: Implement session status retrieval
    return { sessionId, status: 'unknown' };
  }

  @Get('health')
  async getHealth() {
    const connectedAgents = this.agentGateway.getAllConnectedAgents();
    return {
      status: 'healthy',
      connectedAgents,
      timestamp: new Date().toISOString()
    };
  }
}