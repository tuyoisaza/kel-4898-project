// Main entry point - ES Module for Chrome Extension
import { BackgroundService } from './background-service.js';

// Initialize and start enhanced background service
const backgroundService = new BackgroundService();
backgroundService.start();