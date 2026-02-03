/**
 * Mock Cloud Backend for Testing
 * Simulates the AgentGateway behavior for connection validation
 */

const WebSocket = require('ws');
const http = require('http');

class MockCloudBackend {
  constructor() {
    this.connectedAgents = new Map();
    this.port = 3001;
    this.server = null;
    this.wss = null;
  }

  start() {
    // Create HTTP server
    this.server = http.createServer();
    
    // Create WebSocket server
    this.wss = new WebSocket.Server({ server: this.server });
    
    console.log('🚀 Mock Cloud Backend starting on port', this.port);
    
    this.wss.on('connection', (ws, req) => {
      console.log('📱 Agent connection received');
      
      // Wait for agent identification
      ws.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(ws, message);
        } catch (error) {
          console.log('📨 Raw message:', data.toString());
        }
      });

      ws.on('close', () => {
        console.log('🔌 Agent disconnected');
        this.removeAgent(ws);
      });

      ws.on('error', (error) => {
        console.error('❌ WebSocket error:', error.message);
      });
    });
    
    this.server.listen(this.port, () => {
      console.log('✅ Mock Cloud Backend running on ws://localhost:' + this.port);
      console.log('📋 Ready for agent connections');
    });
  }

  handleMessage(ws, message) {
    console.log('📨 Received:', JSON.stringify(message, null, 2));
    
    // Handle agent identification
    if (message.agent_id && message.capabilities) {
      this.identifyAgent(ws, message);
      return;
    }
    
    // Handle canonical events
    if (message.session_id && message.event_type && message.payload) {
      this.handleCanonicalEvent(ws, message);
      return;
    }
    
    console.log('📨 Unknown message format');
  }

  identifyAgent(ws, message) {
    this.connectedAgents.set(message.agent_id, ws);
    ws.agentId = message.agent_id;
    
    console.log('✅ Agent identified:', message.agent_id);
    
    const response = {
      type: 'agent:identified',
      data: {
        agent_id: message.agent_id,
        timestamp: new Date().toISOString()
      }
    };
    
    ws.send(JSON.stringify(response));
  }

  handleCanonicalEvent(ws, event) {
    console.log('📋 Canonical event received:', event.event_type);
    
    // Validate canonical contract
    if (!this.validateCanonicalEvent(event)) {
      this.sendError(ws, 'Invalid canonical event format');
      return;
    }
    
    // Send acknowledgment
    const ack = {
      type: 'event:ack',
      data: {
        session_id: event.session_id,
        event_type: event.event_type,
        timestamp: new Date().toISOString()
      }
    };
    
    ws.send(JSON.stringify(ack));
    
    // Send a test command back
    const command = {
      type: 'cloud:command',
      data: {
        say: { text: 'I received your event: ' + event.event_type, interruptible: true },
        ui_steps: [],
        confidence: 0.8,
        mode: 'normal',
        flow_id: 'test-flow',
        flow_run_id: 'test-run-' + Date.now(),
        timestamp: new Date().toISOString()
      }
    };
    
    setTimeout(() => {
      ws.send(JSON.stringify(command));
      console.log('✅ Test command sent to agent');
    }, 1000);
  }

  validateCanonicalEvent(event) {
    const required = ['session_id', 'event_type', 'payload', 'ts', 'agent_id'];
    
    for (const field of required) {
      if (!event[field]) {
        console.error('❌ Missing required field:', field);
        return false;
      }
    }
    
    // Validate event_type
    const validTypes = ['text_input', 'ui_result', 'system'];
    if (!validTypes.includes(event.event_type)) {
      console.error('❌ Invalid event_type:', event.event_type);
      return false;
    }
    
    // Validate session_id is a UUID (anti-demo compliance)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(event.session_id)) {
      console.error('❌ ANTI-DEMO VIOLATION: Invalid session_id UUID format');
      return false;
    }
    
    // Validate agent_id (no fake/demo)
    if (event.agent_id.includes('fake') || event.agent_id.includes('demo')) {
      console.error('❌ ANTI-DEMO VIOLATION: Fake agent_id detected');
      return false;
    }
    
    console.log('✅ Canonical event validation passed');
    return true;
  }

  sendError(ws, message) {
    const error = {
      type: 'error',
      data: {
        message: message,
        code: 'VALIDATION_ERROR',
        timestamp: new Date().toISOString()
      }
    };
    
    ws.send(JSON.stringify(error));
  }

  removeAgent(ws) {
    if (ws.agentId) {
      this.connectedAgents.delete(ws.agentId);
      console.log('Agent removed:', ws.agentId);
    }
  }

  stop() {
    if (this.wss) {
      this.wss.close();
    }
    if (this.server) {
      this.server.close();
    }
  }
}

// Start the mock backend
const mockBackend = new MockCloudBackend();
mockBackend.start();

// Cleanup on exit
process.on('SIGINT', () => {
  console.log('\n🧹 Shutting down mock backend...');
  mockBackend.stop();
  process.exit(0);
});