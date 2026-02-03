/**
 * Cloud Integration with Brain Decision Engine
 * Integrates brain decision making with cloud server for agent command generation
 */

import { Server as SocketIOServer, Socket } from 'socket.io';
import { BrainDecisionEngine } from './BrainDecisionEngine';
import { validationService } from '../../../contracts/service';

interface BrainEvent {
  type: string;
  data: any;
  timestamp: string;
  session_id?: string;
  agent_id?: string;
}

interface BrainCommand {
  command_id: string;
  session_id: string;
  timestamp: string;
  type: 'say' | 'ui_steps' | 'mode' | 'stop';
  payload: any;
}

export class BrainCloudIntegration {
  private decisionEngine: BrainDecisionEngine;
  private socketServer: SocketIOServer;
  private agentSockets = new Map<string, string>(); // agent_id -> socket_id
  private commandHistory = new Map<string, BrainCommand[]>(); // session_id -> commands

  constructor(socketServer: SocketIOServer) {
    this.socketServer = socketServer;
    this.decisionEngine = new BrainDecisionEngine();
    this.setupEventHandlers();
    console.log('[Brain-Cloud] Brain integration initialized');
  }

  /**
   * Setup event handlers for socket.io
   */
  private setupEventHandlers(): void {
    this.socketServer.on('connection', (socket: Socket) => {
      console.log(`[Brain-Cloud] Agent connected: ${socket.id}`);

      // Handle incoming brain events from agents
      socket.on('message', async (data: unknown) => {
        await this.handleBrainEvent(socket, data);
      });

      // Handle disconnection
      socket.on('disconnect', (reason) => {
        console.log(`[Brain-Cloud] Agent disconnected: ${socket.id}, reason: ${reason}`);
        this.handleDisconnection(socket.id);
      });

      // Handle registration
      socket.on('register_agent', (data: any) => {
        this.handleAgentRegistration(socket, data);
      });
    });
  }

  /**
   * Handle brain event from agent
   */
  private async handleBrainEvent(socket: Socket, data: unknown): Promise<void> {
    try {
      // Validate message
      const validation = validationService.validateRealtimeMessage(data);
      if (!validation.valid) {
        console.error('[Brain-Cloud] Invalid message received:', validation.errors);
        return;
      }

      const message = validation.data as any;
      
      // Only process brain events
      if (message.message_type !== 'brain_event') {
        return;
      }

      const brainEvent: BrainEvent = {
        type: message.payload?.type || 'unknown',
        data: message.payload?.data || message.payload || {},
        timestamp: message.timestamp,
        session_id: message.session_id,
        agent_id: this.getAgentIdFromSocket(socket.id)
      };

      console.log(`[Brain-Cloud] Processing brain event: ${brainEvent.type} from session ${brainEvent.session_id}`);

      // Process event through decision engine
      const commands = await this.decisionEngine.processEvent(brainEvent);

      // Send commands back to agent
      for (const command of commands) {
        await this.sendCommandToAgent(socket, command);
        this.storeCommand(command);
      }

      // Send acknowledgment
      this.sendAcknowledgment(socket, message.message_id, 'processed', {
        commands_generated: commands.length,
        event_type: brainEvent.type
      });

    } catch (error) {
      console.error('[Brain-Cloud] Error handling brain event:', error);
      
      // Send error acknowledgment
      this.sendError(socket, 'processing_error', error instanceof Error ? error.message : 'Unknown error');
    }
  }

