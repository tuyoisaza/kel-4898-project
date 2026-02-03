/**
 * TTS Integration with Cloud Connection
 * Bridges TTS service with Agent-Cloud connection for cloud-driven speech
 */

import { CloudConnection } from '../connection/CloudConnection';
import { TTSService } from './TTSService';
import { randomUUID } from 'crypto';

export class TTSCloudIntegration {
  private ttsService: TTSService;
  private isInitialized = false;
  private speechHistory: Array<{
    text: string;
    timestamp: string;
    duration_ms?: number;
    success: boolean;
  }> = [];

  constructor(
    private cloudConnection: CloudConnection,
    private onSpeechCompleted?: (text: string, duration: number) => void
  ) {
    this.ttsService = new TTSService(
      this.handleSpeechStarted.bind(this),
      this.handleSpeechCompleted.bind(this),
      this.handleSpeechInterrupted.bind(this)
    );

    this.setupCloudConnectionHandlers();
  }

  /**
   * Initialize TTS integration
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    if (!this.cloudConnection.isConnected()) {
      throw new Error('Cloud connection must be established before TTS initialization');
    }

    // Get available voices and register with cloud
    const availableVoices = this.ttsService.getAvailableVoices();

    // Register TTS capabilities with cloud
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'tts_initialized',
        capabilities: [
          'text_to_speech',
          'interruptible_playback',
          'voice_selection',
          'speech_queuing'
        ],
        available_voices: availableVoices,
        supported_languages: [...new Set(availableVoices.map(v => v.lang))],
        timestamp: new Date().toISOString()
      }
    });

    this.isInitialized = true;
    console.log(`[TTS-Integration] TTS service initialized with ${availableVoices.length} voices`);
  }

  /**
   * Setup cloud connection message handlers
   */
  private setupCloudConnectionHandlers(): void {
    // Override cloud connection message handler to process TTS commands
    const originalMessageHandler = this.cloudConnection['onMessage'];
    
    this.cloudConnection['onMessage'] = (message: any) => {
      // Handle TTS commands
      if (message.message_type === 'brain_command') {
        this.handleTTSCommand(message);
      }

      // Call original handler for other messages
      if (originalMessageHandler) {
        originalMessageHandler(message);
      }
    };
  }

  /**
   * Handle TTS-specific commands from cloud
   */
  private handleTTSCommand(message: any): void {
    const { payload } = message;
    
    switch (payload?.command) {
      case 'tts_speak':
        this.speakFromCloud(payload);
        break;
      
      case 'tts_interrupt':
        this.interruptSpeech();
        break;
      
      case 'tts_stop':
        this.stopSpeech();
        break;
      
      case 'tts_set_interruptible':
        this.setInterruptible(payload.interruptible !== false);
        break;
      
      case 'tts_get_voices':
        this.sendVoices();
        break;
      
      case 'tts_get_status':
        this.sendStatus();
        break;
      
      default:
        // Not a TTS command, ignore
        break;
    }
  }

  /**
   * Handle speak command from cloud
   */
  private async speakFromCloud(payload: any): Promise<void> {
    try {
      console.log(`[TTS-Integration] Speaking from cloud: "${payload.text.substring(0, 50)}${payload.text.length > 50 ? '...' : ''}"`);
      
      const result = await this.ttsService.speak({
        text: payload.text,
        voice: payload.voice,
        rate: payload.rate,
        pitch: payload.pitch,
        volume: payload.volume,
        language: payload.language,
        interruptible: payload.interruptible !== false
      });
      
      // Send result back to cloud
      this.cloudConnection.sendMessage({
        message_type: 'brain_event',
        payload: {
          type: 'tts_completed',
          result: result,
          timestamp: new Date().toISOString()
        }
      });

      // Add to history
      this.speechHistory.push({
        text: payload.text,
        timestamp: new Date().toISOString(),
        duration_ms: result.duration_ms,
        success: result.success
      });

    } catch (error) {
      console.error('[TTS-Integration] Error speaking from cloud:', error);
      
      // Send error result to cloud
      this.cloudConnection.sendMessage({
        message_type: 'brain_event',
        payload: {
          type: 'tts_failed',
          text: payload.text,
          error: error instanceof Error ? error.message : 'Unknown error',
          timestamp: new Date().toISOString()
        }
      });
    }
  }

