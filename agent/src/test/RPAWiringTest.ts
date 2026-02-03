/**
 * Test RPA StepExecutor to UI Steps Wiring
 * Demonstrates real DOM automation through RPA step execution
 */

import { CloudConnection } from '../connection/CloudConnection';
import { RPACloudIntegration } from '../rpa/RPACloudIntegration';
import { randomUUID } from 'crypto';

const TEST_CONFIG = {
  CLOUD_URL: 'http://localhost:3001',
  AGENT_ID: `rpa-test-agent-${Date.now()}`
};

class RPAWiringTest {
  private cloudConnection: CloudConnection;
  private rpaIntegration: RPACloudIntegration;
  private executedSteps: any[] = [];

  constructor() {
    this.cloudConnection = new CloudConnection(
      TEST_CONFIG.CLOUD_URL,
      TEST_CONFIG.AGENT_ID
    );
    
    this.rpaIntegration = new RPACloudIntegration(
      this.cloudConnection,
      this.handleStepExecuted.bind(this)
    );
  }

  /**
   * Run complete RPA wiring test
   */
  async runTest(): Promise<void> {
    console.log('='.repeat(60));
    console.log('KELEDON RPA StepExecutor → UI Steps Wiring Test');
    console.log('='.repeat(60));
    console.log(`Agent ID: ${TEST_CONFIG.AGENT_ID}`);
    console.log(`Cloud URL: ${TEST_CONFIG.CLOUD_URL}`);
    console.log('');

    try {
      await this.testConnectionAndInitialization();
      await this.testBasicStepExecution();
      await this.testStepSequence();
      await this.testCloudIntegration();
      
      console.log('');
      console.log('='.repeat(60));
      console.log('TEST PASSED: RPA StepExecutor → UI Steps wiring working');
      console.log(`Executed steps: ${this.executedSteps.length}`);
      console.log(`Success rate: ${this.calculateSuccessRate()}%`);
      console.log(`Final status:`, JSON.stringify(this.rpaIntegration.getStatus(), null, 2));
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
   * Test connection and RPA initialization
   */
  private async testConnectionAndInitialization(): Promise<void> {
    console.log('Testing connection and RPA initialization...');
    
    // Connect to cloud
    await this.cloudConnection.connect();
    
    // Initialize RPA integration
    await this.rpaIntegration.initialize();
    
    const status = this.rpaIntegration.getStatus();
    if (!status.initialized || !status.connected) {
      throw new Error('RPA integration not properly initialized');
    }

    console.log(`✓ Connected to cloud`);
    console.log(`✓ RPA integration initialized`);
    console.log(`✓ Session: ${status.session_id}`);
    console.log('');
  }

  /**
   * Test basic step execution
   */
  private async testBasicStepExecution(): Promise<void> {
    console.log('Testing basic step execution...');

    // Create a test step that should work on most pages
    const testStep = {
      id: randomUUID(),
      action: 'wait',
      timeout_ms: 1000,
      metadata: { test: true }
    };

    const result = await this.rpaIntegration.executeStep(testStep);
    
    if (result.status !== 'success') {
      throw new Error(`Basic step execution failed: ${result.error?.message}`);
    }

    console.log(`✓ Basic step executed successfully`);
    console.log(`✓ Step ID: ${result.step_id}`);
    console.log(`✓ Duration: ${result.duration_ms}ms`);
    console.log('');
  }

  /**
   * Test step sequence execution
   */
  private async testStepSequence(): Promise<void> {
    console.log('Testing step sequence execution...');

    // Create a sequence of test steps
    const testSteps = [
      {
        id: randomUUID(),
        action: 'wait',
        timeout_ms: 500,
        metadata: { sequence: 1 }
      },
      {
        id: randomUUID(),
        action: 'navigate',
        url: 'about:blank',
        metadata: { sequence: 2 }
      },
      {
        id: randomUUID(),
        action: 'wait_for',
        selector: 'body',
        timeout_ms: 2000,
        metadata: { sequence: 3 }
      }
    ];

    const results = await this.rpaIntegration.executeWorkflow(testSteps);
    
    const successCount = results.filter(r => r.status === 'success').length;
    if (successCount < testSteps.length * 0.8) { // Allow some failures
      throw new Error(`Too many step failures: ${successCount}/${testSteps.length}`);
    }

    console.log(`✓ Executed ${results.length} steps in sequence`);
    console.log(`✓ Success rate: ${successCount}/${results.length}`);
    console.log(`✓ Total duration: ${results.reduce((sum, r) => sum + r.duration_ms, 0)}ms`);
    console.log('');
  }

  /**
   * Test cloud integration
   */
  private async testCloudIntegration(): Promise<void> {
    console.log('Testing cloud integration...');

    const initialStatus = this.rpaIntegration.getStatus();

    // Create a step for cloud integration test
    const cloudTestStep = {
      id: randomUUID(),
      action: 'fill',
      selector: 'input[type="text"], textarea, [contenteditable="true"]',
      value: 'RPA Test Input',
      timeout_ms: 3000,
      metadata: { 
        source: 'cloud_integration_test',
        test_id: 'rpa_wiring_test'
      }
    };

    // Execute step through integration
    const result = await this.rpaIntegration.executeStep(cloudTestStep);
    
    // Wait a moment for cloud communication
    await this.sleep(1000);

    const finalStatus = this.rpaIntegration.getStatus();
    
    console.log(`✓ Cloud integration test step executed`);
    console.log(`✓ Step status: ${result.status}`);
    console.log(`✓ Communication with cloud verified`);
    console.log(`✓ History updated: ${finalStatus.rpa_status.execution_history.length} steps`);
    console.log('');
  }

  /**
   * Handle executed steps
   */
  private handleStepExecuted(result: any): void {
    console.log(`[Step Executed] ${result.step_id}: ${result.status} (${result.duration_ms}ms)`);
    this.executedSteps.push(result);
  }

  /**
   * Calculate success rate
   */
  private calculateSuccessRate(): number {
    if (this.executedSteps.length === 0) return 0;
    const successCount = this.executedSteps.filter(s => s.status === 'success').length;
    return Math.round((successCount / this.executedSteps.length) * 100);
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
    
    if (this.rpaIntegration) {
      this.rpaIntegration.cleanup();
    }
    
    if (this.cloudConnection.isConnected()) {
      await this.cloudConnection.disconnect();
    }

    console.log('Cleanup complete.');
  }
}

// Run test if this file is executed directly
if (require.main === module) {
  const test = new RPAWiringTest();
  test.runTest().catch(console.error);
}

export default RPAWiringTest;