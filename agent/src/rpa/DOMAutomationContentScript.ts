/**
 * Content Script for DOM Automation
 * Executes Standard Action Format actions against real DOM elements
 */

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

interface ExecutionResult {
  success: boolean;
  actionId: string;
  output?: string;
  error?: string;
  durationMs: number;
  screenshot?: string;
  elementState?: {
    visible: boolean;
    enabled: boolean;
    selected: boolean;
    text?: string;
  };
}

class DOMAutomationEngine {
  private variables: Record<string, string> = {};

  constructor() {
    this.setupMessageListener();
    console.log('[DOM-Automation] Content script loaded and ready');
  }

  /**
   * Setup message listener for RPA actions
   */
  private setupMessageListener(): void {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.type === 'RPA_EXECUTE_ACTION') {
        this.executeAction(message.action)
          .then(result => sendResponse(result))
          .catch(error => sendResponse({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
            durationMs: 0
          }));
        
        // Keep message channel open for async response
        return true;
      }
    });
  }

  /**
   * Execute Standard Action Format action
   */
  async executeAction(action: StandardAction): Promise<ExecutionResult> {
    console.log(`[DOM-Automation] Executing action: ${action.type}`);
    
    const startTime = Date.now();

    try {
      let result: ExecutionResult;

      switch (action.type) {
        case 'click':
          result = await this.executeClick(action);
          break;
        
        case 'type':
          result = await this.executeType(action);
          break;
        
        case 'read':
          result = await this.executeRead(action);
          break;
        
        case 'navigate':
          result = await this.executeNavigate(action);
          break;
        
        case 'wait':
          result = await this.executeWait(action);
          break;
        
        case 'waitFor':
          result = await this.executeWaitFor(action);
          break;
        
        case 'scroll':
          result = await this.executeScroll(action);
          break;
        
        case 'hover':
          result = await this.executeHover(action);
          break;
        
        case 'select':
          result = await this.executeSelect(action);
          break;
        
        case 'clear':
          result = await this.executeClear(action);
          break;
        
        default:
          throw new Error(`Unsupported action type: ${action.type}`);
      }

      const duration = Date.now() - startTime;
      result.durationMs = duration;
      
      console.log(`[DOM-Automation] Action ${action.type} completed: ${result.success} (${duration}ms)`);
      return result;

    } catch (error) {
      const duration = Date.now() - startTime;
      const errorResult: ExecutionResult = {
        success: false,
        actionId: action.id,
        error: error instanceof Error ? error.message : 'Unknown error',
        durationMs: duration
      };

      console.error(`[DOM-Automation] Action ${action.type} failed:`, error);
      return errorResult;
    }
  }

  /**
   * Execute click action
   */
  private async executeClick(action: StandardAction): Promise<ExecutionResult> {
    const element = await this.findElement(action);
    if (!element) {
      throw new Error(`Element not found: ${this.getSelectorDescription(action)}`);
    }

    // Ensure element is visible and clickable
    this.ensureElementVisible(element);
    
    // Click the element
    element.click();
    
    // Wait a moment for any resulting changes
    await this.wait(100);

    return {
      success: true,
      actionId: action.id,
      elementState: this.getElementState(element)
    };
  }

  /**
   * Execute type/fill action
   */
  private async executeType(action: StandardAction): Promise<ExecutionResult> {
    const element = await this.findElement(action);
    if (!element) {
      throw new Error(`Element not found: ${this.getSelectorDescription(action)}`);
    }

    // Ensure element is an input field
    if (!this.isInputElement(element)) {
      throw new Error(`Element is not an input field: ${element.tagName}`);
    }

    // Focus and clear the field
    element.focus();
    element.value = '';

    // Type the value
    const value = this.interpolateVariables(action.value || '');
    element.value = value;

    // Trigger input events
    this.triggerInputEvents(element);

    return {
      success: true,
      actionId: action.id,
      output: value,
      elementState: this.getElementState(element)
    };
  }

  /**
   * Execute read action
   */
  private async executeRead(action: StandardAction): Promise<ExecutionResult> {
    const element = await this.findElement(action);
    if (!element) {
      throw new Error(`Element not found: ${this.getSelectorDescription(action)}`);
    }

    let output: string;

    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      output = element.value;
    } else {
      output = element.textContent || element.innerText || '';
    }

    // Save to variable if requested
    if (action.saveAs) {
      this.variables[action.saveAs] = output;
      console.log(`[DOM-Automation] Saved variable ${action.saveAs}: "${output}"`);
    }

    return {
      success: true,
      actionId: action.id,
      output: output.trim(),
      elementState: this.getElementState(element)
    };
  }

  /**
   * Execute navigate action
   */
  private async executeNavigate(action: StandardAction): Promise<ExecutionResult> {
    const url = this.interpolateVariables(action.url || '');
    
    if (!url) {
      throw new Error('URL is required for navigate action');
    }

    window.location.href = url;

    return {
      success: true,
      actionId: action.id,
      output: `Navigated to ${url}`
    };
  }

  /**
   * Execute wait action
   */
  private async executeWait(action: StandardAction): Promise<ExecutionResult> {
    const duration = action.duration || 1000;
    await this.wait(duration);

    return {
      success: true,
      actionId: action.id,
      output: `Waited ${duration}ms`
    };
  }

  /**
   * Execute waitFor element action
   */
  private async executeWaitFor(action: StandardAction): Promise<ExecutionResult> {
    const timeout = action.timeout || 5000;
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      const element = await this.findElement(action, false);
      if (element && this.isElementVisible(element)) {
        return {
          success: true,
          actionId: action.id,
          output: `Element found after ${Date.now() - startTime}ms`,
          elementState: this.getElementState(element)
        };
      }
      await this.wait(100);
    }

    throw new Error(`Element not found within ${timeout}ms: ${this.getSelectorDescription(action)}`);
  }

  /**
   * Execute scroll action
   */
  private async executeScroll(action: StandardAction): Promise<ExecutionResult> {
    const direction = action.scrollDirection || 'down';
    const amount = action.scrollAmount || 300;

    switch (direction) {
      case 'down':
        window.scrollBy(0, amount);
        break;
      case 'up':
        window.scrollBy(0, -amount);
        break;
      case 'right':
        window.scrollBy(amount, 0);
        break;
      case 'left':
        window.scrollBy(-amount, 0);
        break;
    }

    await this.wait(100);

    return {
      success: true,
      actionId: action.id,
      output: `Scrolled ${direction} by ${amount}px`
    };
  }

  /**
   * Execute hover action
   */
  private async executeHover(action: StandardAction): Promise<ExecutionResult> {
    const element = await this.findElement(action);
    if (!element) {
      throw new Error(`Element not found: ${this.getSelectorDescription(action)}`);
    }

    // Hover over element
    const event = new MouseEvent('mouseover', {
      view: window,
      bubbles: true,
      cancelable: true
    });
    element.dispatchEvent(event);

    await this.wait(100);

    return {
      success: true,
      actionId: action.id,
      elementState: this.getElementState(element)
    };
  }

  /**
   * Execute select action
   */
  private async executeSelect(action: StandardAction): Promise<ExecutionResult> {
    const element = await this.findElement(action);
    if (!element) {
      throw new Error(`Element not found: ${this.getSelectorDescription(action)}`);
    }

    if (!(element instanceof HTMLSelectElement)) {
      throw new Error(`Element is not a select element: ${element.tagName}`);
    }

    const value = this.interpolateVariables(action.value || '');
    
    // Find and select option
    for (const option of element.options) {
      if (option.value === value || option.text === value) {
        option.selected = true;
        break;
      }
    }

    // Trigger change event
    this.triggerChangeEvent(element);

    return {
      success: true,
      actionId: action.id,
      output: value,
      elementState: this.getElementState(element)
    };
  }

  /**
   * Execute clear action
   */
  private async executeClear(action: StandardAction): Promise<ExecutionResult> {
    const element = await this.findElement(action);
    if (!element) {
      throw new Error(`Element not found: ${this.getSelectorDescription(action)}`);
    }

    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      element.focus();
      element.value = '';
      this.triggerInputEvents(element);
    }

    return {
      success: true,
      actionId: action.id,
      elementState: this.getElementState(element)
    };
  }

  /**
   * Find DOM element using various selector strategies
   */
  private async findElement(action: StandardAction, throwOnError = true): Promise<Element | null> {
    if (!action.target) {
      if (throwOnError) {
        throw new Error('No target specified for action');
      }
      return null;
    }

    // Try different selector strategies in order of preference
    const strategies = [
      () => action.target.selector ? document.querySelector(action.target.selector) : null,
      () => action.target.testId ? document.querySelector(`[data-testid="${action.target.testId}"]`) : null,
      () => action.target.ariaLabel ? document.querySelector(`[aria-label="${action.target.ariaLabel}"]`) : null,
      () => action.target.xpath ? this.findByXPath(action.target.xpath) : null,
      () => action.target.text ? this.findByText(action.target.text) : null,
      () => action.target.coordinates ? this.findByCoordinates(action.target.coordinates) : null
    ];

    for (const strategy of strategies) {
      try {
        const element = strategy();
        if (element) {
          return element;
        }
      } catch (error) {
        // Continue to next strategy
      }
    }

    if (throwOnError) {
      throw new Error(`Element not found with any selector strategy: ${this.getSelectorDescription(action)}`);
    }
    return null;
  }

  /**
   * Find element by XPath
   */
  private findByXPath(xpath: string): Element | null {
    const result = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
    return result.singleNodeValue as Element;
  }

  /**
   * Find element by text content
   */
  private findByText(text: string): Element | null {
    const elements = document.querySelectorAll('*');
    for (const element of elements) {
      if (element.textContent === text || element.innerText === text) {
        return element;
      }
    }
    return null;
  }

  /**
   * Find element by coordinates
   */
  private findByCoordinates(coordinates: { x: number; y: number }): Element | null {
    return document.elementFromPoint(coordinates.x, coordinates.y);
  }

  /**
   * Get selector description for error messages
   */
  private getSelectorDescription(action: StandardAction): string {
    const target = action.target;
    if (!target) return 'no target';
    
    return target.selector || 
           target.testId || 
           target.xpath || 
           target.ariaLabel || 
           target.text || 
           'coordinates';
  }

  /**
   * Ensure element is visible
   */
  private ensureElementVisible(element: Element): void {
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    this.wait(100);
  }

  /**
   * Check if element is visible
   */
  private isElementVisible(element: Element): boolean {
    const style = window.getComputedStyle(element);
    return style.display !== 'none' && 
           style.visibility !== 'hidden' && 
           style.opacity !== '0';
  }

  /**
   * Check if element is an input field
   */
  private isInputElement(element: Element): boolean {
    return element instanceof HTMLInputElement || 
           element instanceof HTMLTextAreaElement ||
           element.hasAttribute('contenteditable');
  }

  /**
   * Get element state
   */
  private getElementState(element: Element): any {
    const style = window.getComputedStyle(element);
    
    return {
      visible: this.isElementVisible(element),
      enabled: !(element instanceof HTMLInputElement && element.disabled),
      selected: element instanceof HTMLOptionElement ? element.selected : false,
      text: element.textContent?.substring(0, 100),
      tagName: element.tagName,
      type: (element as HTMLInputElement).type || undefined
    };
  }

  /**
   * Trigger input events
   */
  private triggerInputEvents(element: Element): void {
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /**
   * Trigger change event
   */
  private triggerChangeEvent(element: Element): void {
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /**
   * Interpolate variables in template string
   */
  private interpolateVariables(template: string): string {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return this.variables[key] || match;
    });
  }

  /**
   * Wait for specified duration
   */
  private wait(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Initialize DOM automation engine
new DOMAutomationEngine();