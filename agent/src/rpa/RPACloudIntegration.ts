/**
 * RPA Integration with Cloud Connection
 * Bridges RPA StepExecutor with Agent-Cloud connection for UI automation
 */

import { CloudConnection } from '../connection/CloudConnection';
import { RPAStepExecutor } from './RPAStepExecutor';
import { randomUUID } from 'crypto';

interface RPAStep {
  id: string;
  action: string;
  selector: string;
  value?: string;
  metadata?: any;
}

interface RPAResult {
  step_id: string;
  status: 'success' | 'failure' | 'timeout';
  timestamp: string;
  duration_ms: number;
  result?: any;
  error?: any;
  metadata?: any;
}

export class RPACloudIntegration {
  private rpaExecutor: RPAStepExecutor;
  private isInitialized = false;

  constructor(
    private cloudConnection: CloudConnection,
    private onStepExecuted?: (result: RPAResult) => void
  ) {
    this.rpaExecutor = new RPAStepExecutor(
      this.handleStepExecuted.bind(this),
      this.handleStepStarted.bind(this)
    );

    this.setupCloudConnectionHandlers();
  }

  /**
   * Initialize RPA integration
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    if (!this.cloudConnection.isConnected()) {
      throw new Error('Cloud connection must be established before RPA initialization');
    }

    // Register RPA capabilities with cloud
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'rpa_initialized',
        capabilities: [
          'dom_automation',
          'step_execution',
          'ui_interaction',
          'content_script_integration'
        ],
        supported_actions: [
          'click', 'fill', 'read', 'navigate', 'wait_for', 
          'hover', 'select', 'clear', 'scroll'
        ],
        timestamp: new Date().toISOString()
      }
    });

    this.isInitialized = true;
    console.log('[RPA-Integration] RPA service initialized and connected to cloud');
  }

  /**
   * Setup cloud connection message handlers
   */
  private setupCloudConnectionHandlers(): void {
    // Override cloud connection message handler to process RPA steps
    const originalMessageHandler = this.cloudConnection['onMessage'];
    
    this.cloudConnection['onMessage'] = (message: any) => {
      // Handle RPA step execution requests
      if (message.message_type === 'brain_command' || message.message_type === 'brain_event') {
        this.handleRPAMessage(message);
      }

      // Call original handler for other messages
      if (originalMessageHandler) {
        originalMessageHandler(message);
      }
    };
  }

  /**
   * Handle RPA-related messages from cloud
   */
  private handleRPAMessage(message: any): void {
    const { payload } = message;
    
    // Handle RPA execution commands
    if (message.message_type === 'brain_command') {
      switch (payload?.command) {
        case 'rpa_execute_step':
          this.executeStepFromCloud(payload.step);
          break;
        
        case 'rpa_execute_workflow':
          this.executeWorkflowFromCloud(payload.steps);
          break;
        
        case 'rpa_get_status':
          this.sendStatus();
          break;
        
        case 'rpa_clear_history':
          this.clearHistory();
          break;
        
        default:
          // Not an RPA command, ignore
          break;
      }
    }

    // Handle RPA step generated events (from STT or other sources)
    if (message.message_type === 'brain_event' && payload?.type === 'rpa_step_generated') {
      this.executeStepFromEvent(payload.step);
    }
  }

  /**
   * Execute single step from cloud command
   */
  private async executeStepFromCloud(stepData: any): Promise<void> {
    try {
      console.log('[RPA-Integration] Executing step from cloud command:', stepData);
      
      const result = await this.rpaExecutor.executeStep(stepData);
      
      // Send result back to cloud
      this.cloudConnection.sendMessage({
        message_type: 'brain_event',
        payload: {
          type: 'rpa_step_completed',
          result: result,
          timestamp: new Date().toISOString()
        }
      });

    } catch (error) {
      console.error('[RPA-Integration] Error executing step from cloud:', error);
      
      // Send error result to cloud
      this.cloudConnection.sendMessage({
        message_type: 'brain_event',
        payload: {
          type: 'rpa_step_failed',
          step_id: stepData.id,
          error: error instanceof Error ? error.message : 'Unknown error',
          timestamp: new Date().toISOString()
        }
      });
    }
  }