  /**
   * Handle agent registration
   */
  private handleAgentRegistration(socket: Socket, data: any): void {
    const { agent_id, capabilities, session_id } = data;
    
    if (agent_id) {
      this.agentSockets.set(agent_id, socket.id);
      console.log(`[Brain-Cloud] Agent registered: ${agent_id} -> ${socket.id}`);
      
      // Send registration confirmation
      socket.emit('agent_registered', {
        agent_id,
        session_id,
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Handle agent disconnection
   */
  private handleDisconnection(socketId: string): void {
    // Find and remove agent mapping
    for (const [agentId, mappedSocketId] of this.agentSockets.entries()) {
      if (mappedSocketId === socketId) {
        this.agentSockets.delete(agentId);
        console.log(`[Brain-Cloud] Agent unregistered: ${agentId}`);
        break;
      }
    }
  }

  /**
   * Send command to agent
   */
  private async sendCommandToAgent(socket: Socket, command: BrainCommand): Promise<void> {
    const commandMessage = {
      message_id: command.command_id,
      timestamp: command.timestamp,
      direction: 'cloud_to_agent',
      message_type: 'brain_command',
      session_id: command.session_id,
      payload: {
        type: command.type,
        ...command.payload
      }
    };

    console.log(`[Brain-Cloud] Sending command: ${command.type} to session ${command.session_id}`);
    
    // Validate command message
    const validation = validationService.validateRealtimeMessage(commandMessage);
    if (!validation.valid) {
      console.error('[Brain-Cloud] Invalid command message:', validation.errors);
      return;
    }

    socket.emit('message', commandMessage);
  }

  /**
   * Send acknowledgment to agent
   */
  private sendAcknowledgment(socket: Socket, messageId: string, status: string, metadata?: any): void {
    const ackMessage = {
      message_id: `ack_${Date.now()}`,
      timestamp: new Date().toISOString(),
      direction: 'cloud_to_agent',
      message_type: 'ack',
      payload: {
        ack_message_id: messageId,
        status: status as 'received' | 'processed' | 'failed',
        timestamp: new Date().toISOString(),
        ...metadata
      }
    };

    socket.emit('message', ackMessage);
  }

  /**
   * Send error to agent
   */
  private sendError(socket: Socket, code: string, message: string, details?: any): void {
    const errorMessage = {
      message_id: `error_${Date.now()}`,
      timestamp: new Date().toISOString(),
      direction: 'cloud_to_agent',
      message_type: 'error',
      payload: {
        code,
        message,
        details,
        timestamp: new Date().toISOString()
      }
    };

    socket.emit('message', errorMessage);
  }

  /**
   * Get agent ID from socket ID
   */
  private getAgentIdFromSocket(socketId: string): string | undefined {
    for (const [agentId, mappedSocketId] of this.agentSockets.entries()) {
      if (mappedSocketId === socketId) {
        return agentId;
      }
    }
    return undefined;
  }

  /**
   * Store command in history
   */
  private storeCommand(command: BrainCommand): void {
    const sessionId = command.session_id;
    
    if (!this.commandHistory.has(sessionId)) {
      this.commandHistory.set(sessionId, []);
    }
    
    const history = this.commandHistory.get(sessionId)!;
    history.push(command);
    
    // Keep only last 50 commands per session
    if (history.length > 50) {
      history.splice(0, history.length - 50);
    }
  }

  /**
   * Add custom decision rule
   */
  addDecisionRule(rule: any): void {
    this.decisionEngine.addRule(rule);
    console.log('[Brain-Cloud] Custom decision rule added');
  }

  /**
   * Remove decision rule
   */
  removeDecisionRule(ruleId: string): boolean {
    return this.decisionEngine.removeRule(ruleId);
  }

  /**
   * Process brain event directly (for testing)
   */
  async processEvent(event: BrainEvent): Promise<BrainCommand[]> {
    return await this.decisionEngine.processEvent(event);
  }

  /**
   * Get integration statistics
   */
  getStats(): any {
    const decisionStats = this.decisionEngine.getStats();
    const totalCommands = Array.from(this.commandHistory.values())
      .reduce((sum, commands) => sum + commands.length, 0);
    
    return {
      connected_agents: this.agentSockets.size,
      active_sessions: this.commandHistory.size,
      total_commands_generated: totalCommands,
      decision_engine: decisionStats,
      agent_mappings: Object.fromEntries(this.agentSockets)
    };
  }

  /**
   * Get command history for session
   */
  getCommandHistory(sessionId: string): BrainCommand[] {
    return this.commandHistory.get(sessionId) || [];
  }

  /**
   * Clear session data
   */
  clearSession(sessionId: string): void {
    this.commandHistory.delete(sessionId);
    this.decisionEngine.clearSession(sessionId);
    console.log(`[Brain-Cloud] Cleared session data: ${sessionId}`);
  }

  /**
   * Broadcast command to all connected agents
   */
  async broadcastCommand(command: Omit<BrainCommand, 'command_id' | 'session_id'>): Promise<void> {
    const fullCommand: BrainCommand = {
      ...command,
      command_id: `broadcast_${Date.now()}`,
      session_id: 'broadcast'
    };

    for (const socketId of this.agentSockets.values()) {
      const socket = this.socketServer.sockets.sockets.get(socketId);
      if (socket) {
        await this.sendCommandToAgent(socket, fullCommand);
      }
    }
  }

  /**
   * Send heartbeat to all agents
   */
  sendHeartbeat(): void {
    const heartbeatMessage = {
      message_id: `heartbeat_${Date.now()}`,
      timestamp: new Date().toISOString(),
      direction: 'cloud_to_agent',
      message_type: 'heartbeat',
      payload: {
        status: 'alive',
        uptime_ms: Date.now(),
        connected_agents: this.agentSockets.size
      }
    };

    this.socketServer.emit('message', heartbeatMessage);
  }

  /**
   * Start periodic heartbeat
   */
  startHeartbeat(intervalMs: number = 30000): void {
    setInterval(() => {
      this.sendHeartbeat();
    }, intervalMs);
    
    console.log(`[Brain-Cloud] Started heartbeat with ${intervalMs}ms interval`);
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    console.log('[Brain-Cloud] Cleaning up brain integration...');
    
    if (this.decisionEngine) {
      this.decisionEngine.cleanup();
    }
    
    this.agentSockets.clear();
    this.commandHistory.clear();
  }
}

export default BrainCloudIntegration;