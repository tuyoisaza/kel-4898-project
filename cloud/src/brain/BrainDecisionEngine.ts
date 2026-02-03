/**
 * Cloud Brain Decision Engine
 * Analyzes brain events and returns commands to agents using routing logic
 */

import { randomUUID } from 'crypto';
import { validationService } from '../../../contracts/service';

interface BrainEvent {
  type: string;
  data: any;
  timestamp: string;
  session_id?: string;
  agent_id?: string;
}

interface BrainCommand {
  command_id: string;
  session_id: string;
  timestamp: string;
  type: 'say' | 'ui_steps' | 'mode' | 'stop';
  payload: any;
}

interface DecisionContext {
  session_id: string;
  agent_id: string;
  conversation_history: BrainEvent[];
  current_state: any;
  user_intent?: string;
  entities?: Record<string, any>;
  metadata?: any;
}

interface DecisionRule {
  id: string;
  name: string;
  conditions: RuleCondition[];
  actions: RuleAction[];
  priority: number;
  enabled: boolean;
}

interface RuleCondition {
  type: 'intent' | 'entity' | 'state' | 'context' | 'event_type' | 'text_content';
  operator: 'equals' | 'contains' | 'startsWith' | 'endsWith' | 'matches' | 'exists' | 'notExists' | 'greaterThan' | 'lessThan';
  value: any;
  confidence?: number;
}

interface RuleAction {
  type: 'say' | 'ui_steps' | 'mode' | 'stop' | 'set_context' | 'store_entity';
  payload: any;
  delay?: number;
}

export class BrainDecisionEngine {
  private rules: DecisionRule[] = [];
  private conversationHistory = new Map<string, BrainEvent[]>();
  private contextStore = new Map<string, any>();

  constructor() {
    this.initializeDefaultRules();
    console.log('[Brain-Decision] Decision engine initialized');
  }

  /**
   * Process brain event and generate commands
   */
  async processEvent(event: BrainEvent): Promise<BrainCommand[]> {
    console.log(`[Brain-Decision] Processing event: ${event.type} from session ${event.session_id}`);

    try {
      // Validate event
      const validation = validationService.validateBrainEvent(event);
      if (!validation.valid) {
        console.error('[Brain-Decision] Invalid brain event:', validation.errors);
        return [];
      }

      // Store event in conversation history
      this.storeEvent(event);

      // Build decision context
      const context = this.buildContext(event);

      // Apply decision rules
      const matchedRules = this.matchRules(context);
      
      // Generate commands from matched rules
      const commands = await this.generateCommands(matchedRules, context);

      console.log(`[Brain-Decision] Generated ${commands.length} commands from ${matchedRules.length} matched rules`);
      return commands;

    } catch (error) {
      console.error('[Brain-Decision] Error processing event:', error);
      return [];
    }
  }

