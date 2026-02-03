import { WebSocketGateway, SubscribeMessage, OnGatewayInit, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';
import { Socket } from 'socket.io';
import { Logger } from '@nestjs/common';

// Canonical Contract Types
export interface AgentEvent {
  session_id: string;
  event_type: 'text_input' | 'ui_result' | 'system';
  payload: any;
  ts: string; // ISO-8601
  agent_id: string;
}

export interface CloudCommand {
  say?: { text: string; interruptible: boolean };
  ui_steps?: string[];
  confidence: number;
  mode: 'normal' | 'safe';
  flow_id: string;
  flow_run_id: string;
}

@WebSocketGateway({
  cors: {
    origin: ['http://localhost:5173', 'http://localhost:3000', 'chrome-extension://*'],
    methods: ['GET', 'POST'],
    credentials: true
  },
  namespace: '/agent'
})
export class AgentGateway implements OnGatewayInit {
  @WebSocketServer() server: Server;
  
  private readonly logger = new Logger(AgentGateway.name);
  private connectedAgents = new Map<string, Socket>(); // agent_id -> socket

  constructor() {
    this.logger.log('AgentGateway initialized');
  }

  afterInit(server: Server) {
    this.logger.log('AgentGateway initialized and ready');
  }

  // Handle connection manually since OnGatewayConnection is not available
  setupConnectionHandlers(client: Socket): void {
    this.logger.log(`Agent connecting: ${client.id}`);
    
    // Handle connection
    client.on('connect', () => {
      this.logger.log(`Agent connected: ${client.id}`);
    });
    
    // Wait for agent identification message
    client.once('agent:identify', (data: { agent_id: string }) => {
      if (data.agent_id) {
        this.connectedAgents.set(data.agent_id, client);
        client.data.agent_id = data.agent_id;
        this.logger.log(`Agent identified: ${data.agent_id}`);
        
        // Acknowledge identification
        client.emit('agent:identified', { 
          agent_id: data.agent_id,
          timestamp: new Date().toISOString()
        });
      }
    });

    // Set timeout for identification
    setTimeout(() => {
      if (!client.data.agent_id) {
        this.logger.warn(`Agent ${client.id} failed to identify within timeout`);
        client.disconnect();
      }
    }, 5000);

    // Handle disconnection
    client.on('disconnect', () => {
      const agentId = client.data.agent_id;
      if (agentId) {
        this.connectedAgents.delete(agentId);
        this.logger.log(`Agent disconnected: ${agentId}`);
      } else {
        this.logger.log(`Unidentified agent disconnected: ${client.id}`);
      }
    });
  }

  @SubscribeMessage('agent:event')
  async handleAgentEvent(client: Socket, event: AgentEvent): Promise<void> {
    try {
      // Validate canonical contract
      if (!this.validateAgentEvent(event)) {
        client.emit('error', { 
          message: 'Invalid event format',
          code: 'INVALID_CONTRACT',
          timestamp: new Date().toISOString()
        });
        return;
      }

      this.logger.debug(`Received event from agent ${event.agent_id}: ${event.event_type}`);

      // Process event based on type
      switch (event.event_type) {
        case 'text_input':
          await this.handleTextInput(client, event);
          break;
        case 'ui_result':
          await this.handleUIResult(client, event);
          break;
        case 'system':
          await this.handleSystemEvent(client, event);
          break;
        default:
          this.logger.warn(`Unknown event type: ${event.event_type}`);
      }

      // Acknowledge event
      client.emit('event:ack', {
        session_id: event.session_id,
        event_type: event.event_type,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      this.logger.error('Error handling agent event', error);
      client.emit('error', {
        message: 'Failed to process event',
        code: 'PROCESSING_ERROR',
        timestamp: new Date().toISOString()
      });
    }
  }

  private async handleTextInput(client: Socket, event: AgentEvent): Promise<void> {
    // TODO: Implement STT text processing and AI decision making
    this.logger.log(`Text input from session ${event.session_id}: ${event.payload.text}`);
    
    // For now, echo back a simple response
    const command: CloudCommand = {
      say: { text: `I heard: ${event.payload.text}`, interruptible: true },
      ui_steps: [],
      confidence: 0.8,
      mode: 'normal',
      flow_id: 'default-flow',
      flow_run_id: `run_${Date.now()}`
    };

    this.sendCommandToAgent(event.agent_id, command);
  }

  private async handleUIResult(client: Socket, event: AgentEvent): Promise<void> {
    this.logger.log(`UI result from session ${event.session_id}: ${JSON.stringify(event.payload)}`);
    // TODO: Process UI execution results
  }

  private async handleSystemEvent(client: Socket, event: AgentEvent): Promise<void> {
    this.logger.log(`System event from session ${event.session_id}: ${event.payload.type}`);
    // TODO: Handle system events (connection status, errors, etc.)
  }

  sendCommandToAgent(agentId: string, command: CloudCommand): boolean {
    const agentSocket = this.connectedAgents.get(agentId);
    if (!agentSocket) {
      this.logger.warn(`Agent ${agentId} not connected`);
      return false;
    }

    agentSocket.emit('cloud:command', {
      ...command,
      timestamp: new Date().toISOString()
    });

    this.logger.log(`Command sent to agent ${agentId}`);
    return true;
  }

  private validateAgentEvent(event: any): event is AgentEvent {
    return (
      typeof event === 'object' &&
      typeof event.session_id === 'string' &&
      ['text_input', 'ui_result', 'system'].includes(event.event_type) &&
      typeof event.payload === 'object' &&
      typeof event.ts === 'string' &&
      typeof event.agent_id === 'string'
    );
  }

  // Health check endpoint
  @SubscribeMessage('agent:heartbeat')
  handleHeartbeat(client: Socket): void {
    client.emit('agent:heartbeat', {
      timestamp: new Date().toISOString(),
      status: 'alive'
    });
  }

  // Get connection status
  getAgentStatus(agentId: string): { connected: boolean; lastSeen?: string } {
    const agentSocket = this.connectedAgents.get(agentId);
    return {
      connected: !!agentSocket,
      lastSeen: agentSocket ? new Date().toISOString() : undefined
    };
  }

  getAllConnectedAgents(): string[] {
    return Array.from(this.connectedAgents.keys());
  }
}