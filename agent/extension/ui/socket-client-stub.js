// Real Socket.IO client implementation for agent-cloud connectivity
import { io } from 'socket.io-client';

class SocketClient {
    constructor(url) {
        this.url = url;
        this.socket = null;
        this.connectionState = 'disconnected';
        this.eventHandlers = new Map();
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 1000;
    }

    async connect() {
        if (this.socket && this.socket.connected) {
            console.log('SocketClient: Already connected to cloud');
            return;
        }

        try {
            console.log(`SocketClient: Connecting to cloud backend at ${this.url}`);
            this.connectionState = 'connecting';

            this.socket = io(this.url, {
                transports: ['websocket', 'polling'],
                timeout: 10000,
                reconnection: true,
                reconnectionAttempts: this.maxReconnectAttempts,
                reconnectionDelay: this.reconnectDelay
            });

            // Set up real Socket.IO event handlers
            this.socket.on('connect', () => {
                console.log('SocketClient: Connected to cloud backend');
                this.connectionState = 'connected';
                this.reconnectAttempts = 0;
                this.emit('connection:established');
            });

            this.socket.on('disconnect', (reason) => {
                console.log(`SocketClient: Disconnected from cloud: ${reason}`);
                this.connectionState = 'disconnected';
                this.emit('connection:closed', { reason });
            });

            this.socket.on('connect_error', (error) => {
                console.error('SocketClient: Connection error:', error);
                this.connectionState = 'error';
                this.emit('connection:error', error);
            });

            this.socket.on('message', (data) => {
                this.emit('message:received', data);
            });

            this.socket.on('error', (error) => {
                console.error('SocketClient: Socket error:', error);
                this.emit('socket:error', error);
            });

            this.socket.on('command.*', (command) => {
                this.emit('command:received', command);
            });

        } catch (error) {
            console.error('SocketClient: Failed to initialize connection:', error);
            this.connectionState = 'error';
            this.emit('connection:error', error);
            throw error;
        }
    }

    disconnect() {
        if (this.socket) {
            console.log('SocketClient: Disconnecting from cloud backend');
            this.socket.disconnect();
            this.connectionState = 'disconnected';
        }
    }

    emit(event, data) {
        // Handle internal events
        if (this.eventHandlers.has(event)) {
            this.eventHandlers.get(event).forEach(handler => {
                try {
                    handler(data);
                } catch (error) {
                    console.error(`SocketClient: Error in event handler for ${event}:`, error);
                }
            });
            return;
        }

        // Handle Socket.IO emissions to server
        if (this.socket && this.socket.connected) {
            this.socket.emit(event, data);
        } else {
            console.warn(`SocketClient: Cannot emit ${event} - not connected to cloud`);
        }
    }

    on(event, handler) {
        if (!this.eventHandlers.has(event)) {
            this.eventHandlers.set(event, []);
        }
        this.eventHandlers.get(event).push(handler);
    }

    off(event, handler) {
        if (!this.eventHandlers.has(event)) return;
        
        const handlers = this.eventHandlers.get(event);
        const index = handlers.indexOf(handler);
        if (index > -1) {
            handlers.splice(index, 1);
        }
    }

    getConnectionState() {
        return this.connectionState;
    }

    isConnected() {
        return this.connectionState === 'connected' && 
               this.socket && 
               this.socket.connected;
    }

    // Send brain event to cloud
    sendBrainEvent(sessionId, type, payload) {
        const brainEvent = {
            message_id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            direction: 'agent_to_cloud',
            message_type: 'brain_event',
            session_id: sessionId,
            payload: {
                type,
                ...payload
            }
        };

        this.emit('brain_event', brainEvent);
        return brainEvent;
    }

    // Request session creation
    createSession(agentId, tabUrl, tabTitle) {
        this.emit('session.create', {
            agent_id: agentId,
            tab_url: tabUrl,
            tab_title: tabTitle
        });
    }
}

export { SocketClient };