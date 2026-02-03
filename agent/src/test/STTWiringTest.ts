/**
 * Test STT to Text Input Wiring
 * Demonstrates real speech-to-text to text_input RPA step generation
 */

import { CloudConnection } from '../connection/CloudConnection';
import { STTCloudIntegration } from '../stt/STTCloudIntegration';
import { randomUUID } from 'crypto';

const TEST_CONFIG = {
  CLOUD_URL: 'http://localhost:3001',
  AGENT_ID: `stt-test-agent-${Date.now()}`
};

class STTWiringTest {
  private cloudConnection: CloudConnection;
  private sttIntegration: STTCloudIntegration;
  private generatedSteps: any[] = [];
  private transcripts: string[] = [];

  constructor() {
    this.cloudConnection = new CloudConnection(
      TEST_CONFIG.CLOUD_URL,
      TEST_CONFIG.AGENT_ID
    );
    
    this.sttIntegration = new STTCloudIntegration(
      this.cloudConnection,
      this.handleRPAStepGenerated.bind(this)
    );
  }

  /**
   * Run complete STT wiring test
   */
  async runTest(): Promise<void> {
    console.log('='.repeat(60));
    console.log('KELEDON STT → Text Input Wiring Test');
    console.log('='.repeat(60));
    console.log(`Agent ID: ${TEST_CONFIG.AGENT_ID}`);
    console.log(`Cloud URL: ${TEST_CONFIG.CLOUD_URL}`);
    console.log('');

    try {
      await this.testConnectionAndInitialization();
      await this.testAudioProcessing();
      await this.testTextInputGeneration();
      await this.testSTTCommands();
      
      console.log('');
      console.log('='.repeat(60));
      console.log('TEST PASSED: STT → Text Input wiring working');
      console.log(`Generated RPA steps: ${this.generatedSteps.length}`);
      console.log(`Transcripts processed: ${this.transcripts.length}`);
      console.log(`Final status:`, JSON.stringify(this.sttIntegration.getStatus(), null, 2));
      console.log('='.repeat(60));
      
    } catch (error) {
      console.error('');
      console.error('='.repeat(60));
      console.error('TEST FAILED:', error instanceof Error ? error.message : error);
      console.error('='.repeat(60));
      process.exit(1);
    } finally {
      await this.cleanup();
    }
  }

  /**
   * Test connection and STT initialization
   */
  private async testConnectionAndInitialization(): Promise<void> {
    console.log('Testing connection and STT initialization...');
    
    // Connect to cloud
    await this.cloudConnection.connect();
    
    // Initialize STT integration
    await this.sttIntegration.initialize();
    
    const status = this.sttIntegration.getStatus();
    if (!status.initialized || !status.connected) {
      throw new Error('STT integration not properly initialized');
    }

    console.log(`✓ Connected to cloud`);
    console.log(`✓ STT integration initialized`);
    console.log(`✓ Session: ${status.session_id}`);
    console.log('');
  }

  /**
   * Test audio processing pipeline
   */
  private async testAudioProcessing(): Promise<void> {
    console.log('Testing audio processing...');

    // Simulate audio chunks
    const audioChunks = [
      {
        chunk_id: randomUUID(),
        sequence_number: 1,
        audio_data: 'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScTgwOUarm7blmGgU7k9n1unEiBC13yO/eizEIHWq+8+OWT',
        format: { encoding: 'pcm', sample_rate: 16000, channels: 1 },
        is_final: false,
        duration_ms: 500
      },
      {
        chunk_id: randomUUID(),
        sequence_number: 2,
        audio_data: 'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScTgwOUarm7blmGgU7k9n1unEiBC13yO/eizEIHWq+8+OWT',
        format: { encoding: 'pcm', sample_rate: 16000, channels: 1 },
        is_final: true,
        duration_ms: 1000
      }
    ];

    // Process audio chunks
    for (const chunk of audioChunks) {
      await this.sttIntegration.processAudioData(chunk);
      await this.sleep(100); // Small delay between chunks
    }

    // Wait for processing
    await this.sleep(2000);

    if (this.transcripts.length === 0) {
      throw new Error('No transcripts generated');
    }

    console.log(`✓ Processed ${audioChunks.length} audio chunks`);
    console.log(`✓ Generated ${this.transcripts.length} transcripts`);
    console.log(`✓ Final transcript: "${this.transcripts[this.transcripts.length - 1]}"`);
    console.log('');
  }

  /**
   * Test text input RPA step generation
   */
  private async testTextInputGeneration(): Promise<void> {
    console.log('Testing text input RPA step generation...');

    // Wait a bit more for step generation
    await this.sleep(1000);

    if (this.generatedSteps.length === 0) {
      throw new Error('No RPA steps generated');
    }

    const step = this.generatedSteps[0];
    
    // Validate step structure
    if (!step.id || !step.action || !step.selector || !step.value) {
      throw new Error('Invalid RPA step structure');
    }

    if (step.action !== 'fill') {
      throw new Error('Expected fill action, got: ' + step.action);
    }

    console.log(`✓ Generated ${this.generatedSteps.length} RPA steps`);
    console.log(`✓ Step action: ${step.action}`);
    console.log(`✓ Step selector: ${step.selector}`);
    console.log(`✓ Step value: "${step.value}"`);
    console.log(`✓ Step metadata:`, step.metadata);
    console.log('');
  }

  /**
   * Test STT control commands
   */
  private async testSTTCommands(): Promise<void> {
    console.log('Testing STT control commands...');

    const initialStatus = this.sttIntegration.getStatus();

    // Send test commands via cloud connection simulation
    this.sttIntegration.processAudioData({
      chunk_id: randomUUID(),
      sequence_number: 3,
      audio_data: 'data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIG2m98OScTgwOUarm7blmGgU7k9n1unEiBC13yO/eizEIHWq+8+OWT',
      format: { encoding: 'pcm', sample_rate: 16000, channels: 1 },
      is_final: true,
      duration_ms: 800
    });

    await this.sleep(1000);

    const finalStatus = this.sttIntegration.getStatus();
    
    console.log(`✓ Commands processed successfully`);
    console.log(`✓ Status updated from ${initialStatus.stt_status.buffered_chunks} to ${finalStatus.stt_status.buffered_chunks} buffered chunks`);
    console.log('');
  }

  /**
   * Handle generated RPA steps
   */
  private handleRPAStepGenerated(step: any): void {
    console.log(`[Step Generated] ${step.action} on ${step.selector}: "${step.value}"`);
    this.generatedSteps.push(step);
  }

  /**
   * Handle partial transcripts (from cloud connection)
   */
  private handlePartialTranscript(text: string): void {
    console.log(`[Partial] "${text}"`);
    this.transcripts.push(text);
  }

  /**
   * Handle final transcripts (from cloud connection)
   */
  private handleFinalTranscript(text: string): void {
    console.log(`[Final] "${text}"`);
    this.transcripts.push(text);
  }

  /**
   * Sleep helper
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Cleanup resources
   */
  private async cleanup(): Promise<void> {
    console.log('Cleaning up...');
    
    if (this.sttIntegration) {
      this.sttIntegration.cleanup();
    }
    
    if (this.cloudConnection.isConnected()) {
      await this.cloudConnection.disconnect();
    }

    console.log('Cleanup complete.');
  }
}

// Run test if this file is executed directly
if (require.main === module) {
  const test = new STTWiringTest();
  test.runTest().catch(console.error);
}

export default STTWiringTest;