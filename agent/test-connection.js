/**
 * Test Agent-Cloud Connection
 * Validates canonical contract compliance and real session handling
 */

import { WebSocketClient } from '../src/core/websocket-client.js';
import { SessionManager } from '../src/core/session-manager.js';

class ConnectionTest {
  constructor() {
    this.sessionManager = new SessionManager();
    this.agentId = 'test-agent-' + Math.random().toString(36).substr(2, 9);
    this.wsClient = new WebSocketClient(this.sessionManager, this.agentId);
    
    this.setupEventHandlers();
  }

  setupEventHandlers() {
    // Connection events
    this.wsClient.on('connection:established', () => {
      console.log('✅ Connection established');
      this.runConnectionTests();
    });

    this.wsClient.on('agent:identified', (data) => {
      console.log('✅ Agent identified:', data);
    });

    // Event acknowledgment
    this.wsClient.on('event:ack', (data) => {
      console.log('✅ Event acknowledged:', data);
    });

    // Cloud commands
    this.wsClient.on('command:received', (command) => {
      console.log('✅ Cloud command received:', command);
    });

    // Error handling
    this.wsClient.on('cloud:error', (error) => {
      console.error('❌ Cloud error:', error);
    });

    this.wsClient.on('connection:error', (error) => {
      console.error('❌ Connection error:', error);
    });
  }

  async runConnectionTests() {
    console.log('🧪 Running connection tests...');

    try {
      // Test 1: Create real session
      console.log('\n📋 Test 1: Creating real session...');
      const session = await this.sessionManager.createSession({
        agent_id: this.agentId,
        tab_url: 'https://example.com',
        start_time: new Date().toISOString()
      });
      console.log('✅ Session created:', session.id);

      // Test 2: Send canonical text_input event
      console.log('\n📋 Test 2: Sending canonical text_input event...');
      const textInputResult = this.wsClient.sendBrainEvent('text_input', {
        text: 'Hello from test agent',
        confidence: 0.95,
        provider: 'test'
      });
      console.log('✅ text_input event sent:', textInputResult);

      // Test 3: Send canonical ui_result event
      console.log('\n📋 Test 3: Sending canonical ui_result event...');
      const uiResultResult = this.wsClient.sendBrainEvent('ui_result', {
        step_id: 'test-step-1',
        success: true,
        duration_ms: 150,
        result: { clicked: 'button', value: 'submitted' }
      });
      console.log('✅ ui_result event sent:', uiResultResult);

      // Test 4: Send canonical system event
      console.log('\n📋 Test 4: Sending canonical system event...');
      const systemEventResult = this.wsClient.sendBrainEvent('system', {
        type: 'connection_status',
        status: 'ready',
        components: ['stt', 'tts', 'rpa']
      });
      console.log('✅ system event sent:', systemEventResult);

      // Wait for responses
      setTimeout(() => {
        console.log('\n🎉 Connection tests completed!');
        this.validateAntiDemoCompliance();
      }, 3000);

    } catch (error) {
      console.error('❌ Test failed:', error);
    }
  }

  validateAntiDemoCompliance() {
    console.log('\n🔍 Validating anti-demo compliance...');

    const session = this.sessionManager.getCurrentSession();
    
    // Check for real session ID (not fake)
    if (!session || !session.id || session.id.startsWith('ses_') || session.id.startsWith('fake')) {
      console.error('❌ ANTI-DEMO VIOLATION: Fake session ID detected');
      return;
    }

    // Check for real UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(session.id)) {
      console.error('❌ ANTI-DEMO VIOLATION: Invalid UUID format');
      return;
    }

    // Check agent ID format
    if (!this.agentId || this.agentId.includes('fake') || this.agentId.includes('demo')) {
      console.error('❌ ANTI-DEMO VIOLATION: Fake agent ID detected');
      return;
    }

    console.log('✅ Anti-demo compliance validated');
    console.log('✅ Real session ID:', session.id);
    console.log('✅ Real agent ID:', this.agentId);
  }

  async start() {
    console.log('🚀 Starting Agent-Cloud Connection Test...');
    console.log('📱 Agent ID:', this.agentId);
    console.log('🔗 Connecting to: ws://localhost:3001/agent');

    try {
      await this.wsClient.connect('ws://localhost:3001', {
        namespace: '/agent'
      });
    } catch (error) {
      console.error('❌ Failed to connect:', error);
      console.log('\n💡 Make sure the cloud backend is running:');
      console.log('   cd cloud && npm run start:dev');
    }
  }

  cleanup() {
    if (this.wsClient) {
      this.wsClient.disconnect();
    }
  }
}

// Run test if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const test = new ConnectionTest();
  
  test.start().catch(console.error);
  
  // Cleanup on exit
  process.on('SIGINT', () => {
    console.log('\n🧹 Cleaning up...');
    test.cleanup();
    process.exit(0);
  });
}

export { ConnectionTest };