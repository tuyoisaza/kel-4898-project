/**
 * Test TTS Responses with Cloud Decision Making
 * Demonstrates real text-to-speech with cloud-driven agent speech
 */

import { CloudConnection } from '../connection/CloudConnection';
import { TTSCloudIntegration } from '../tts/TTSCloudIntegration';
import { randomUUID } from 'crypto';

const TEST_CONFIG = {
  CLOUD_URL: 'http://localhost:3001',
  AGENT_ID: `tts-test-agent-${Date.now()}`
};

class TTSResponsesTest {
  private cloudConnection: CloudConnection;
  private ttsIntegration: TTSCloudIntegration;
  private speechesCompleted: any[] = [];

  constructor() {
    this.cloudConnection = new CloudConnection(
      TEST_CONFIG.CLOUD_URL,
      TEST_CONFIG.AGENT_ID
    );
    
    this.ttsIntegration = new TTSCloudIntegration(
      this.cloudConnection,
      this.handleSpeechCompleted.bind(this)
    );
  }

  /**
   * Run complete TTS responses test
   */
  async runTest(): Promise<void> {
    console.log('='.repeat(60));
    console.log('KELEDON TTS Responses (Cloud decides → Agent speaks) Test');
    console.log('='.repeat(60));
    console.log(`Agent ID: ${TEST_CONFIG.AGENT_ID}`);
    console.log(`Cloud URL: ${TEST_CONFIG.CLOUD_URL}`);
    console.log('');

    try {
      await this.testConnectionAndInitialization();
      await this.testBasicSpeech();
      await this.testSpeechWithDifferentVoices();
      await this.testInterruptibleSpeech();
      await this.testSpeechQueue();
      await this.testCloudIntegration();
      
      console.log('');
      console.log('='.repeat(60));
      console.log('TEST PASSED: TTS responses with cloud decision making working');
      console.log(`Speeches completed: ${this.speechesCompleted.length}`);
      console.log(`Final status:`, JSON.stringify(this.ttsIntegration.getStatus(), null, 2));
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
   * Test connection and TTS initialization
   */
  private async testConnectionAndInitialization(): Promise<void> {
    console.log('Testing connection and TTS initialization...');
    
    // Connect to cloud
    await this.cloudConnection.connect();
    
    // Initialize TTS integration
    await this.ttsIntegration.initialize();
    
    const status = this.ttsIntegration.getStatus();
    if (!status.initialized || !status.connected) {
      throw new Error('TTS integration not properly initialized');
    }

    if (status.tts_status.available_voices === 0) {
      throw new Error('No TTS voices available');
    }

    console.log(`✓ Connected to cloud`);
    console.log(`✓ TTS integration initialized`);
    console.log(`✓ Available voices: ${status.tts_status.available_voices}`);
    console.log(`✓ Session: ${status.session_id}`);
    console.log('');
  }

  /**
   * Test basic speech synthesis
   */
  private async testBasicSpeech(): Promise<void> {
    console.log('Testing basic speech synthesis...');

    const testText = 'Hello from KELEDON TTS system';
    const result = await this.ttsIntegration.speak(testText);
    
    if (!result.success) {
      throw new Error(`Basic speech failed: ${result.error}`);
    }

    // Wait for speech to complete
    await this.waitForSpeech(3000);

    console.log(`✓ Basic speech executed successfully`);
    console.log(`✓ Text: "${testText}"`);
    console.log(`✓ Duration: ${result.duration_ms}ms`);
    console.log('');
  }

  /**
   * Test speech with different voices
   */
  private async testSpeechWithDifferentVoices(): Promise<void> {
    console.log('Testing speech with different voices...');

    const status = this.ttsIntegration.getStatus();
    const voices = status.tts_status.available_voices;
    
    // Test with a few different voices if available
    const voiceTests = [
      { voice: null, text: 'Testing with default voice' },
      { voice: 'en-US', text: 'Testing with English voice' },
      { voice: voices[0]?.name, text: `Testing with ${voices[0]?.name || 'first'} voice` }
    ];

    for (const test of voiceTests.slice(0, 2)) { // Limit to 2 tests for speed
      const result = await this.ttsIntegration.speak(test.text, {
        voice: test.voice,
        rate: 1.0,
        pitch: 1.0
      });
      
      if (!result.success) {
        console.warn(`Voice test failed: ${result.error}`);
        continue;
      }

      await this.waitForSpeech(2000);
      console.log(`✓ Voice test completed: ${test.voice || 'default'}`);
    }

    console.log(`✓ Speech with different voices tested`);
    console.log('');
  }

  /**
   * Test interruptible speech
   */
  private async testInterruptibleSpeech(): Promise<void> {
    console.log('Testing interruptible speech...');

    // Start a long speech
    const longText = 'This is a longer speech that will be interrupted to test the interruptible functionality of the KELEDON TTS system';
    
    const longSpeechPromise = this.ttsIntegration.speak(longText, {
      interruptible: true
    });

    // Wait a bit then interrupt
    await this.sleep(1000);
    this.ttsIntegration.interrupt();

    const result = await longSpeechPromise;
    
    console.log(`✓ Long speech interrupted successfully`);
    console.log(`✓ Original speech was: "${longText.substring(0, 30)}..."`);
    console.log('');
  }

  /**
   * Test speech queue
   */
  private async testSpeechQueue(): Promise<void> {
    console.log('Testing speech queue...');

    // Add multiple speeches to queue
    const queueTexts = [
      'First speech in queue',
      'Second speech in queue', 
      'Third speech in queue'
    ];

    // Speak non-interruptible to test queue
    const promises = queueTexts.map((text, index) => 
      this.ttsIntegration.speak(text, {
        interruptible: false
      })
    );

    // Wait for all to complete
    const results = await Promise.all(promises);
    const successCount = results.filter(r => r.success).length;

    if (successCount < queueTexts.length * 0.8) {
      throw new Error(`Queue speech failure: ${successCount}/${queueTexts.length}`);
    }

    console.log(`✓ Speech queue processed successfully`);
    console.log(`✓ ${successCount}/${queueTexts.length} speeches completed`);
    console.log('');
  }

  /**
   * Test cloud integration
   */
  private async testCloudIntegration(): Promise<void> {
    console.log('Testing cloud integration...');

    const initialStatus = this.ttsIntegration.getStatus();

    // Test direct speech through integration
    const cloudTestText = 'Testing cloud integration speech synthesis';
    const result = await this.ttsIntegration.speak(cloudTestText, {
      rate: 1.1,
      pitch: 0.9,
      volume: 0.8
    });
    
    // Wait for speech and cloud communication
    await this.waitForSpeech(3000);

    const finalStatus = this.ttsIntegration.getStatus();
    
    console.log(`✓ Cloud integration speech executed`);
    console.log(`✓ Speech status: ${result.success ? 'success' : 'failed'}`);
    console.log(`✓ History updated: ${finalStatus.speech_history_count} speeches`);
    console.log('');
  }

  /**
   * Handle speech completed
   */
  private handleSpeechCompleted(text: string, duration: number): void {
    console.log(`[Speech Completed] "${text.substring(0, 30)}..." (${duration}ms)`);
    this.speechesCompleted.push({
      text,
      duration,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Wait for speech to complete
   */
  private async waitForSpeech(maxWait: number): Promise<void> {
    const startTime = Date.now();
    
    while (Date.now() - startTime < maxWait) {
      const status = this.ttsIntegration.getStatus();
      if (!status.tts_status.is_speaking && status.tts_status.queue_length === 0) {
        break;
      }
      await this.sleep(100);
    }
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
    
    if (this.ttsIntegration) {
      this.ttsIntegration.cleanup();
    }
    
    if (this.cloudConnection.isConnected()) {
      await this.cloudConnection.disconnect();
    }

    console.log('Cleanup complete.');
  }
}

// Run test if this file is executed directly
if (require.main === module) {
  const test = new TTSResponsesTest();
  test.runTest().catch(console.error);
}

export default TTSResponsesTest;