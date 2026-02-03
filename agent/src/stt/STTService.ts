/**
 * Speech-to-Text Service
 * Converts audio chunks to text and generates text_input RPA steps
 */

import { randomUUID } from 'crypto';
import { validationService } from '../../contracts/service';

interface AudioChunk {
  chunk_id: string;
  sequence_number: number;
  audio_data: string; // Base64 encoded
  format: {
    encoding: string;
    sample_rate: number;
    channels: number;
  };
  is_final: boolean;
  duration_ms: number;
}

interface STTResult {
  text: string;
  confidence: number;
  is_final: boolean;
  alternatives?: Array<{
    text: string;
    confidence: number;
  }>;
}

interface TextInputStep {
  id: string;
  action: 'fill';
  selector: string;
  value: string;
  timeout_ms?: number;
  metadata?: any;
}

export class STTService {
  private audioBuffer: Map<number, AudioChunk> = new Map();
  private currentSequence = 0;
  private partialText = '';
  private isProcessing = false;
  private defaultInputSelector = 'input[type="text"], textarea, [contenteditable="true"]';

  constructor(
    private onTextInputGenerated?: (step: TextInputStep) => void,
    private onPartialTranscript?: (text: string) => void,
    private onFinalTranscript?: (text: string) => void
  ) {}

  /**
   * Process incoming audio chunk
   */
  async processAudioChunk(audioChunk: AudioChunk): Promise<void> {
    if (this.isProcessing) {
      console.log('[STT] Skipping chunk - already processing');
      return;
    }

    // Store chunk
    this.audioBuffer.set(audioChunk.sequence_number, audioChunk);
    this.currentSequence = Math.max(this.currentSequence, audioChunk.sequence_number);

    // If this is final chunk, process all buffered audio
    if (audioChunk.is_final) {
      await this.processFinalAudio();
    } else {
      // Process partial transcript
      await this.processPartialAudio();
    }
  }

  /**
   * Process partial audio for real-time feedback
   */
  private async processPartialAudio(): Promise<void> {
    try {
      const partialTranscript = await this.transcribeAudio(false);
      
      if (partialTranscript && partialTranscript.text !== this.partialText) {
        this.partialText = partialTranscript.text;
        console.log(`[STT] Partial: "${this.partialText}"`);
        
        if (this.onPartialTranscript) {
          this.onPartialTranscript(this.partialText);
        }
      }
    } catch (error) {
      console.error('[STT] Partial transcription error:', error);
    }
  }

