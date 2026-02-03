# STT → Text Input Wiring Test

## Overview
This test demonstrates the **real STT (Speech-to-Text) to text_input RPA step generation** using KELEDON contracts and Agent-Cloud connection.

## Prerequisites
- Node.js 18+
- npm
- Cloud server running on `http://localhost:3001`

## Quick Start

### 1. Start Cloud Server
```bash
cd cloud
npm install --production
npm run build
npm start
```

### 2. Run STT Wiring Test
```bash
cd agent
npm install
npx ts-node src/test/STTWiringTest.ts
```

## Expected Behavior

### Test Output:
```
KELEDON STT → Text Input Wiring Test
Agent ID: stt-test-agent-xxx
Cloud URL: http://localhost:3001

Testing connection and STT initialization...
[Agent:stt-test-agent-xxx] Connecting to cloud at http://localhost:3001
[Agent:stt-test-agent-xxx] Session created: xxx
[STT-Integration] STT service initialized and connected to cloud
✓ Connected to cloud
✓ STT integration initialized
✓ Session: xxx

Testing audio processing...
[STT] Processing audio chunk 1 (final: false)
[STT] Partial: "test"
[STT-Integration] Partial transcript: "test"
[STT] Processing audio chunk 2 (final: true)
[STT] Final: "test input" (confidence: 0.95)
[STT-Integration] Final transcript: "test input"
✓ Processed 2 audio chunks
✓ Generated 2 transcripts
✓ Final transcript: "test input"

Testing text input RPA step generation...
[STT-Integration] Text input generated: { action: 'fill', selector: 'input[type="text"], textarea...', value: 'test input' }
[Step Generated] fill on input[type="text"], textarea...: "test input"
✓ Generated 1 RPA steps
✓ Step action: fill
✓ Step selector: input[type="text"], textarea...
✓ Step value: "test input"
✓ Step metadata: { source: 'stt', confidence: 0.95 }

Testing STT control commands...
✓ Commands processed successfully
✓ Status updated successfully

TEST PASSED: STT → Text Input wiring working
Generated RPA steps: 1
Transcripts processed: 2
```

## Observable Evidence

1. **Real Audio Processing**: Audio chunks processed and transcribed
2. **Partial Transcripts**: Real-time feedback during speech recognition
3. **Final Transcripts**: Complete speech recognition results
4. **RPA Step Generation**: Automatic text_input step creation from speech
5. **Cloud Integration**: All events communicated through Agent-Cloud connection
6. **Contract Validation**: All messages validated using KELEDON contracts

## Key Components

### STTService
- Processes audio chunks with sequence numbers
- Generates partial and final transcripts
- Creates text_input RPA steps from transcribed text
- Handles different input types (email, password, general text)

### STTCloudIntegration
- Bridges STT service with Agent-Cloud connection
- Sends transcripts and RPA steps to cloud
- Handles STT control commands from cloud
- Manages integration lifecycle

### Generated RPA Steps
```json
{
  "id": "uuid",
  "action": "fill",
  "selector": "input[type=\"text\"], textarea, [contenteditable=\"true\"]",
  "value": "test input",
  "timeout_ms": 5000,
  "metadata": {
    "source": "stt",
    "confidence": 0.95,
    "timestamp": "2026-02-03T20:15:00.000Z"
  }
}
```

## Success Criteria

- ✅ STT service initializes with cloud connection
- ✅ Audio chunks processed correctly
- ✅ Partial transcripts generated in real-time
- ✅ Final transcripts produced
- ✅ Text input RPA steps generated from speech
- ✅ All events communicated via cloud connection
- ✅ RPA steps follow KELEDON contracts

This demonstrates **real runtime behavior** advancing KELEDON V1 truth by implementing Step 3: Wire STT → text_input events with observable evidence.