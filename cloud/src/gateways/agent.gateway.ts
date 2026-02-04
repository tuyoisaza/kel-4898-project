import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { SessionService } from '../services/session.service';
import { AgentEvent, CloudCommand } from '../contracts/events';
import { DecisionEngineService } from '../services/decision-engine.service';
import { TTSService } from '../services/tts.service';
import { UIAutomationService } from '../services/ui-automation.service';

@WebSocketGateway({
  cors: { 
    origin: process.env.NODE_ENV === 'production' 
      ? process.env.CORS_ORIGINS?.split(',') || ['chrome-extension://*']
      : ['http://localhost:5173', 'http://localhost:3000'], // Development origins
    credentials: true 
  },
  transports: ['websocket', 'polling'],
})

@WebSocketGateway({
  cors: { 
    origin: process.env.NODE_ENV === 'production' 
      ? process.env.CORS_ORIGINS?.split(',') || ['chrome-extension://*']
      : ['http://localhost:5173', 'http://localhost:3000'], // Development origins
    credentials: true 
  },
  transports: ['websocket', 'polling'],
})
import { DecisionEngineService } from '../services/decision-engine.service';

export class AgentGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly sessionService: SessionService,
    private readonly decisionEngine: DecisionEngineService
  ) {
    console.log('[AgentGateway] Initialized with real runtime connections');
  }

  handleConnection(client: Socket) {
    console.log(`[AgentGateway] Agent connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    console.log(`[AgentGateway] Agent disconnected: ${client.id}`);
  }

  @SubscribeMessage('brain_event')
  async handleBrainEvent(client: Socket, event: AgentEvent): Promise<void> {
    try {
      // Validate session exists (canon rule: if no session_id, it does not exist)
      const session = await this.sessionService.getSession(event.session_id);
      if (!session) {
        console.error(`[AgentGateway] Invalid session ${event.session_id} from agent ${client.id}`);
        client.emit('error', { message: 'Invalid session_id' });
        return;
      }

      // Process event with decision engine (Cloud decides)
      const decision = await this.decisionEngine.processTextInput(
        event.session_id,
        event.payload.text,
        event.payload.confidence || 0.8,
        event.payload.provider || 'deepgram',
        event.payload.metadata || {}
      );

      // Generate canonical brain command from decision
      const command: CloudCommand = {
        say: {
          text: decision.say?.text || 'Processing complete',
          interruptible: true
        },
        ui_steps: [],
        confidence: 0.8,
        mode: 'normal',
        flow_id: 'default-flow',
        flow_run_id: crypto.randomUUID()
      };

      // Send command back to agent
      this.sendCommand(event.session_id, command);

      // Persist the original event (canon: all events must be persisted)
      const persistedEvent = await this.sessionService.persistEvent(event.session_id, event);
      
      console.log(`[AgentGateway] Event processed: ${persistedEvent.id} -> Command sent to agent`);

    } catch (error) {
      console.error(`[AgentGateway] Error processing event:`, error);
      
      // Send error command (anti-demo rule: show failure)
      const errorCommand: CloudCommand = {
        say: {
          text: `Decision processing failed: ${error.message}`,
          interruptible: true
        },
        ui_steps: [],
        confidence: 0,
        mode: 'safe',
        flow_id: 'error-flow',
        flow_run_id: crypto.randomUUID()
      };

      this.sendCommand(event.session_id, errorCommand);
    }
  }

  @SubscribeMessage('session.create')
  async handleSessionCreate(client: Socket, data: {
    agent_id: string;
    tab_url?: string;
    tab_title?: string;
  }): Promise<void> {
    try {
      const session = await this.sessionService.createSession(data.agent_id, {
        tab_url: data.tab_url,
        tab_title: data.tab_title
      });

      console.log(`[AgentGateway] Session created: ${session.id} for agent ${data.agent_id}`);

      client.emit('session.created', {
        session_id: session.id,
        agent_id: session.agent_id,
        status: session.status,
        created_at: session.created_at
      });

    } catch (error) {
      console.error(`[AgentGateway] Error creating session:`, error);
      client.emit('error', { message: 'Failed to create session' });
    }
  }

  // Method to send commands to agent (Cloud → Agent)
  sendCommand(sessionId: string, command: CloudCommand): void {
    this.server.emit(`command.${sessionId}`, command);
    console.log(`[AgentGateway] Command sent to session ${sessionId}: ${command.say.text}`);
  }
}