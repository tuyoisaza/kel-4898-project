/**
 * Text-to-Speech Service
 * Converts text to audio for agent speech output with interruptible playback
 */

interface TTSRequest {
  text: string;
  voice?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  language?: string;
  interruptible?: boolean;
}

interface TTSResult {
  success: boolean;
  audio_data?: string; // Base64 encoded audio
  duration_ms?: number;
  error?: string;
  metadata?: {
    provider: string;
    voice: string;
    text: string;
    timestamp: string;
  };
}

export class TTSService {
  private isSpeaking = false;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private isInterruptible = true;
  private speechQueue: TTSRequest[] = [];
  private isProcessingQueue = false;

  constructor(
    private onSpeechStarted?: (text: string) => void,
    private onSpeechCompleted?: (text: string, duration: number) => void,
    private onSpeechInterrupted?: (text: string) => void
  ) {
    this.initializeSpeechSynthesis();
  }

  /**
   * Initialize browser speech synthesis
   */
  private initializeSpeechSynthesis(): void {
    if (!('speechSynthesis' in window)) {
      console.warn('[TTS] Speech synthesis not supported in this browser');
      return;
    }

    // Listen for speech synthesis events
    speechSynthesis.onvoiceschanged = () => {
      console.log(`[TTS] Available voices: ${speechSynthesis.getVoices().length}`);
    };

    console.log('[TTS] Speech synthesis initialized');
  }

  /**
   * Convert text to speech and play audio
   */
  async speak(request: TTSRequest): Promise<TTSResult> {
    console.log(`[TTS] Speaking: "${request.text.substring(0, 50)}${request.text.length > 50 ? '...' : ''}"`);

    try {
      // Validate request
      const validation = this.validateTTSRequest(request);
      if (!validation.valid) {
        throw new Error(`Invalid TTS request: ${validation.errors.join(', ')}`);
      }

      // If currently speaking and interruptible, stop current speech
      if (this.isSpeaking && request.interruptible && this.isInterruptible) {
        this.interrupt();
      }

      // Add to queue or speak immediately
      if (this.isSpeaking && !request.interruptible) {
        this.speechQueue.push(request);
        console.log(`[TTS] Added to queue (${this.speechQueue.length} items)`);
        return { success: true, metadata: this.createMetadata(request) };
      }

      // Speak immediately
      return await this.performSpeech(request);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[TTS] Speech failed:', errorMessage);
      
      return {
        success: false,
        error: errorMessage,
        metadata: this.createMetadata(request)
      };
    }
  }

  /**
   * Perform actual speech synthesis
   */
  private async performSpeech(request: TTSRequest): Promise<TTSResult> {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) {
        resolve({
          success: false,
          error: 'Speech synthesis not supported',
          metadata: this.createMetadata(request)
        });
        return;
      }

      const startTime = Date.now();
      this.isSpeaking = true;

      // Create utterance
      const utterance = new SpeechSynthesisUtterance(request.text);
      this.currentUtterance = utterance;

      // Configure utterance
      if (request.voice) {
        const voice = this.findVoice(request.voice);
        if (voice) {
          utterance.voice = voice;
        }
      }

      utterance.rate = request.rate || 1.0;
      utterance.pitch = request.pitch || 1.0;
      utterance.volume = request.volume || 1.0;
      utterance.lang = request.language || 'en-US';

      // Set up event handlers
      utterance.onstart = () => {
        console.log(`[TTS] Speech started: "${request.text.substring(0, 30)}..."`);
        if (this.onSpeechStarted) {
          this.onSpeechStarted(request.text);
        }
      };

      utterance.onend = () => {
        const duration = Date.now() - startTime;
        this.isSpeaking = false;
        this.currentUtterance = null;
        
        console.log(`[TTS] Speech completed (${duration}ms)`);
        
        if (this.onSpeechCompleted) {
          this.onSpeechCompleted(request.text, duration);
        }

        // Process queue
        this.processQueue();

        resolve({
          success: true,
          duration_ms: duration,
          metadata: this.createMetadata(request)
        });
      };

      utterance.onerror = (event) => {
        this.isSpeaking = false;
        this.currentUtterance = null;
        
        console.error('[TTS] Speech error:', event);
        
        this.processQueue();

        resolve({
          success: false,
          error: `Speech synthesis error: ${event.error}`,
          metadata: this.createMetadata(request)
        });
      };