  /**
   * Handle speech started callback
   */
  private handleSpeechStarted(text: string): void {
    console.log(`[TTS-Integration] Speech started: "${text.substring(0, 30)}..."`);
    
    // Notify cloud about speech start
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'tts_started',
        text: text,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Handle speech completed callback
   */
  private handleSpeechCompleted(text: string, duration: number): void {
    console.log(`[TTS-Integration] Speech completed: "${text.substring(0, 30)}..." (${duration}ms)`);
    
    // Notify local handler if provided
    if (this.onSpeechCompleted) {
      this.onSpeechCompleted(text, duration);
    }
  }

  /**
   * Handle speech interrupted callback
   */
  private handleSpeechInterrupted(text: string): void {
    console.log(`[TTS-Integration] Speech interrupted: "${text.substring(0, 30)}..."`);
    
    // Notify cloud about interruption
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'tts_interrupted',
        text: text,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Interrupt current speech
   */
  private interruptSpeech(): void {
    console.log('[TTS-Integration] Interrupting speech');
    this.ttsService.interrupt();
  }

  /**
   * Stop all speech
   */
  private stopSpeech(): void {
    console.log('[TTS-Integration] Stopping all speech');
    this.ttsService.stop();
  }

  /**
   * Set interruptible mode
   */
  private setInterruptible(interruptible: boolean): void {
    console.log(`[TTS-Integration] Setting interruptible: ${interruptible}`);
    this.ttsService.setInterruptible(interruptible);
    
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'tts_interruptible_changed',
        interruptible: interruptible,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Send available voices to cloud
   */
  private sendVoices(): void {
    const voices = this.ttsService.getAvailableVoices();
    
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'tts_voices',
        voices: voices,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Send current status to cloud
   */
  private sendStatus(): void {
    const status = this.ttsService.getStatus();
    
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'tts_status',
        status: status,
        speech_history: this.speechHistory.slice(-10), // Last 10 speeches
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Speak text directly (for testing)
   */
  async speak(text: string, options: {
    voice?: string;
    rate?: number;
    pitch?: number;
    volume?: number;
    language?: string;
    interruptible?: boolean;
  } = {}): Promise<any> {
    return await this.ttsService.speak({
      text,
      ...options
    });
  }

  /**
   * Interrupt current speech directly
   */
  interrupt(): void {
    this.ttsService.interrupt();
  }

  /**
   * Stop all speech directly
   */
  stop(): void {
    this.ttsService.stop();
  }

  /**
   * Get integration status
   */
  getStatus(): {
    initialized: boolean;
    connected: boolean;
    tts_status: any;
    session_id?: string;
    speech_history_count: number;
  } {
    return {
      initialized: this.isInitialized,
      connected: this.cloudConnection.isConnected(),
      tts_status: this.ttsService.getStatus(),
      session_id: this.cloudConnection.getSession()?.session_id,
      speech_history_count: this.speechHistory.length
    };
  }

  /**
   * Get speech history
   */
  getSpeechHistory(): Array<{
    text: string;
    timestamp: string;
    duration_ms?: number;
    success: boolean;
  }> {
    return [...this.speechHistory];
  }

  /**
   * Clear speech history
   */
  clearHistory(): void {
    this.speechHistory = [];
    console.log('[TTS-Integration] Speech history cleared');
  }

  /**
   * Cleanup integration
   */
  cleanup(): void {
    console.log('[TTS-Integration] Cleaning up integration...');
    
    if (this.ttsService) {
      this.ttsService.cleanup();
    }
    
    this.isInitialized = false;
    this.speechHistory = [];
  }
}

export default TTSCloudIntegration;