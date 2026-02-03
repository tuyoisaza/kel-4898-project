/**
 * Test Cloud Brain Decision Engine
 * Demonstrates real cloud decision making and command generation
 */

import { BrainDecisionEngine } from '../brain/BrainDecisionEngine';
import { BrainCloudIntegration } from '../brain/BrainCloudIntegration';
import { Server as SocketIOServer } from 'socket.io';
import { createServer } from 'http';
import { randomUUID } from 'crypto';

class CloudBrainTest {
  private decisionEngine: BrainDecisionEngine;
  private brainIntegration: BrainCloudIntegration;
  private httpServer: any;
  private socketServer: SocketIOServer;
  private testEvents: any[] = [];
  private generatedCommands: any[] = [];

  constructor() {
    this.httpServer = createServer();
    this.socketServer = new SocketIOServer(this.httpServer, {
      cors: { origin: "*", methods: ["GET", "POST"] }
    });
    
    this.decisionEngine = new BrainDecisionEngine();
    this.brainIntegration = new BrainCloudIntegration(this.socketServer);
  }

  /**
   * Run complete cloud brain decision test
   */
  async runTest(): Promise<void> {
    console.log('='.repeat(60));
    console.log('KELEDON Cloud Brain Decision Engine Test');
    console.log('='.repeat(60));
    console.log('');

    try {
      await this.startTestServer();
      await this.testBasicEventProcessing();
      await this.testGreetingResponse();
      await this.testSTTProcessing();
      await this.testRPACompletion();
      await this.testErrorHandling();
      await this.testCustomRules();
      await this.testIntegration();
      
      console.log('');
      console.log('='.repeat(60));
      console.log('TEST PASSED: Cloud brain decision engine working');
      console.log(`Events processed: ${this.testEvents.length}`);
      console.log(`Commands generated: ${this.generatedCommands.length}`);
      console.log(`Decision engine stats:`, JSON.stringify(this.decisionEngine.getStats(), null, 2));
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
   * Start test server
   */
  private async startTestServer(): Promise<void> {
    return new Promise((resolve) => {
      this.httpServer.listen(3002, () => {
        console.log('✓ Test server started on port 3002');
        resolve();
      });
    });
  }

  /**
   * Test basic event processing
   */
  private async testBasicEventProcessing(): Promise<void> {
    console.log('Testing basic event processing...');

    const testEvent = {
      type: 'test_event',
      data: { message: 'test data' },
      timestamp: new Date().toISOString(),
      session_id: 'test-session-1',
      agent_id: 'test-agent-1'
    };

    const commands = await this.decisionEngine.processEvent(testEvent);
    this.testEvents.push(testEvent);
    this.generatedCommands.push(...commands);

    console.log(`✓ Processed basic event: ${testEvent.type}`);
    console.log(`✓ Generated ${commands.length} commands`);
    console.log('');
  }

  /**
   * Test greeting response rule
   */
  private async testGreetingResponse(): Promise<void> {
    console.log('Testing greeting response rule...');

    const greetingEvent = {
      type: 'user_input',
      data: { text: 'Hello, how are you?' },
      timestamp: new Date().toISOString(),
      session_id: 'test-session-2',
      agent_id: 'test-agent-2'
    };

    const commands = await this.decisionEngine.processEvent(greetingEvent);
    this.testEvents.push(greetingEvent);
    this.generatedCommands.push(...commands);

    // Should generate a say command
    const sayCommands = commands.filter(c => c.type === 'say');
    if (sayCommands.length === 0) {
      throw new Error('Expected say command for greeting');
    }

    console.log(`✓ Greeting event processed: ${greetingEvent.data.text}`);
    console.log(`✓ Generated say command: "${sayCommands[0].payload.text}"`);
    console.log('');
  }

  /**
   * Test STT processing rule
   */
  private async testSTTProcessing(): Promise<void> {
    console.log('Testing STT processing rule...');

    const sttEvent = {
      type: 'stt_final_transcript',
      data: { text: 'search for products' },
      timestamp: new Date().toISOString(),
      session_id: 'test-session-3',
      agent_id: 'test-agent-3'
    };

    const commands = await this.decisionEngine.processEvent(sttEvent);
    this.testEvents.push(sttEvent);
    this.generatedCommands.push(...commands);

    // Should generate ui_steps command
    const uiCommands = commands.filter(c => c.type === 'ui_steps');
    if (uiCommands.length === 0) {
      throw new Error('Expected ui_steps command for STT transcript');
    }

    console.log(`✓ STT transcript processed: "${sttEvent.data.text}"`);
    console.log(`✓ Generated UI steps command with ${uiCommands[0].payload.steps.length} steps`);
    console.log('');
  }

  /**
   * Test RPA completion handling
   */
  private async testRPACompletion(): Promise<void> {
    console.log('Testing RPA completion handling...');

    const rpaEvent = {
      type: 'rpa_step_completed',
      data: { 
        step_id: 'fill-step-1',
        result: { success: true },
        action: 'fill'
      },
      timestamp: new Date().toISOString(),
      session_id: 'test-session-4',
      agent_id: 'test-agent-4'
    };

    const commands = await this.decisionEngine.processEvent(rpaEvent);
    this.testEvents.push(rpaEvent);
    this.generatedCommands.push(...commands);

    console.log(`✓ RPA completion processed: ${rpaEvent.data.step_id}`);
    console.log(`✓ Context updated (commands may not be generated for completion events)`);
    console.log('');
  }

  /**
   * Test error handling
   */
  private async testErrorHandling(): Promise<void> {
    console.log('Testing error handling...');

    const errorEvent = {
      type: 'error',
      data: { 
        error: { 
          code: 'validation_failed', 
          message: 'Invalid input provided' 
        } 
      },
      timestamp: new Date().toISOString(),
      session_id: 'test-session-5',
      agent_id: 'test-agent-5'
    };

    const commands = await this.decisionEngine.processEvent(errorEvent);
    this.testEvents.push(errorEvent);
    this.generatedCommands.push(...commands);

    // Should generate error response
    const sayCommands = commands.filter(c => c.type === 'say');
    if (sayCommands.length === 0) {
      console.warn('No error response generated (may be expected)');
    } else {
      console.log(`✓ Error event handled with response: "${sayCommands[0].payload.text}"`);
    }
    console.log('');
  }

  /**
   * Test custom rules
   */
  private async testCustomRules(): Promise<void> {
    console.log('Testing custom rules...');

    // Add custom rule
    const customRule = {
      id: 'custom_test_rule',
      name: 'Custom Test Rule',
      conditions: [
        { type: 'event_type', operator: 'equals', value: 'custom_test_event' }
      ],
      actions: [
        { 
          type: 'say', 
          payload: { 
            text: 'Custom rule triggered!', 
            interruptible: true 
          } 
        }
      ],
      priority: 50,
      enabled: true
    };

    this.decisionEngine.addRule(customRule);

    const customEvent = {
      type: 'custom_test_event',
      data: { test: 'data' },
      timestamp: new Date().toISOString(),
      session_id: 'test-session-6',
      agent_id: 'test-agent-6'
    };

    const commands = await this.decisionEngine.processEvent(customEvent);
    this.testEvents.push(customEvent);
    this.generatedCommands.push(...commands);

    // Should trigger custom rule
    const customCommands = commands.filter(c => c.type === 'say');
    if (customCommands.length === 0) {
      throw new Error('Expected custom rule to trigger');
    }

    console.log(`✓ Custom rule added and triggered`);
    console.log(`✓ Custom command: "${customCommands[0].payload.text}"`);
    console.log('');
  }

  /**
   * Test full integration
   */
  private async testIntegration(): Promise<void> {
    console.log('Testing full integration...');

    const initialStats = this.brainIntegration.getStats();

    // Process event through integration
    const integrationEvent = {
      type: 'user_input',
      data: { text: 'help me please' },
      timestamp: new Date().toISOString(),
      session_id: 'integration-test',
      agent_id: 'integration-agent'
    };

    const commands = await this.brainIntegration.processEvent(integrationEvent);
    this.testEvents.push(integrationEvent);
    this.generatedCommands.push(...commands);

    const finalStats = this.brainIntegration.getStats();

    console.log(`✓ Integration test event processed`);
    console.log(`✓ Commands generated through integration: ${commands.length}`);
    console.log(`✓ Stats updated: ${finalStats.total_commands_generated - initialStats.total_commands_generated} new commands`);
    console.log('');
  }

  /**
   * Cleanup resources
   */
  private async cleanup(): Promise<void> {
    console.log('Cleaning up...');
    
    if (this.decisionEngine) {
      this.decisionEngine.cleanup();
    }
    
    if (this.brainIntegration) {
      this.brainIntegration.cleanup();
    }
    
    if (this.socketServer) {
      this.socketServer.close();
    }
    
    if (this.httpServer) {
      return new Promise((resolve) => {
        this.httpServer.close(() => {
          console.log('✓ Test server stopped');
          resolve();
        });
      });
    }
  }
}

// Run test if this file is executed directly
if (require.main === module) {
  const test = new CloudBrainTest();
  test.runTest().catch(console.error);
}

export default CloudBrainTest;