      // Start speaking
      speechSynthesis.speak(utterance);
    });
  }

  /**
   * Validate TTS request
   */
  private validateTTSRequest(request: TTSRequest): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!request.text || typeof request.text !== 'string') {
      errors.push('Text is required and must be a string');
    }

    if (request.text.length > 10000) {
      errors.push('Text too long (max 10000 characters)');
    }

    if (request.rate !== undefined && (request.rate < 0.1 || request.rate > 10)) {
      errors.push('Rate must be between 0.1 and 10');
    }

    if (request.pitch !== undefined && (request.pitch < 0 || request.pitch > 2)) {
      errors.push('Pitch must be between 0 and 2');
    }

    if (request.volume !== undefined && (request.volume < 0 || request.volume > 1)) {
      errors.push('Volume must be between 0 and 1');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Find voice by name or language
   */
  private findVoice(identifier: string): SpeechSynthesisVoice | null {
    const voices = speechSynthesis.getVoices();
    
    // Try exact match
    let voice = voices.find(v => v.name === identifier);
    if (voice) return voice;

    // Try language match
    voice = voices.find(v => v.lang === identifier);
    if (voice) return voice;

    // Try partial match
    voice = voices.find(v => v.name.toLowerCase().includes(identifier.toLowerCase()));
    if (voice) return voice;

    // Try language partial match
    voice = voices.find(v => v.lang.toLowerCase().startsWith(identifier.toLowerCase()));
    if (voice) return voice;

    return null;
  }

  /**
   * Create metadata for result
   */
  private createMetadata(request: TTSRequest): any {
    return {
      provider: 'browser-speech-synthesis',
      voice: request.voice || 'default',
      text: request.text,
      timestamp: new Date().toISOString(),
      language: request.language || 'en-US',
      rate: request.rate || 1.0,
      pitch: request.pitch || 1.0,
      volume: request.volume || 1.0
    };
  }

  /**
   * Interrupt current speech
   */
  interrupt(): void {
    if (this.isSpeaking && this.currentUtterance) {
      console.log('[TTS] Interrupting speech');
      
      const text = this.currentUtterance.text;
      speechSynthesis.cancel();
      
      this.isSpeaking = false;
      this.currentUtterance = null;
      
      if (this.onSpeechInterrupted) {
        this.onSpeechInterrupted(text);
      }
    }
  }

  /**
   * Stop all speech and clear queue
   */
  stop(): void {
    console.log('[TTS] Stopping all speech');
    
    speechSynthesis.cancel();
    this.isSpeaking = false;
    this.currentUtterance = null;
    this.speechQueue = [];
  }

  /**
   * Process speech queue
   */
  private async processQueue(): Promise<void> {
    if (this.isProcessingQueue || this.speechQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;

    while (this.speechQueue.length > 0 && !this.isSpeaking) {
      const request = this.speechQueue.shift();
      if (request) {
        await this.performSpeech(request);
      }
    }

    this.isProcessingQueue = false;
  }

  /**
   * Set interruptible mode
   */
  setInterruptible(interruptible: boolean): void {
    this.isInterruptible = interruptible;
    console.log(`[TTS] Interruptible mode: ${interruptible}`);
  }

  /**
   * Get available voices
   */
  getAvailableVoices(): Array<{ name: string; lang: string; local: boolean }> {
    return speechSynthesis.getVoices().map(voice => ({
      name: voice.name,
      lang: voice.lang,
      local: voice.local
    }));
  }

  /**
   * Get current status
   */
  getStatus(): {
    is_speaking: boolean;
    queue_length: number;
    interruptible: boolean;
    current_text?: string;
    available_voices: number;
  } {
    return {
      is_speaking: this.isSpeaking,
      queue_length: this.speechQueue.length,
      interruptible: this.isInterruptible,
      current_text: this.currentUtterance?.text,
      available_voices: speechSynthesis.getVoices().length
    };
  }

  /**
   * Handle TTS request from cloud message
   */
  handleTTSRequestMessage(message: any): Promise<TTSResult> | null {
    try {
      // Validate message structure
      if (!message.payload || message.message_type !== 'brain_command') {
        console.error('[TTS] Invalid TTS request message');
        return null;
      }

      const { payload } = message;
      if (payload.command !== 'tts_speak') {
        console.error('[TTS] Not a TTS speak command');
        return null;
      }

      const ttsRequest: TTSRequest = {
        text: payload.text,
        voice: payload.voice,
        rate: payload.rate,
        pitch: payload.pitch,
        volume: payload.volume,
        language: payload.language,
        interruptible: payload.interruptible !== false // Default to true
      };

      console.log(`[TTS] Received TTS request from cloud: "${ttsRequest.text.substring(0, 30)}..."`);
      return this.speak(ttsRequest);

    } catch (error) {
      console.error('[TTS] Error handling TTS request message:', error);
      return null;
    }
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    console.log('[TTS] Cleaning up TTS service...');
    this.stop();
  }
}

export default TTSService;