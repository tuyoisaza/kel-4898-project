/**
 * RPA Step Executor
 * Converts KELEDON RPA steps to Standard Action Format and executes against real DOM
 */

import { randomUUID } from 'crypto';
import { validationService } from '../../contracts/service';

interface RPAStep {
  id: string;
  action: string;
  selector: string;
  value?: string;
  text?: string;
  attribute?: string;
  url?: string;
  option?: string;
  timeout_ms?: number;
  condition?: any;
  post_condition?: any;
  retry?: any;
  metadata?: any;
}

interface StandardAction {
  id: string;
  type: string;
  target?: {
    selector?: string;
    xpath?: string;
    text?: string;
    ariaLabel?: string;
    testId?: string;
    coordinates?: { x: number; y: number; };
  };
  value?: string;
  url?: string;
  duration?: number;
  saveAs?: string;
  scrollDirection?: 'up' | 'down' | 'left' | 'right';
  scrollAmount?: number;
  optional?: boolean;
  timeout?: number;
  retries?: number;
}

interface RPAResult {
  step_id: string;
  status: 'success' | 'failure' | 'timeout';
  timestamp: string;
  duration_ms: number;
  result?: any;
  error?: any;
  screenshot?: any;
  metadata?: any;
}

export class RPAStepExecutor {
  private isExecuting = false;
  private currentStep: RPAStep | null = null;
  private executionHistory: RPAResult[] = [];

  constructor(
    private onStepExecuted?: (result: RPAResult) => void,
    private onStepStarted?: (step: RPAStep) => void
  ) {}

  /**
   * Execute single RPA step
   */
  async executeStep(step: RPAStep): Promise<RPAResult> {
    if (this.isExecuting) {
      throw new Error('Executor is busy with another step');
    }

    console.log(`[RPA-Executor] Executing step: ${step.action} on ${step.selector}`);
    
    const startTime = Date.now();
    this.isExecuting = true;
    this.currentStep = step;

    // Notify step started
    if (this.onStepStarted) {
      this.onStepStarted(step);
    }

    try {
      // Validate step
      const validation = this.validateStep(step);
      if (!validation.valid) {
        throw new Error(`Invalid step: ${validation.errors.join(', ')}`);
      }

      // Convert to Standard Action Format
      const standardAction = this.convertToStandardAction(step);
      console.log(`[RPA-Executor] Converted to standard action: ${standardAction.type}`);

      // Execute action in content script
      const result = await this.executeStandardAction(standardAction);

      const duration = Date.now() - startTime;
      const rpaResult: RPAResult = {
        step_id: step.id,
        status: result.success ? 'success' : 'failure',
        timestamp: new Date().toISOString(),
        duration_ms: duration,
        result: result.success ? result.output : undefined,
        error: result.success ? undefined : {
          code: 'execution_failed',
          message: result.error || 'Unknown error'
        },
        metadata: {
          original_step: step,
          standard_action: standardAction,
          execution_method: 'content_script'
        }
      };

      // Store in history
      this.executionHistory.push(rpaResult);

      // Notify completion
      if (this.onStepExecuted) {
        this.onStepExecuted(rpaResult);
      }

      console.log(`[RPA-Executor] Step completed: ${rpaResult.status} (${duration}ms)`);
      return rpaResult;

    } catch (error) {
      const duration = Date.now() - startTime;
      const rpaResult: RPAResult = {
        step_id: step.id,
        status: 'failure',
        timestamp: new Date().toISOString(),
        duration_ms: duration,
        error: {
          code: 'executor_error',
          message: error instanceof Error ? error.message : 'Unknown error'
        },
        metadata: {
          original_step: step
        }
      };

      this.executionHistory.push(rpaResult);
      
      if (this.onStepExecuted) {
        this.onStepExecuted(rpaResult);
      }

      console.error(`[RPA-Executor] Step failed:`, error);
      return rpaResult;

    } finally {
      this.isExecuting = false;
      this.currentStep = null;
    }
  }

