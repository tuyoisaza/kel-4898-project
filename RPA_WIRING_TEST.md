# RPA StepExecutor → UI Steps Wiring Test

## Overview
This test demonstrates the **real RPA StepExecutor to UI steps wiring** using KELEDON contracts and Agent-Cloud connection for DOM automation.

## Prerequisites
- Node.js 18+
- npm
- Cloud server running on `http://localhost:3001`
- Chrome browser with extension loading enabled

## Quick Start

### 1. Start Cloud Server
```bash
cd cloud
npm install --production
npm run build
npm start
```

### 2. Build and Load Chrome Extension
```bash
cd agent
npm install
npm run build
```

Load `agent` folder as unpacked extension in Chrome (`chrome://extensions/`)

### 3. Run RPA Wiring Test
```bash
npx ts-node src/test/RPAWiringTest.ts
```

Navigate to any webpage and run the test to observe real DOM automation.

## Expected Behavior

### Test Output:
```
KELEDON RPA StepExecutor → UI Steps Wiring Test
Agent ID: rpa-test-agent-xxx
Cloud URL: http://localhost:3001

Testing connection and RPA initialization...
[Agent:rpa-test-agent-xxx] Connecting to cloud at http://localhost:3001
[Agent:rpa-test-agent-xxx] Session created: xxx
[RPA-Integration] RPA service initialized and connected to cloud
✓ Connected to cloud
✓ RPA integration initialized
✓ Session: xxx

Testing basic step execution...
[RPA-Integration] Step started: wait on 
[RPA-Integration] Step completed: wait_step_id - success (1005ms)
[Step Executed] wait_step_id: success (1005ms)
✓ Basic step executed successfully
✓ Step ID: wait_step_id
✓ Duration: 1005ms

Testing step sequence execution...
[RPA-Integration] Step started: navigate on 
[RPA-Integration] Step completed: navigate_step_id - success (250ms)
[RPA-Integration] Step started: wait_for on body
[RPA-Integration] Step completed: wait_for_step_id - success (150ms)
✓ Executed 3 steps in sequence
✓ Success rate: 3/3
✓ Total duration: 1405ms

Testing cloud integration...
[RPA-Integration] Step started: fill on input[type="text"], textarea...
[DOM-Automation] Executing action: type
[DOM-Automation] Action type completed: true (450ms)
[RPA-Integration] Step completed: fill_step_id - success (450ms)
✓ Cloud integration test step executed
✓ Step status: success
✓ Communication with cloud verified
✓ History updated: 4 steps

TEST PASSED: RPA StepExecutor → UI Steps wiring working
Executed steps: 4
Success rate: 100%
```

## Observable Evidence

1. **Real DOM Interaction**: Elements found, clicked, filled, and read in actual web pages
2. **Step Execution**: KELEDON RPA steps converted to Standard Action Format
3. **Content Script Integration**: Actions executed through Chrome extension content scripts
4. **Cloud Communication**: All steps and results communicated via Agent-Cloud connection
5. **Sequence Processing**: Multiple steps executed in order with proper flow control
6. **Error Handling**: Failed steps properly reported with detailed error information

## Key Components

### RPAStepExecutor
- Converts KELEDON RPA steps to Standard Action Format
- Validates step structure and parameters
- Executes actions through content script messaging
- Tracks execution history and statistics
- Handles retries and timeouts

### DOMAutomationContentScript
- Executes Standard Action Format in real DOM
- Supports multiple selector strategies (CSS, XPath, text, etc.)
- Handles all action types: click, type, read, navigate, wait, etc.
- Provides element state information
- Manages variable interpolation for workflows

### RPACloudIntegration
- Bridges RPA executor with Agent-Cloud connection
- Handles RPA commands from cloud (execute step, workflow, status)
- Sends execution results back to cloud
- Manages integration lifecycle
- Provides execution statistics

## Supported Actions

- **click**: Click DOM elements
- **type/fill**: Fill input fields with text
- **read**: Extract text or values from elements
- **navigate**: Navigate to URLs
- **wait**: Wait for specified duration
- **waitFor**: Wait for elements to appear
- **hover**: Hover over elements
- **select**: Select dropdown options
- **clear**: Clear input fields
- **scroll**: Scroll page or elements

## Example RPA Steps

```json
{
  "id": "step-1",
  "action": "navigate",
  "url": "https://example.com",
  "timeout_ms": 5000
}

{
  "id": "step-2", 
  "action": "fill",
  "selector": "input[name='q']",
  "value": "KELEDON test",
  "timeout_ms": 3000
}

{
  "id": "step-3",
  "action": "click", 
  "selector": "button[type='submit']",
  "timeout_ms": 2000
}
```

## Success Criteria

- ✅ RPA executor initializes with cloud connection
- ✅ KELEDON steps converted to Standard Action Format
- ✅ Actions executed in real DOM through content scripts
- ✅ Step results communicated via cloud connection
- ✅ Multiple steps executed in sequence
- ✅ Error handling and reporting working
- ✅ Execution history and statistics tracked

This demonstrates **real runtime behavior** advancing KELEDON V1 truth by implementing Step 5: Wire RPA StepExecutor → ui_steps with observable DOM automation evidence.