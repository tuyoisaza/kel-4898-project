/**
 * Complete UI Automation Pipeline
 * Orchestrates STT, brain decision, RPA, and TTS for end-to-end DOM automation
 */

import { CloudConnection } from '../connection/CloudConnection';
import { STTCloudIntegration } from '../stt/STTCloudIntegration';
import { RPACloudIntegration } from '../rpa/RPACloudIntegration';
import { TTSCloudIntegration } from '../tts/TTSCloudIntegration';
import { randomUUID } from 'crypto';

interface AutomationSession {
  session_id: string;
  agent_id: string;
  status: 'idle' | 'listening' | 'processing' | 'executing' | 'speaking' | 'error';
  current_step?: any;
  pipeline_state: {
    stt_active: boolean;
    rpa_active: boolean;
    tts_active: boolean;
    brain_active: boolean;
  };
  history: AutomationEvent[];
  context: Record<string, any>;
}

interface AutomationEvent {
  type: string;
  timestamp: string;
  component: 'stt' | 'rpa' | 'tts' | 'brain' | 'pipeline';
  data: any;
  status: 'started' | 'completed' | 'failed' | 'interrupted';
}

interface AutomationConfig {
  auto_start_listening: boolean;
  interrupt_tts_on_new_input: boolean;
  confirm_actions: boolean;
  max_concurrent_rpa_steps: number;
  voice_settings: {
    rate: number;
    pitch: number;
    volume: number;
  };
}

export class UIAutomationPipeline {
  private sessions = new Map<string, AutomationSession>();
  private cloudConnection: CloudConnection;
  private sttIntegration: STTCloudIntegration;
  private rpaIntegration: RPACloudIntegration;
  private ttsIntegration: TTSCloudIntegration;
  private config: AutomationConfig;

  constructor(
    agentId: string,
    cloudUrl: string,
    config: Partial<AutomationConfig> = {}
  ) {
    // Initialize cloud connection
    this.cloudConnection = new CloudConnection(cloudUrl, agentId);
    
    // Initialize component integrations
    this.sttIntegration = new STTCloudIntegration(
      this.cloudConnection,
      this.handleSTTRPAStep.bind(this)
    );
    
    this.rpaIntegration = new RPACloudIntegration(
      this.cloudConnection,
      this.handleRPAExecuted.bind(this)
    );
    
    this.ttsIntegration = new TTSCloudIntegration(
      this.cloudConnection,
      this.handleTTSSpeech.bind(this)
    );

    // Default configuration
    this.config = {
      auto_start_listening: true,
      interrupt_tts_on_new_input: true,
      confirm_actions: false,
      max_concurrent_rpa_steps: 3,
      voice_settings: {
        rate: 1.0,
        pitch: 1.0,
        volume: 1.0
      },
      ...config
    };

    this.setupCloudHandlers();
    console.log('[UI-Automation-Pipeline] Pipeline initialized');
  }

  /**
   * Setup cloud connection message handlers
   */
  private setupCloudHandlers(): void {
    this.cloudConnection['onMessage'] = (message: any) => {
      this.handleCloudMessage(message);
    };
  }