  /**
   * Execute workflow from cloud command
   */
  private async executeWorkflowFromCloud(stepsData: any[]): Promise<void> {
    try {
      console.log(`[RPA-Integration] Executing workflow with ${stepsData.length} steps`);
      
      const results = await this.rpaExecutor.executeSteps(stepsData);
      
      // Send workflow results to cloud
      this.cloudConnection.sendMessage({
        message_type: 'brain_event',
        payload: {
          type: 'rpa_workflow_completed',
          results: results,
          summary: {
            total_steps: results.length,
            successful_steps: results.filter(r => r.status === 'success').length,
            failed_steps: results.filter(r => r.status === 'failure').length,
            total_duration: results.reduce((sum, r) => sum + r.duration_ms, 0)
          },
          timestamp: new Date().toISOString()
        }
      });

    } catch (error) {
      console.error('[RPA-Integration] Error executing workflow from cloud:', error);
      
      this.cloudConnection.sendMessage({
        message_type: 'brain_event',
        payload: {
          type: 'rpa_workflow_failed',
          error: error instanceof Error ? error.message : 'Unknown error',
          timestamp: new Date().toISOString()
        }
      });
    }
  }

  /**
   * Execute step from event (e.g., from STT)
   */
  private async executeStepFromEvent(stepData: any): Promise<void> {
    try {
      console.log('[RPA-Integration] Executing step from event:', stepData);
      await this.rpaExecutor.executeStep(stepData);
    } catch (error) {
      console.error('[RPA-Integration] Error executing step from event:', error);
    }
  }

  /**
   * Handle step started callback
   */
  private handleStepStarted(step: RPAStep): void {
    console.log(`[RPA-Integration] Step started: ${step.action} on ${step.selector}`);
    
    // Notify cloud about step start
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'rpa_step_started',
        step: step,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Handle step executed callback
   */
  private handleStepExecuted(result: RPAResult): void {
    console.log(`[RPA-Integration] Step completed: ${result.step_id} - ${result.status} (${result.duration_ms}ms)`);
    
    // Notify local handler if provided
    if (this.onStepExecuted) {
      this.onStepExecuted(result);
    }
  }

  /**
   * Send current status to cloud
   */
  private sendStatus(): void {
    const status = this.rpaExecutor.getStatus();
    
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'rpa_status',
        status: status,
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Clear execution history
   */
  private clearHistory(): void {
    console.log('[RPA-Integration] Clearing execution history');
    this.rpaExecutor.clearHistory();
    
    this.cloudConnection.sendMessage({
      message_type: 'brain_event',
      payload: {
        type: 'rpa_history_cleared',
        timestamp: new Date().toISOString()
      }
    });
  }

  /**
   * Execute RPA step directly (for testing)
   */
  async executeStep(step: RPAStep): Promise<RPAResult> {
    return await this.rpaExecutor.executeStep(step);
  }

  /**
   * Execute RPA workflow directly (for testing)
   */
  async executeWorkflow(steps: RPAStep[]): Promise<RPAResult[]> {
    return await this.rpaExecutor.executeSteps(steps);
  }

  /**
   * Get integration status
   */
  getStatus(): {
    initialized: boolean;
    connected: boolean;
    rpa_status: any;
    session_id?: string;
  } {
    return {
      initialized: this.isInitialized,
      connected: this.cloudConnection.isConnected(),
      rpa_status: this.rpaExecutor.getStatus(),
      session_id: this.cloudConnection.getSession()?.session_id
    };
  }

  /**
   * Cleanup integration
   */
  cleanup(): void {
    console.log('[RPA-Integration] Cleaning up integration...');
    
    if (this.rpaExecutor) {
      this.rpaExecutor.cleanup();
    }
    
    this.isInitialized = false;
  }
}

export default RPACloudIntegration;