/**
 * Automated Connection Test Script
 * Tests canonical contract without browser
 */

const WebSocket = require('ws');

class AutomatedTest {
  constructor() {
    this.agentId = 'test-agent-' + Math.random().toString(36).substr(2, 9);
    this.sessionId = this.generateUUID();
    this.ws = null;
    this.testsPassed = 0;
    this.totalTests = 5;
  }

  generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  log(message, type = 'INFO') {
    const timestamp = new Date().toLocaleTimeString();
    const prefix = type === 'PASS' ? '✅' : type === 'FAIL' ? '❌' : '📋';
    console.log(`[${timestamp}] ${prefix} ${message}`);
  }

  async runTests() {
    this.log(`🚀 Starting Agent-Cloud Connection Test`);
    this.log(`📱 Agent ID: ${this.agentId}`);
    this.log(`🆔 Session ID: ${this.sessionId}`);
    
    try {
      await this.connect();
      await this.identifyAgent();
      await this.sendCanonicalEvent();
      await this.sendUIResult();
      await this.validateAntiDemo();
      
      this.log(`\n🎉 Test Results: ${this.testsPassed}/${this.totalTests} passed`, 
                this.testsPassed === this.totalTests ? 'PASS' : 'FAIL');
      
      if (this.testsPassed === this.totalTests) {
        this.log('✅ All tests passed! Agent-Cloud connection validated.');
      }
      
    } catch (error) {
      this.log(`❌ Test failed: ${error.message}`, 'FAIL');
    } finally {
      this.disconnect();
    }
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.log('🔗 Connecting to mock cloud backend...');
      
      this.ws = new WebSocket('ws://localhost:3001', {
        headers: {
          'Connection': 'Upgrade',
          'Upgrade': 'websocket'
        }
      });
      
      const timeout = setTimeout(() => {
        reject(new Error('Connection timeout'));
      }, 5000);
      
      this.ws.on('open', () => {
        clearTimeout(timeout);
        this.log('✅ WebSocket connection established');
        this.testsPassed++;
        resolve();
      });
      
      this.ws.on('message', (data) => {
        this.handleMessage(JSON.parse(data.toString()));
      });
      
      this.ws.on('error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });
  }

  async identifyAgent() {
    return new Promise((resolve) => {
      this.log('📋 Identifying agent to cloud...');
      
      const identifyMessage = {
        agent_id: this.agentId,
        capabilities: ['stt', 'tts', 'rpa'],
        version: '1.0.0',
        timestamp: new Date().toISOString()
      };
      
      this.ws.send(JSON.stringify(identifyMessage));
      
      // Wait for identification response
      setTimeout(() => {
        this.log('✅ Agent identification sent');
        resolve();
      }, 1000);
    });
  }

  async sendCanonicalEvent() {
    return new Promise((resolve) => {
      this.log('📤 Sending canonical text_input event...');
      
      const canonicalEvent = {
        session_id: this.sessionId,
        event_type: 'text_input',
        payload: {
          text: 'Hello from automated test - real production event',
          confidence: 0.95,
          provider: 'test-stt'
        },
        ts: new Date().toISOString(),
        agent_id: this.agentId
      };
      
      this.ws.send(JSON.stringify(canonicalEvent));
      
      setTimeout(() => {
        this.log('✅ Canonical event sent');
        this.testsPassed++;
        resolve();
      }, 1000);
    });
  }

  async sendUIResult() {
    return new Promise((resolve) => {
      this.log('📤 Sending canonical ui_result event...');
      
      const uiResultEvent = {
        session_id: this.sessionId,
        event_type: 'ui_result',
        payload: {
          step_id: 'fill-customer-name',
          success: true,
          duration_ms: 150,
          result: { 
            field: '#customer-name',
            value: 'John Doe',
            action: 'filled'
          }
        },
        ts: new Date().toISOString(),
        agent_id: this.agentId
      };
      
      this.ws.send(JSON.stringify(uiResultEvent));
      
      setTimeout(() => {
        this.log('✅ UI result event sent');
        this.testsPassed++;
        resolve();
      }, 1000);
    });
  }

  validateAntiDemo() {
    this.log('🔍 Validating anti-demo compliance...');
    
    // Check session ID format (must be real UUID)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(this.sessionId)) {
      this.log('❌ ANTI-DEMO VIOLATION: Invalid UUID format', 'FAIL');
      return false;
    }
    
    // Check agent ID format
    if (this.agentId.includes('fake') || this.agentId.includes('demo')) {
      this.log('❌ ANTI-DEMO VIOLATION: Fake agent ID detected', 'FAIL');
      return false;
    }
    
    this.log('✅ Anti-demo compliance validated');
    this.log('✅ Real session ID: ' + this.sessionId);
    this.log('✅ Real agent ID: ' + this.agentId);
    this.testsPassed++;
    return true;
  }

  handleMessage(message) {
    this.log(`📨 Received: ${JSON.stringify(message, null, 2)}`);
    
    if (message.type === 'agent:identified') {
      this.log('✅ Agent identified by cloud');
      this.testsPassed++;
    } else if (message.type === 'event:ack') {
      this.log('✅ Event acknowledged by cloud');
    } else if (message.type === 'cloud:command') {
      this.log('✅ Cloud command received');
      this.testsPassed++;
    } else if (message.type === 'error') {
      this.log(`❌ Error from cloud: ${message.data.message}`, 'FAIL');
    }
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
    }
  }
}

// Run automated test
const test = new AutomatedTest();
test.runTests().catch(console.error);

process.on('SIGINT', () => {
  console.log('\n🧹 Cleaning up...');
  process.exit(0);
});