  /**
   * Initialize the complete automation pipeline
   */
  async initialize(): Promise<void> {
    console.log('[UI-Automation-Pipeline] Initializing complete pipeline...');

    // Connect to cloud
    await this.cloudConnection.connect();
    
    // Initialize all integrations
    await this.sttIntegration.initialize();
    await this.rpaIntegration.initialize();
    await this.ttsIntegration.initialize();

    // Create main session
    const sessionId = this.cloudConnection.getSession()?.session_id || randomUUID();
    const session: AutomationSession = {
      session_id: sessionId,
      agent_id: this.cloudConnection['agentId'],
      status: 'idle',
      pipeline_state: {
        stt_active: false,
        rpa_active: false,
        tts_active: false,
        brain_active: true
      },
      history: [],
      context: {}
    };

    this.sessions.set(sessionId, session);
    
    // Auto-start listening if configured
    if (this.config.auto_start_listening) {
      await this.startListening(sessionId);
    }

    console.log('[UI-Automation-Pipeline] Pipeline ready');
    
    // Send pipeline ready event to cloud
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'pipeline_ready',
        session_id: sessionId,
        capabilities: ['stt', 'rpa', 'tts', 'brain_decision'],
        config: this.config,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Handle cloud messages
   */
  private async handleCloudMessage(message: any): Promise<void> {
    const session = this.sessions.get(this.getMainSessionId());
    if (!session) return;

    // Log incoming message
    this.logEvent(session, {
      type: 'cloud_message_received',
      timestamp: new Date().toISOString(),
      component: 'pipeline',
      data: { message_type: message.message_type, payload: message.payload },
      status: 'started'
    });

    // Handle different message types
    switch (message.message_type) {
      case 'brain_command':
        await this.handleBrainCommand(session, message);
        break;
        
      case 'audio_chunk':
        await this.sttIntegration.processAudioData(message.payload);
        break;
        
      default:
        // Let individual integrations handle other messages
        break;
    }
  }

  /**
   * Handle brain commands from cloud
   */
  private async handleBrainCommand(session: AutomationSession, message: any): Promise<void> {
    const { payload } = message;
    
    switch (payload.command) {
      case 'start_listening':
        await this.startListening(session.session_id);
        break;
        
      case 'stop_listening':
        await this.stopListening(session.session_id);
        break;
        
      case 'execute_automation':
        await this.executeAutomation(session.session_id, payload.steps);
        break;
        
      case 'speak':
        await this.speak(session.session_id, payload.text, payload.options);
        break;
        
      case 'interrupt':
        await this.interrupt(session.session_id);
        break;
        
      case 'get_status':
        this.sendStatus(session.session_id);
        break;
        
      default:
        console.log(`[UI-Automation-Pipeline] Unknown brain command: ${payload.command}`);
    }
  }

  /**
   * Start STT listening
   */
  private async startListening(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    if (session.status === 'listening') {
      console.log('[UI-Automation-Pipeline] Already listening');
      return;
    }

    console.log('[UI-Automation-Pipeline] Starting STT listening...');
    session.status = 'listening';
    session.pipeline_state.stt_active = true;

    this.logEvent(session, {
      type: 'listening_started',
      timestamp: new Date().toISOString(),
      component: 'stt',
      data: { auto_start: true },
      status: 'started'
    });

    // Send cloud event
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'automation_listening_started',
        session_id: sessionId,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Stop STT listening
   */
  private async stopListening(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    console.log('[UI-Automation-Pipeline] Stopping STT listening...');
    session.status = 'idle';
    session.pipeline_state.stt_active = false;

    this.logEvent(session, {
      type: 'listening_stopped',
      timestamp: new Date().toISOString(),
      component: 'stt',
      data: {},
      status: 'completed'
    });
  }

  /**
   * Handle STT RPA step generation
   */
  private async handleSTTRPAStep(step: any): Promise<void> {
    const session = this.sessions.get(this.getMainSessionId());
    if (!session) return;

    console.log(`[UI-Automation-Pipeline] STT generated RPA step: ${step.action} on ${step.selector}`);
    
    this.logEvent(session, {
      type: 'stt_rpa_step_generated',
      timestamp: new Date().toISOString(),
      component: 'stt',
      data: { step },
      status: 'completed'
    });

    // Execute the RPA step
    await this.executeRPAStep(session.session_id, step);
  }

  /**
   * Execute RPA step
   */
  private async executeRPAStep(sessionId: string, step: any): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    if (session.pipeline_state.rpa_active) {
      console.log('[UI-Automation-Pipeline] RPA already active, queuing step');
      return;
    }

    console.log(`[UI-Automation-Pipeline] Executing RPA step: ${step.action}`);
    session.status = 'executing';
    session.current_step = step;
    session.pipeline_state.rpa_active = true;

    this.logEvent(session, {
      type: 'rpa_step_execution',
      timestamp: new Date().toISOString(),
      component: 'rpa',
      data: { step },
      status: 'started'
    });

    try {
      const result = await this.rpaIntegration.executeStep(step);
      
      session.status = 'idle';
      session.current_step = undefined;
      session.pipeline_state.rpa_active = false;

      this.logEvent(session, {
        type: 'rpa_step_execution',
        timestamp: new Date().toISOString(),
        component: 'rpa',
        data: { step, result },
        status: result.status === 'success' ? 'completed' : 'failed'
      });

      // Provide verbal feedback
      const feedback = this.generateRPAFeedback(step, result);
      if (feedback) {
        await this.speak(sessionId, feedback);
      }

    } catch (error) {
      session.status = 'error';
      session.pipeline_state.rpa_active = false;
      
      console.error('[UI-Automation-Pipeline] RPA execution failed:', error);
      
      await this.speak(sessionId, 'I encountered an error while trying to perform that action.');
    }
  }

  /**
   * Handle RPA execution completion
   */
  private handleRPAExecuted(result: any): void {
    const session = this.sessions.get(this.getMainSessionId());
    if (!session) return;

    console.log(`[UI-Automation-Pipeline] RPA executed: ${result.step_id} - ${result.status}`);
    
    // Store result in context
    session.context.last_rpa_result = result;
    session.context.last_action_time = new Date().toISOString();
  }

  /**
   * Execute automation workflow
   */
  private async executeAutomation(sessionId: string, steps: any[]): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    console.log(`[UI-Automation-Pipeline] Executing automation workflow with ${steps.length} steps`);
    session.status = 'executing';

    for (const step of steps) {
      await this.executeRPAStep(sessionId, step);
      
      // Wait a bit between steps
      await new Promise(resolve => setTimeout(resolve, 500));
      
      if (session.status === 'error') {
        break;
      }
    }

    session.status = 'idle';
    console.log('[UI-Automation-Pipeline] Automation workflow completed');
  }

  /**
   * Speak text using TTS
   */
  private async speak(sessionId: string, text: string, options: any = {}): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    // Interrupt current TTS if configured
    if (session.pipeline_state.tts_active && this.config.interrupt_tts_on_new_input) {
      this.ttsIntegration.interrupt();
    }