  /**
   * Process final audio chunk and generate text input step
   */
  private async processFinalAudio(): Promise<void> {
    this.isProcessing = true;
    
    try {
      const finalTranscript = await this.transcribeAudio(true);
      
      if (!finalTranscript || !finalTranscript.text.trim()) {
        console.log('[STT] No speech detected in final audio');
        return;
      }

      const cleanText = this.cleanTranscript(finalTranscript.text);
      console.log(`[STT] Final: "${cleanText}" (confidence: ${finalTranscript.confidence})`);

      // Notify final transcript
      if (this.onFinalTranscript) {
        this.onFinalTranscript(cleanText);
      }

      // Generate text input RPA step
      const textInputStep = this.generateTextInputStep(cleanText);
      
      if (textInputStep) {
        console.log(`[STT] Generated text input step:`, textInputStep);
        
        if (this.onTextInputGenerated) {
          this.onTextInputGenerated(textInputStep);
        }
      }

      // Reset state
      this.reset();

    } catch (error) {
      console.error('[STT] Final transcription error:', error);
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Transcribe audio (mock implementation)
   * In real implementation, this would use actual STT service
   */
  private async transcribeAudio(isFinal: boolean): Promise<STTResult | null> {
    // Mock STT implementation - in reality this would call Deepgram, Whisper, etc.
    const audioChunks = Array.from(this.audioBuffer.values())
      .sort((a, b) => a.sequence_number - b.sequence_number);

    if (audioChunks.length === 0) {
      return null;
    }

    // Simulate processing time
    await new Promise(resolve => setTimeout(resolve, 100));

    // Mock transcription based on audio characteristics
    const totalDuration = audioChunks.reduce((sum, chunk) => sum + chunk.duration_ms, 0);
    const mockText = this.generateMockText(totalDuration, isFinal);
    
    return {
      text: mockText,
      confidence: isFinal ? 0.95 : 0.75,
      is_final: isFinal,
      alternatives: isFinal ? [
        { text: mockText, confidence: 0.95 },
        { text: this.alternativeMockText(mockText), confidence: 0.85 }
      ] : undefined
    };
  }

  /**
   * Generate mock text for demonstration
   */
  private generateMockText(durationMs: number, isFinal: boolean): string {
    const baseTexts = [
      'hello world',
      'test input',
      'search query',
      'user name',
      'email address',
      'password field',
      'form data',
      'search term',
      'login information',
      'user input'
    ];

    // Simulate progressive transcription
    if (this.partialText && !isFinal) {
      const extensions = ['ing', 'ed', 's', 'ing please', 'ication', 'formation'];
      const extension = extensions[Math.floor(Math.random() * extensions.length)];
      return this.partialText + extension;
    }

    const baseText = baseTexts[Math.floor(Math.random() * baseTexts.length)];
    return isFinal ? baseText : baseText.substring(0, Math.min(baseText.length, durationMs / 100));
  }

  /**
   * Generate alternative mock text
   */
  private alternativeMockText(original: string): string {
    const alternatives: { [key: string]: string } = {
      'hello world': 'help world',
      'test input': 'test in put',
      'search query': 'search very',
      'user name': 'user name',
      'email address': 'email dresses',
      'password field': 'password field',
      'form data': 'form data',
      'search term': 'search term',
      'login information': 'login information',
      'user input': 'user in put'
    };
    
    return alternatives[original] || original;
  }

  /**
   * Clean transcript text
   */
  private cleanTranscript(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s@.-]/gi, '') // Remove special chars except email chars
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
  }

  /**
   * Generate text input RPA step
   */
  private generateTextInputStep(text: string): TextInputStep | null {
    if (!text || text.length < 2) {
      return null;
    }

    // Determine if this looks like specific input type
    let selector = this.defaultInputSelector;
    
    if (text.includes('@') && text.includes('.')) {
      selector = 'input[type="email"]';
    } else if (text.length > 20 || /\d/.test(text)) {
      selector = 'input[type="password"], input[type="text"]';
    }

    return {
      id: randomUUID(),
      action: 'fill',
      selector,
      value: text,
      timeout_ms: 5000,
      metadata: {
        source: 'stt',
        confidence: 0.95,
        timestamp: new Date().toISOString(),
        original_text: text
      }
    };
  }

  /**
   * Reset internal state
   */
  private reset(): void {
    this.audioBuffer.clear();
    this.currentSequence = 0;
    this.partialText = '';
    this.isProcessing = false;
  }

  /**
   * Get current processing status
   */
  getStatus(): {
    is_processing: boolean;
    buffered_chunks: number;
    partial_text: string;
    current_sequence: number;
  } {
    return {
      is_processing: this.isProcessing,
      buffered_chunks: this.audioBuffer.size,
      partial_text: this.partialText,
      current_sequence: this.currentSequence
    };
  }

  /**
   * Handle audio chunk from WebSocket message
   */
  handleAudioChunkMessage(message: any): void {
    try {
      // Validate audio chunk using contract
      const validation = validationService.validateRealtimeMessage(message);
      if (!validation.valid || message.message_type !== 'audio_chunk') {
        console.error('[STT] Invalid audio chunk message:', validation.errors);
        return;
      }

      const audioChunk = message.payload as AudioChunk;
      console.log(`[STT] Processing audio chunk ${audioChunk.sequence_number} (final: ${audioChunk.is_final})`);
      
      this.processAudioChunk(audioChunk);

    } catch (error) {
      console.error('[STT] Error handling audio chunk:', error);
    }
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    console.log('[STT] Cleaning up service...');
    this.reset();
  }
}

export default STTService;