  /**
   * Initialize default decision rules
   */
  private initializeDefaultRules(): void {
    this.rules = [
      // User input processing rules
      {
        id: 'greeting_response',
        name: 'Greeting Response',
        conditions: [
          { type: 'event_type', operator: 'equals', value: 'user_input' },
          { type: 'text_content', operator: 'matches', value: /^(hello|hi|hey|good morning|good afternoon)/i }
        ],
        actions: [
          { 
            type: 'say', 
            payload: { 
              text: 'Hello! How can I help you today?', 
              interruptible: true 
            } 
          }
        ],
        priority: 100,
        enabled: true
      },

      // Question handling
      {
        id: 'question_response',
        name: 'Question Response',
        conditions: [
          { type: 'event_type', operator: 'equals', value: 'user_input' },
          { type: 'text_content', operator: 'contains', value: '?' }
        ],
        actions: [
          { 
            type: 'say', 
            payload: { 
              text: 'That\'s a good question. Let me help you with that.', 
              interruptible: true 
            } 
          }
        ],
        priority: 90,
        enabled: true
      },

      // STT transcript processing
      {
        id: 'stt_text_input',
        name: 'STT Text Input Processing',
        conditions: [
          { type: 'event_type', operator: 'equals', value: 'stt_final_transcript' }
        ],
        actions: [
          {
            type: 'ui_steps',
            payload: {
              flow_id: 'auto-form-fill',
              steps: [
                {
                  id: 'fill-search',
                  action: 'fill',
                  selector: 'input[type="text"], input[type="search"], [placeholder*="search"]',
                  value: '{{transcript}}',
                  timeout_ms: 3000
                }
              ],
              context: { source: 'stt' }
            }
          }
        ],
        priority: 80,
        enabled: true
      },

      // RPA step completion acknowledgment
      {
        id: 'rpa_completion_response',
        name: 'RPA Completion Response',
        conditions: [
          { type: 'event_type', operator: 'equals', value: 'rpa_step_completed' }
        ],
        actions: [
          {
            type: 'set_context',
            payload: { last_rpa_action: 'completed' }
          }
        ],
        priority: 70,
        enabled: true
      },

      // Error handling
      {
        id: 'error_response',
        name: 'Error Response',
        conditions: [
          { type: 'event_type', operator: 'equals', value: 'error' }
        ],
        actions: [
          { 
            type: 'say', 
            payload: { 
              text: 'I encountered an error. Let me try that again.', 
              interruptible: true 
            } 
          }
        ],
        priority: 200,
        enabled: true
      },

      // Session management
      {
        id: 'session_start',
        name: 'Session Start',
        conditions: [
          { type: 'event_type', operator: 'equals', value: 'session_created' }
        ],
        actions: [
          { 
            type: 'say', 
            payload: { 
              text: 'Session started. I\'m ready to help!', 
              interruptible: true 
            } 
          },
          {
            type: 'set_context',
            payload: { session_state: 'active' }
          }
        ],
        priority: 150,
        enabled: true
      }
    ];

    console.log(`[Brain-Decision] Initialized ${this.rules.length} default rules`);
  }

  /**
   * Store event in conversation history
   */
  private storeEvent(event: BrainEvent): void {
    const sessionId = event.session_id || 'default';
    
    if (!this.conversationHistory.has(sessionId)) {
      this.conversationHistory.set(sessionId, []);
    }
    
    const history = this.conversationHistory.get(sessionId)!;
    history.push(event);
    
    // Keep only last 50 events to prevent memory issues
    if (history.length > 50) {
      history.splice(0, history.length - 50);
    }
  }

  /**
   * Build decision context from event
   */
  private buildContext(event: BrainEvent): DecisionContext {
    const sessionId = event.session_id || 'default';
    const history = this.conversationHistory.get(sessionId) || [];
    
    // Extract entities and intent from event data
    const userIntent = this.extractIntent(event);
    const entities = this.extractEntities(event);
    
    return {
      session_id: sessionId,
      agent_id: event.agent_id || 'unknown',
      conversation_history: history,
      current_state: this.contextStore.get(sessionId) || {},
      user_intent: userIntent,
      entities: entities,
      metadata: {
        event_type: event.type,
        timestamp: event.timestamp
      }
    };
  }

  /**
   * Extract intent from event
   */
  private extractIntent(event: BrainEvent): string | undefined {
    const { type, data } = event;
    
    // Direct intent if provided
    if (data?.intent) {
      return data.intent;
    }
    
    // Infer intent from event type and content
    switch (type) {
      case 'user_input':
      case 'stt_final_transcript':
        const text = (data?.text || '').toLowerCase();
        
        if (text.includes('hello') || text.includes('hi')) return 'greeting';
        if (text.includes('help')) return 'help_request';
        if (text.includes('search') || text.includes('find')) return 'search';
        if (text.includes('fill') || text.includes('enter')) return 'form_fill';
        if (text.includes('?')) return 'question';
        if (text.includes('stop') || text.includes('cancel')) return 'stop';
        break;
        
      case 'rpa_step_completed':
        return 'automation_complete';
        
      case 'error':
        return 'error_occurred';
        
      default:
        return type;
    }
    
    return undefined;
  }

  /**
   * Extract entities from event
   */
  private extractEntities(event: BrainEvent): Record<string, any> {
    const entities: Record<string, any> = {};
    const { type, data } = event;
    
    // Extract transcript text
    if (type === 'stt_final_transcript' || type === 'user_input') {
      if (data?.text) {
        entities.transcript = data.text;
        
        // Extract potential values
        const numbers = data.text.match(/\d+/g);
        if (numbers) {
          entities.numbers = numbers.map(n => parseInt(n));
        }
        
        // Extract emails
        const emails = data.text.match(/\S+@\S+\.\S+/g);
        if (emails) {
          entities.emails = emails;
        }
      }
    }
    
    // Extract RPA step information
    if (type === 'rpa_step_generated') {
      if (data?.step) {
        entities.rpa_action = data.step.action;
        entities.rpa_selector = data.step.selector;
        entities.rpa_value = data.step.value;
      }
    }
    
    // Extract error information
    if (type === 'error') {
      if (data?.error) {
        entities.error_code = data.error.code;
        entities.error_message = data.error.message;
      }
    }
    
    return entities;
  }

