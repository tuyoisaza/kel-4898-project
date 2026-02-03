/**
 * STT Integration with Cloud Connection
 * Bridges STT service with Agent-Cloud WebSocket connection
 */

import { CloudConnection } from '../connection/CloudConnection';
import { STTService } from './STTService';
import { randomUUID } from 'crypto';

interface RPAStep {
  id: string;
  action: string;
  selector: string;
  value?: string;
  timeout_ms?: number;
  metadata?: any;
}

export class STTCloudIntegration {
  private sttService: STTService;
  private isInitialized = false;

  constructor(
    private cloudConnection: CloudConnection,
    private onRPAStepGenerated?: (step: RPAStep) => void
  ) {
    this.sttService = new STTService(
      this.handleTextInputGenerated.bind(this),
      this.handlePartialTranscript.bind(this),
      this.handleFinalTranscript.bind(this)
    );

    this.setupCloudConnectionHandlers();
  }

  /**
   * Initialize STT integration
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    if (!this.cloudConnection.isConnected()) {
      throw new Error('Cloud connection must be established before STT initialization');
    }

    // Register STT capabilities with cloud
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'stt_initialized',
        capabilities: ['audio_processing', 'text_input_generation', 'realtime_transcription'],
        timestamp: new Date().toISOString()
      }
    });

    this.isInitialized = true;
    console.log('[STT-Integration] STT service initialized and connected to cloud');
  }

  /**
   * Setup cloud connection message handlers
   */
  private setupCloudConnectionHandlers(): void {
    // Override cloud connection message handler to process audio chunks
    const originalMessageHandler = this.cloudConnection['onMessage'];
    
    this.cloudConnection['onMessage'] = (message: any) => {
      // Handle audio chunks
      if (message.message_type === 'audio_chunk') {
        this.sttService.handleAudioChunkMessage(message);
      }
      
      // Handle STT control commands
      if (message.message_type === 'brain_command') {
        this.handleSTTCommand(message);
      }

      // Call original handler for other messages
      if (originalMessageHandler) {
        originalMessageHandler(message);
      }
    };
  }

  /**
   * Handle STT-specific commands from cloud
   */
  private handleSTTCommand(message: any): void {
    const { payload } = message;
    
    switch (payload?.command) {
      case 'stt_start':
        this.startSTT();
        break;
      
      case 'stt_stop':
        this.stopSTT();
        break;
      
      case 'stt_reset':
        this.resetSTT();
        break;
      
      case 'stt_status':
        this.sendStatus();
        break;
      
      default:
        // Not an STT command, ignore
        break;
    }
  }

  /**
   * Handle generated text input step
   */
  private handleTextInputGenerated(step: any): void {
    console.log('[STT-Integration] Text input generated:', step);

    // Convert to RPA step format
    const rpaStep: RPAStep = {
      id: step.id,
      action: step.action,
      selector: step.selector,
      value: step.value,
      timeout_ms: step.timeout_ms,
      metadata: {
        ...step.metadata,
        generated_by: 'stt_integration',
        session_id: this.cloudConnection.getSession()?.session_id
      }
    };

    // Send RPA step to cloud for execution
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'rpa_step_generated',
        step: rpaStep,
        timestamp: new Date().toISOString()
      }
    });

    // Notify local handler if provided
    if (this.onRPAStepGenerated) {
      this.onRPAStepGenerated(rpaStep);
    }
  }

  /**
   * Handle partial transcript
   */
  private handlePartialTranscript(text: string): void {
    console.log(`[STT-Integration] Partial transcript: "${text}"`);

    // Send partial transcript to cloud for UI feedback
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'stt_partial_transcript',
        text,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Handle final transcript
   */
  private handleFinalTranscript(text: string): void {
    console.log(`[STT-Integration] Final transcript: "${text}"`);

    // Send final transcript to cloud
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'stt_final_transcript',
        text,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Start STT processing
   */
  private startSTT(): void {
    console.log('[STT-Integration] Starting STT processing');
    
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'stt_started',
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Stop STT processing
   */
  private stopSTT(): void {
    console.log('[STT-Integration] Stopping STT processing');
    
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'stt_stopped',
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Reset STT service
   */
  private resetSTT(): void {
    console.log('[STT-Integration] Resetting STT service');
    
    // Reset STT service internal state
    const status = this.sttService.getStatus();
    this.sttService.cleanup();
    
    // Reinitialize
    this.sttService = new STTService(
      this.handleTextInputGenerated.bind(this),
      this.handlePartialTranscript.bind(this),
      this.handleFinalTranscript.bind(this)
    );

    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'stt_reset',
        previous_status: status,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Send current status to cloud
   */
  private sendStatus(): void {
    const status = this.sttService.getStatus();
    
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'stt_status',
        status,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Process audio data directly (for testing)
   */
  async processAudioData(audioData: {
    chunk_id: string;
    sequence_number: number;
    audio_data: string;
    format: any;
    is_final: boolean;
    duration_ms: number;
  }): Promise<void> {
    await this.sttService.processAudioChunk(audioData);
  }

  /**
   * Get integration status
   */
  getStatus(): {
    initialized: boolean;
    connected: boolean;
    stt_status: any;
    session_id?: string;
  } {
    return {
      initialized: this.isInitialized,
      connected: this.cloudConnection.isConnected(),
      stt_status: this.sttService.getStatus(),
      session_id: this.cloudConnection.getSession()?.session_id
    };
  }

  /**
   * Cleanup integration
   */
  cleanup(): void {
    console.log('[STT-Integration] Cleaning up integration...');
    
    if (this.sttService) {
      this.sttService.cleanup();
    }
    
    this.isInitialized = false;
  }
}

export default STTCloudIntegration;