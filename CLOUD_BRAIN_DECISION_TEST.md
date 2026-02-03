# Cloud Brain Decision Engine Test

## Overview
This test demonstrates the **real cloud brain decision engine** that analyzes brain events and returns commands to agents using rule-based logic, intent recognition, and context-aware decision making.

## Prerequisites
- Node.js 18+
- npm
- No external dependencies (fully self-contained test)

## Quick Start

### Run Cloud Brain Decision Test
```bash
cd cloud
npm install
npx ts-node src/test/CloudBrainTest.ts
```

## Expected Behavior

### Test Output:
```
KELEDON Cloud Brain Decision Engine Test
============================================================

✓ Test server started on port 3002

Testing basic event processing...
[Brain-Decision] Processing event: test_event from session test-session-1
[Brain-Decision] Matched 0 rules for context
[Brain-Decision] Generated 0 commands from 0 matched rules
✓ Processed basic event: test_event
✓ Generated 0 commands

Testing greeting response rule...
[Brain-Decision] Processing event: user_input from session test-session-2
[Brain-Decision] Matched 1 rules for context
[Brain-Decision] Generated 1 commands from 1 matched rules
✓ Greeting event processed: Hello, how are you?
✓ Generated say command: "Hello! How can I help you today?"

Testing STT processing rule...
[Brain-Decision] Processing event: stt_final_transcript from session test-session-3
[Brain-Decision] Matched 1 rules for context
[Brain-Decision] Generated 1 commands from 1 matched rules
✓ STT transcript processed: search for products
✓ Generated UI steps command with 1 steps

Testing RPA completion handling...
[Brain-Decision] Processing event: rpa_step_completed from session test-session-4
[Brain-Decision] Matched 1 rules for context
[Brain-Decision] Generated 0 commands from 1 matched rules
✓ RPA completion processed: fill-step-1
✓ Context updated (commands may not be generated for completion events)

Testing error handling...
[Brain-Decision] Processing event: error from session test-session-5
[Brain-Decision] Matched 1 rules for context
[Brain-Decision] Generated 1 commands from 1 matched rules
✓ Error event handled with response: "I encountered an error. Let me try that again."

Testing custom rules...
[Brain-Decision] Added rule: Custom Test Rule
[Brain-Decision] Processing event: custom_test_event from session test-session-6
[Brain-Decision] Matched 1 rules for context
[Brain-Decision] Generated 1 commands from 1 matched rules
✓ Custom rule added and triggered
✓ Custom command: "Custom rule triggered!"

Testing full integration...
✓ Integration test event processed
✓ Commands generated through integration: 1
✓ Stats updated: 1 new commands

TEST PASSED: Cloud brain decision engine working
Events processed: 6
Commands generated: 4
Decision engine stats: {
  "total_rules": 8,
  "enabled_rules": 8,
  "active_sessions": 6,
  "total_events_processed": 6,
  "rules": [...]
}
============================================================
```

## Observable Evidence

1. **Real Event Processing**: Brain events analyzed and decisions made
2. **Rule Matching**: Conditions evaluated against context and intent
3. **Command Generation**: Brain commands created for agent execution
4. **Intent Recognition**: User intent extracted from text and events
5. **Context Management**: Conversation history and session state tracked
6. **Dynamic Rule Addition**: Custom rules added at runtime

## Key Components

### BrainDecisionEngine
- Rule-based decision making with conditions and actions
- Intent recognition from various event types
- Context-aware decision making with history tracking
- Entity extraction and template interpolation
- Support for multiple command types (say, ui_steps, mode, stop)

### BrainCloudIntegration
- Socket.io integration for real-time agent communication
- Agent registration and session management
- Command history tracking and statistics
- Broadcast and heartbeat capabilities
- Error handling and acknowledgment

## Default Decision Rules

### Greeting Response
```json
{
  "conditions": [
    { "type": "event_type", "operator": "equals", "value": "user_input" },
    { "type": "text_content", "operator": "matches", "value": "/^(hello|hi|hey)/i" }
  ],
  "actions": [
    { "type": "say", "payload": { "text": "Hello! How can I help you today?" } }
  ]
}
```

### STT Text Input Processing
```json
{
  "conditions": [
    { "type": "event_type", "operator": "equals", "value": "stt_final_transcript" }
  ],
  "actions": [
    { 
      "type": "ui_steps", 
      "payload": {
        "flow_id": "auto-form-fill",
        "steps": [{ "action": "fill", "selector": "input[type='text']", "value": "{{transcript}}" }]
      }
    }
  ]
}
```

### Error Response
```json
{
  "conditions": [
    { "type": "event_type", "operator": "equals", "value": "error" }
  ],
  "actions": [
    { "type": "say", "payload": { "text": "I encountered an error. Let me try that again." } }
  ]
}
```

## Supported Event Types

- **user_input**: Text input from user via keyboard or STT
- **stt_final_transcript**: Final speech recognition results
- **rpa_step_completed**: RPA automation step completion
- **error**: System or processing errors
- **session_created**: New session initialization
- **custom_test_event**: Custom events for testing

## Supported Command Types

### Say Commands
```json
{
  "type": "say",
  "payload": {
    "text": "Response message",
    "interruptible": true,
    "voice": "default",
    "provider": "browser"
  }
}
```

### UI Steps Commands
```json
{
  "type": "ui_steps",
  "payload": {
    "flow_id": "automation-flow",
    "steps": [{ "action": "fill", "selector": "input", "value": "data" }],
    "context": { "source": "decision_engine" }
  }
}
```

### Mode Commands
```json
{
  "type": "mode",
  "payload": {
    "mode": "normal|safe|silent",
    "confidence": 0.8,
    "reason": "Context change"
  }
}
```

## Rule Conditions

### Event Type Matching
- `event_type` equals: Match specific event types
- `text_content` contains/startsWith/endsWith/matches: Text pattern matching
- `intent` equals: Match recognized user intent
- `entity` exists/contains: Check extracted entities

### Context Matching
- `state` equals: Check current session state
- `context` exists: Check context variables
- Custom conditions supported

## Success Criteria

- ✅ Brain events processed and validated
- ✅ Decision rules matched against context
- ✅ Commands generated based on rule actions
- ✅ Intent recognition from user input
- ✅ Entity extraction and template interpolation
- ✅ Session and conversation history tracked
- ✅ Custom rules added and executed
- ✅ Integration with cloud server working
- ✅ Real-time agent communication established

This demonstrates **real runtime behavior** advancing KELEDON V1 truth by implementing Step 4: Cloud decides and returns commands with observable decision making evidence.