// KELEDON Agent Configuration - Environment-aware for real runtime connections

(function() {
    'use strict';
    
    // Default configuration values (overridden by environment variables)
    const DEFAULT_CONFIG = {
        // Backend URLs (environment configurable)
        BACKEND_URL: process.env.BACKEND_URL || 'http://localhost:9999',
        WS_URL: process.env.WS_URL || 'ws://localhost:9999',
        
        // RAG Endpoints
        RAG_RETRIEVE_ENDPOINT: process.env.RAG_RETRIEVE_ENDPOINT || '/rag/retrieve',
        RAG_EVALUATE_ENDPOINT: process.env.RAG_EVALUATE_ENDPOINT || '/rag/evaluate',
        
        // WebSocket
        LISTEN_WS_ENDPOINT: process.env.LISTEN_WS_ENDPOINT || '/listen/ws',
        
        // Additional services (environment configurable)
        TTS_ENDPOINT: process.env.TTS_ENDPOINT || '/tts/qwen3-tts',
        STT_ENDPOINT: process.env.STT_ENDPOINT || '/stt/whisper',
        RPA_ENDPOINT: process.env.RPA_ENDPOINT || '/rpa/playwright',
        
        // Debug settings (environment configurable)
        DEBUG: process.env.DEBUG === 'true' || true,
        LOG_LEVEL: process.env.LOG_LEVEL || 'info'
    };
    
    // Load environment-specific configuration
    function loadConfig() {
        const config = { ...DEFAULT_CONFIG };
        
        // Override with environment variables if available
        if (typeof process !== 'undefined' && process.env) {
            Object.keys(DEFAULT_CONFIG).forEach(key => {
                if (process.env[key] !== undefined) {
                    if (key === 'DEBUG') {
                        config[key] = process.env[key] === 'true';
                    } else {
                        config[key] = process.env[key];
                    }
                }
            });
        }
        
        return config;
    }
    
    const KELEDON_CONFIG = loadConfig();
    
    // Make configuration globally available
    if (typeof window !== 'undefined') {
        window.KELEDON_CONFIG = KELEDON_CONFIG;
        window.AGENT_CONFIG = KELEDON_CONFIG; // For compatibility
        console.log('[KELEDON CONFIG] Phase 1 configuration loaded:', KELEDON_CONFIG);
    }
    
    // Also export for Node.js context
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { KELEDON_CONFIG };
    }
})();