  /**
   * Match rules against context
   */
  private matchRules(context: DecisionContext): DecisionRule[] {
    const matchedRules: DecisionRule[] = [];
    
    for (const rule of this.rules) {
      if (!rule.enabled) {
        continue;
      }
      
      const isMatch = this.evaluateConditions(rule.conditions, context);
      if (isMatch) {
        matchedRules.push(rule);
      }
    }
    
    // Sort by priority (higher priority first)
    matchedRules.sort((a, b) => b.priority - a.priority);
    
    console.log(`[Brain-Decision] Matched ${matchedRules.length} rules for context`);
    return matchedRules;
  }

  /**
   * Evaluate rule conditions
   */
  private evaluateConditions(conditions: RuleCondition[], context: DecisionContext): boolean {
    for (const condition of conditions) {
      if (!this.evaluateCondition(condition, context)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Evaluate single condition
   */
  private evaluateCondition(condition: RuleCondition, context: DecisionContext): boolean {
    let actualValue: any;
    
    // Get actual value based on condition type
    switch (condition.type) {
      case 'event_type':
        actualValue = context.metadata.event_type;
        break;
        
      case 'intent':
        actualValue = context.user_intent;
        break;
        
      case 'text_content':
        actualValue = context.entities?.transcript || '';
        break;
        
      case 'state':
        actualValue = context.current_state;
        break;
        
      case 'context':
        actualValue = context.current_state[condition.value.key] || undefined;
        break;
        
      case 'entity':
        actualValue = context.entities?.[condition.value] || undefined;
        break;
        
      default:
        console.warn(`[Brain-Decision] Unknown condition type: ${condition.type}`);
        return false;
    }
    
    // Evaluate based on operator
    return this.evaluateOperator(actualValue, condition.operator, condition.value);
  }

  /**
   * Evaluate condition operator
   */
  private evaluateOperator(actual: any, operator: string, expected: any): boolean {
    switch (operator) {
      case 'equals':
        return actual === expected;
        
      case 'contains':
        return typeof actual === 'string' && actual.includes(expected);
        
      case 'startsWith':
        return typeof actual === 'string' && actual.startsWith(expected);
        
      case 'endsWith':
        return typeof actual === 'string' && actual.endsWith(expected);
        
      case 'matches':
        return typeof actual === 'string' && new RegExp(expected).test(actual);
        
      case 'exists':
        return actual !== undefined && actual !== null;
        
      case 'notExists':
        return actual === undefined || actual === null;
        
      case 'greaterThan':
        return typeof actual === 'number' && actual > expected;
        
      case 'lessThan':
        return typeof actual === 'number' && actual < expected;
        
      default:
        console.warn(`[Brain-Decision] Unknown operator: ${operator}`);
        return false;
    }
  }

  /**
   * Generate commands from matched rules
   */
  private async generateCommands(matchedRules: DecisionRule[], context: DecisionContext): Promise<BrainCommand[]> {
    const commands: BrainCommand[] = [];
    
    for (const rule of matchedRules) {
      for (const action of rule.actions) {
        const command = await this.createCommand(action, context);
        if (command) {
          commands.push(command);
        }
        
        // Apply delay if specified
        if (action.delay && action.delay > 0) {
          await new Promise(resolve => setTimeout(resolve, action.delay));
        }
      }
    }
    
    return commands;
  }

  /**
   * Create command from action
   */
  private async createCommand(action: RuleAction, context: DecisionContext): Promise<BrainCommand | null> {
    try {
      const sessionId = context.session_id;
      
      switch (action.type) {
        case 'say':
          return {
            command_id: randomUUID(),
            session_id: sessionId,
            timestamp: new Date().toISOString(),
            type: 'say',
            payload: {
              text: this.interpolateTemplate(action.payload.text, context),
              interruptible: action.payload.interruptible !== false,
              ...action.payload
            }
          };
          
        case 'ui_steps':
          return {
            command_id: randomUUID(),
            session_id: sessionId,
            timestamp: new Date().toISOString(),
            type: 'ui_steps',
            payload: {
              flow_id: action.payload.flow_id,
              steps: this.interpolateSteps(action.payload.steps, context),
              context: { ...action.payload.context, ...context.entities }
            }
          };
          
        case 'mode':
          return {
            command_id: randomUUID(),
            session_id: sessionId,
            timestamp: new Date().toISOString(),
            type: 'mode',
            payload: {
              mode: action.payload.mode,
              confidence: action.payload.confidence || 0.8,
              reason: this.interpolateTemplate(action.payload.reason || '', context)
            }
          };
          
        case 'stop':
          return {
            command_id: randomUUID(),
            session_id: sessionId,
            timestamp: new Date().toISOString(),
            type: 'stop',
            payload: {
              reason: this.interpolateTemplate(action.payload.reason || '', context),
              graceful: action.payload.graceful !== false
            }
          };
          
        case 'set_context':
          // Update context store
          this.contextStore.set(context.session_id, {
            ...context.current_state,
            ...action.payload
          });
          return null; // Context changes don't generate commands
          
        case 'store_entity':
          // Store entity in context
          this.contextStore.set(context.session_id, {
            ...context.current_state,
            entities: {
              ...context.current_state.entities,
              ...action.payload
            }
          });
          return null; // Entity storage doesn't generate commands
          
        default:
          console.warn(`[Brain-Decision] Unknown action type: ${action.type}`);
          return null;
      }
      
    } catch (error) {
      console.error('[Brain-Decision] Error creating command:', error);
      return null;
    }
  }

  /**
   * Interpolate template strings with context data
   */
  private interpolateTemplate(template: string, context: DecisionContext): string {
    if (!template) return '';
    
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      switch (key) {
        case 'transcript':
          return context.entities?.transcript || '';
        case 'intent':
          return context.user_intent || '';
        case 'session_id':
          return context.session_id;
        case 'agent_id':
          return context.agent_id;
        default:
          return context.entities?.[key] || context.current_state?.[key] || match;
      }
    });
  }

  /**
   * Interpolate step templates with context data
   */
  private interpolateSteps(steps: any[], context: DecisionContext): any[] {
    return steps.map(step => {
      if (typeof step.value === 'string') {
        return {
          ...step,
          value: this.interpolateTemplate(step.value, context)
        };
      }
      return step;
    });
  }

  /**
   * Add custom rule
   */
  addRule(rule: DecisionRule): void {
    this.rules.push(rule);
    console.log(`[Brain-Decision] Added rule: ${rule.name}`);
  }

  /**
   * Remove rule by ID
   */
  removeRule(ruleId: string): boolean {
    const index = this.rules.findIndex(r => r.id === ruleId);
    if (index >= 0) {
      this.rules.splice(index, 1);
      console.log(`[Brain-Decision] Removed rule: ${ruleId}`);
      return true;
    }
    return false;
  }

  /**
   * Get decision statistics
   */
  getStats(): {
    total_rules: number;
    enabled_rules: number;
    active_sessions: number;
    total_events_processed: number;
    rules: Array<{ id: string; name: string; enabled: boolean; priority: number }>;
  } {
    const totalEvents = Array.from(this.conversationHistory.values())
      .reduce((sum, history) => sum + history.length, 0);
    
    return {
      total_rules: this.rules.length,
      enabled_rules: this.rules.filter(r => r.enabled).length,
      active_sessions: this.conversationHistory.size,
      total_events_processed: totalEvents,
      rules: this.rules.map(r => ({
        id: r.id,
        name: r.name,
        enabled: r.enabled,
        priority: r.priority
      }))
    };
  }

  /**
   * Clear session data
   */
  clearSession(sessionId: string): void {
    this.conversationHistory.delete(sessionId);
    this.contextStore.delete(sessionId);
    console.log(`[Brain-Decision] Cleared session: ${sessionId}`);
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    console.log('[Brain-Decision] Cleaning up decision engine...');
    this.conversationHistory.clear();
    this.contextStore.clear();
    this.rules = [];
  }
}

export default BrainDecisionEngine;