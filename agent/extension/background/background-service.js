// Import Socket.IO client
import './socket-import.js';

// Background Service - Enhanced ES Module for Chrome Extension
// Full integration with side panel features

class BackgroundService {
    constructor() {
        this.socket = null;
        this.connectionState = 'disconnected';
        this.messageHandlers = new Map();
        this.isListening = false;
        this.currentSessionId = null;
        this.currentTabTitle = null;
        this.backendUrl = 'ws://localhost:3001';
        this.audioContext = null;
        this.rpaExecutor = null;
        this.tabManager = null;
    }

    start() {
        console.log('BackgroundService started - enhanced implementation');
        this.connectToBackend();
        this.setupMessageHandlers();
        this.initializeComponents();
        console.log('BackgroundService ready with full integration');
    }

    setupMessageHandlers() {
        // Setup message handlers for Chrome extension
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            this.handleMessage(message, sender, sendResponse);
        });
        
        console.log('Enhanced message handlers setup complete');
    }

    handleMessage(message, sender, sendResponse) {
        console.log('Received message:', message.type);
        
        switch (message.type) {
            case 'GET_STATUS':
                sendResponse({ 
                    status: this.connectionState,
                    listening: this.isListening,
                    sessionId: this.currentSessionId,
                    tabTitle: this.currentTabTitle,
                    backendConnected: this.socket?.connected || false
                });
                break;
                
            case 'START_LISTENING':
                this.startListening();
                sendResponse({ success: true, sessionId: this.currentSessionId });
                break;
                
            case 'STOP_LISTENING':
                this.stopListening();
                sendResponse({ success: true });
                break;
                
            case 'TTS_REQUEST':
                this.handleTTSRequest(message.text, message.options);
                sendResponse({ success: true, requestId: message.requestId });
                break;
                
            case 'STT_PROCESS':
                this.handleSTTProcess(message.audioData);
                sendResponse({ success: true, requestId: message.requestId });
                break;
                
            case 'RPA_EXECUTE':
                this.handleRPAExecute(message.steps, message.options);
                sendResponse({ success: true, requestId: message.requestId });
                break;
                
            case 'TAB_GET_ALL':
                this.handleGetAllTabs(sendResponse);
                break;
                
            case 'TAB_SWITCH':
                this.handleTabSwitch(message.tabId);
                sendResponse({ success: true });
                break;
                
            default:
                console.log('Unhandled message type:', message.type);
                sendResponse({ error: 'Unknown message type' });
        }
    }

    startListening() {
        this.isListening = true;
        this.currentSessionId = 'session_' + Date.now();
        this.currentTabTitle = 'KELEDON Session';
        
        console.log('Started listening session:', this.currentSessionId);
    }

    stopListening() {
        this.isListening = false;
        this.currentSessionId = null;
        this.currentTabTitle = null;
        
        console.log('Stopped listening session');
    }

    // Enhanced methods for side panel integration
    connectToBackend() {
        try {
            this.socket = io(this.backendUrl);
            
            this.socket.on('connect', () => {
                this.connectionState = 'connected';
                console.log('Connected to backend:', this.backendUrl);
                
                // Register as Chrome extension
                this.socket.emit('register-extension', {
                    type: 'chrome-extension',
                    version: '1.1.6',
                    timestamp: new Date().toISOString()
                });
            });
            
            this.socket.on('disconnect', () => {
                this.connectionState = 'disconnected';
                console.log('Disconnected from backend');
            });
            
            this.socket.on('EVENT_PLAY_AUDIO', (data) => {
                this.handleAudioPlayback(data);
            });
            
            this.socket.on('EVENT_FLOW_RESULT', (data) => {
                this.handleRPAResult(data);
            });
            
            this.socket.on('AUDIO_PROCESSING', (data) => {
                this.handleAudioProcessing(data);
            });
            
        } catch (error) {
            console.error('Failed to connect to backend:', error);
            this.connectionState = 'error';
        }
    }

    initializeComponents() {
        // Initialize audio context for TTS/STT
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        
        // Initialize RPA executor (mock implementation)
        this.rpaExecutor = {
            execute: async (steps) => {
                console.log('Executing RPA steps:', steps);
                return { success: true, result: 'RPA execution completed' };
            }
        };
        
        // Initialize tab manager
        this.tabManager = {
            getAllTabs: async () => {
                return await chrome.tabs.query({});
            },
            switchTab: async (tabId) => {
                await chrome.tabs.update(tabId, { active: true });
                await chrome.windows.update(chrome.tabs.WINDOW_ID_CURRENT, { focused: true });
            }
        };
    }

    handleTTSRequest(text, options = {}) {
        if (this.socket && this.socket.connected) {
            this.socket.emit('speak-request', {
                text,
                voice: options.voice || 'default',
                speed: options.speed || 1.0,
                requestId: `tts_${Date.now()}`
            });
        } else {
            console.log('Backend not connected, using mock TTS');
            this.handleAudioPlayback({
                audioData: 'mock-tts-data',
                text,
                provider: 'mock'
            });
        }
    }

    handleSTTProcess(audioData) {
        if (this.socket && this.socket.connected) {
            this.socket.emit('AUDIO_CHUNK', audioData);
        } else {
            console.log('Backend not connected, using mock STT');
            // Mock transcription result
            setTimeout(() => {
                this.handleAudioProcessing({
                    text: 'Mock transcription result',
                    confidence: 0.95,
                    provider: 'mock-stt'
                });
            }, 1000);
        }
    }

    handleRPAExecute(steps, options = {}) {
        if (this.socket && this.socket.connected) {
            this.socket.emit('rpa-execute', {
                steps,
                options,
                requestId: `rpa_${Date.now()}`
            });
        } else {
            console.log('Backend not connected, using mock RPA');
            this.rpaExecutor.execute(steps).then(result => {
                this.handleRPAResult(result);
            });
        }
    }

    async handleGetAllTabs(sendResponse) {
        try {
            const tabs = await this.tabManager.getAllTabs();
            const formattedTabs = tabs.map(tab => ({
                id: tab.id,
                title: tab.title,
                url: tab.url,
                active: tab.active,
                windowId: tab.windowId,
                favIconUrl: tab.favIconUrl
            }));
            sendResponse({ success: true, tabs: formattedTabs });
        } catch (error) {
            sendResponse({ success: false, error: error.message });
        }
    }

    async handleTabSwitch(tabId) {
        try {
            await this.tabManager.switchTab(tabId);
            console.log('Switched to tab:', tabId);
        } catch (error) {
            console.error('Failed to switch tab:', error);
        }
    }

    handleAudioPlayback(data) {
        // Send audio data to side panel
        chrome.runtime.sendMessage({
            type: 'TTS_RESPONSE',
            audioData: data.audioData,
            text: data.text,
            provider: data.provider
        });
    }

    handleAudioProcessing(data) {
        // Send transcription result to side panel
        chrome.runtime.sendMessage({
            type: 'STT_RESPONSE',
            text: data.text,
            confidence: data.confidence || 0.0,
            provider: data.provider || 'mock'
        });
    }

    handleRPAResult(result) {
        // Send RPA result to side panel
        chrome.runtime.sendMessage({
            type: 'RPA_RESPONSE',
            success: result.success,
            result: result.result,
            steps: result.steps || []
        });
    }
}

export { BackgroundService };