    console.log(`[UI-Automation-Pipeline] Speaking: "${text}"`);
    session.status = 'speaking';
    session.pipeline_state.tts_active = true;

    this.logEvent(session, {
      type: 'tts_speech',
      timestamp: new Date().toISOString(),
      component: 'tts',
      data: { text, options },
      status: 'started'
    });

    try {
      const result = await this.ttsIntegration.speak(text, {
        ...this.config.voice_settings,
        ...options
      });

      session.status = 'idle';
      session.pipeline_state.tts_active = false;

      this.logEvent(session, {
        type: 'tts_speech',
        timestamp: new Date().toISOString(),
        component: 'tts',
        data: { text, result },
        status: 'completed'
      });

    } catch (error) {
      session.status = 'error';
      session.pipeline_state.tts_active = false;
      console.error('[UI-Automation-Pipeline] TTS failed:', error);
    }
  }

  /**
   * Handle TTS speech completion
   */
  private handleTTSSpeech(text: string, duration: number): void {
    const session = this.sessions.get(this.getMainSessionId());
    if (!session) return;

    console.log(`[UI-Automation-Pipeline] Speech completed: "${text}" (${duration}ms)`);
    
    session.context.last_spoken_text = text;
    session.context.last_speech_time = new Date().toISOString();
  }

  /**
   * Interrupt current activities
   */
  private async interrupt(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    console.log('[UI-Automation-Pipeline] Interrupting current activities...');

    // Interrupt TTS
    if (session.pipeline_state.tts_active) {
      this.ttsIntegration.interrupt();
    }

    // Stop listening
    if (session.pipeline_state.stt_active) {
      await this.stopListening(sessionId);
    }

    session.status = 'idle';
    session.current_step = undefined;
    session.pipeline_state.tts_active = false;
    session.pipeline_state.rpa_active = false;

    this.logEvent(session, {
      type: 'pipeline_interrupted',
      timestamp: new Date().toISOString(),
      component: 'pipeline',
      data: { reason: 'interrupt_command' },
      status: 'completed'
    });
  }

  /**
   * Generate feedback for RPA actions
   */
  private generateRPAFeedback(step: any, result: any): string | null {
    if (result.status !== 'success') {
      return 'I had trouble with that action.';
    }

    switch (step.action) {
      case 'fill':
        return `I filled in ${step.selector} with "${step.value}".`;
      
      case 'click':
        return `I clicked on ${step.selector}.`;
      
      case 'navigate':
        return `I navigated to ${step.url}.`;
      
      case 'select':
        return `I selected "${step.value}" from the dropdown.`;
      
      default:
        return null;
    }
  }

  /**
   * Send status to cloud
   */
  private sendStatus(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    const status = {
      session_id: sessionId,
      status: session.status,
      pipeline_state: session.pipeline_state,
      context: session.context,
      history_count: session.history.length,
      config: this.config
    };

    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'pipeline_status',
        ...status,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Log event to session history
   */
  private logEvent(session: AutomationSession, event: AutomationEvent): void {
    session.history.push(event);
    
    // Keep only last 100 events
    if (session.history.length > 100) {
      session.history.splice(0, session.history.length - 100);
    }
  }

  /**
   * Get main session ID
   */
  private getMainSessionId(): string {
    return this.cloudConnection.getSession()?.session_id || 'default';
  }

  /**
   * Get pipeline status
   */
  getStatus(): any {
    const sessionId = this.getMainSessionId();
    const session = this.sessions.get(sessionId);
    
    if (!session) {
      return {
        connected: this.cloudConnection.isConnected(),
        sessions: 0
      };
    }

    return {
      connected: this.cloudConnection.isConnected(),
      session_id: sessionId,
      status: session.status,
      pipeline_state: session.pipeline_state,
      history_count: session.history.length,
      context: session.context,
      component_status: {
        stt: this.sttIntegration.getStatus(),
        rpa: this.rpaIntegration.getStatus(),
        tts: this.ttsIntegration.getStatus()
      }
    };
  }

  /**
   * Get session history
   */
  getHistory(sessionId?: string): AutomationEvent[] {
    const id = sessionId || this.getMainSessionId();
    const session = this.sessions.get(id);
    return session ? [...session.history] : [];
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<AutomationConfig>): void {
    this.config = { ...this.config, ...newConfig };
    console.log('[UI-Automation-Pipeline] Configuration updated');
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    console.log('[UI-Automation-Pipeline] Cleaning up pipeline...');

    // Cleanup integrations
    if (this.sttIntegration) {
      this.sttIntegration.cleanup();
    }
    
    if (this.rpaIntegration) {
      this.rpaIntegration.cleanup();
    }
    
    if (this.ttsIntegration) {
      this.ttsIntegration.cleanup();
    }
    
    // Disconnect from cloud
    if (this.cloudConnection.isConnected()) {
      await this.cloudConnection.disconnect();
    }
    
    // Clear sessions
    this.sessions.clear();
  }
}

export default UIAutomationPipeline;