  /**
   * Validate RPA step
   */
  private validateStep(step: RPAStep): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!step.id) {
      errors.push('Step ID is required');
    }

    if (!step.action) {
      errors.push('Action is required');
    }

    if (!step.selector && ['click', 'fill', 'read', 'hover', 'select'].includes(step.action)) {
      errors.push('Selector is required for this action');
    }

    if (step.action === 'fill' && !step.value) {
      errors.push('Value is required for fill action');
    }

    if (step.action === 'navigate' && !step.url) {
      errors.push('URL is required for navigate action');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Convert KELEDON RPA step to Standard Action Format
   */
  private convertToStandardAction(step: RPAStep): StandardAction {
    const standardAction: StandardAction = {
      id: step.id,
      type: this.mapActionType(step.action),
      timeout: step.timeout_ms || 5000,
      retries: step.retry?.max_attempts || 1,
      optional: step.metadata?.optional || false
    };

    // Set target for element-based actions
    if (['click', 'fill', 'read', 'hover', 'select'].includes(step.action)) {
      standardAction.target = {
        selector: step.selector
      };

      // Add alternative selectors if available
      if (step.metadata?.testId) {
        standardAction.target.testId = step.metadata.testId;
      }
      if (step.metadata?.ariaLabel) {
        standardAction.target.ariaLabel = step.metadata.ariaLabel;
      }
    }

    // Set action-specific parameters
    switch (step.action) {
      case 'fill':
        standardAction.value = step.value;
        break;
      
      case 'navigate':
        standardAction.url = step.url;
        break;
      
      case 'wait_for':
        standardAction.duration = step.timeout_ms || 5000;
        standardAction.type = 'waitFor';
        break;
      
      case 'select':
        standardAction.value = step.option || step.value;
        break;
      
      case 'read':
        standardAction.saveAs = step.metadata?.saveAs;
        break;
      
      case 'assert':
        standardAction.type = 'read';
        standardAction.saveAs = step.metadata?.assertion_name || 'assertion_result';
        break;
    }

    return standardAction;
  }

  /**
   * Map KELEDON action types to Standard Action Format
   */
  private mapActionType(keledonAction: string): string {
    const actionMap: { [key: string]: string } = {
      'fill': 'type',
      'wait_for': 'waitFor',
      'navigate': 'navigate',
      'hover': 'hover',
      'select': 'select',
      'assert': 'read',
      'read': 'read',
      'click': 'click'
    };

    return actionMap[keledonAction] || keledonAction;
  }

  /**
   * Execute Standard Action in content script
   */
  private async executeStandardAction(action: StandardAction): Promise<any> {
    try {
      // Execute in browser content script via Chrome extension messaging
      const result = await this.sendToContentScript({
        type: 'RPA_EXECUTE_ACTION',
        action: action
      });

      if (result.success) {
        console.log(`[RPA-Executor] Action ${action.type} succeeded`);
        return result;
      } else {
        console.error(`[RPA-Executor] Action ${action.type} failed:`, result.error);
        return result;
      }

    } catch (error) {
      console.error(`[RPA-Executor] Error executing action ${action.type}:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Send message to content script
   */
  private async sendToContentScript(message: any): Promise<any> {
    return new Promise((resolve, reject) => {
      // Find active tab
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs.length === 0) {
          reject(new Error('No active tab found'));
          return;
        }

        const tabId = tabs[0].id;
        if (!tabId) {
          reject(new Error('Tab ID not available'));
          return;
        }

        // Send message to content script
        chrome.tabs.sendMessage(tabId, message, (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(response);
          }
        });
      });
    });
  }

  /**
   * Execute multiple steps in sequence
   */
  async executeSteps(steps: RPAStep[]): Promise<RPAResult[]> {
    const results: RPAResult[] = [];

    for (const step of steps) {
      const result = await this.executeStep(step);
      results.push(result);

      // Stop on failure if not optional
      if (result.status === 'failure' && !step.metadata?.optional) {
        console.log(`[RPA-Executor] Stopping execution due to step failure: ${step.id}`);
        break;
      }
    }

    return results;
  }

  /**
   * Get current execution status
   */
  getStatus(): {
    is_executing: boolean;
    current_step?: RPAStep;
    execution_history: RPAResult[];
    success_rate: number;
  } {
    const successCount = this.executionHistory.filter(r => r.status === 'success').length;
    const successRate = this.executionHistory.length > 0 
      ? (successCount / this.executionHistory.length) * 100 
      : 0;

    return {
      is_executing: this.isExecuting,
      current_step: this.currentStep || undefined,
      execution_history: [...this.executionHistory],
      success_rate: successRate
    };
  }

  /**
   * Clear execution history
   */
  clearHistory(): void {
    this.executionHistory = [];
  }

  /**
   * Handle RPA step from cloud message
   */
  handleRPAStepMessage(message: any): Promise<RPAResult> | null {
    try {
      // Validate message using contracts
      const validation = validationService.validateRealtimeMessage(message);
      if (!validation.valid || message.message_type !== 'brain_event') {
        console.error('[RPA-Executor] Invalid RPA step message:', validation.errors);
        return null;
      }

      const { payload } = message;
      if (payload?.type !== 'rpa_step_generated') {
        console.error('[RPA-Executor] Not an RPA step generation message');
        return null;
      }

      const step = payload.step as RPAStep;
      if (!step) {
        console.error('[RPA-Executor] No step in payload');
        return null;
      }

      console.log(`[RPA-Executor] Received RPA step: ${step.action} on ${step.selector}`);
      return this.executeStep(step);

    } catch (error) {
      console.error('[RPA-Executor] Error handling RPA step message:', error);
      return null;
    }
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    console.log('[RPA-Executor] Cleaning up executor...');
    this.isExecuting = false;
    this.currentStep = null;
    this.clearHistory();
  }
}

export default RPAStepExecutor;