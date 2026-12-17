import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { computed, ref } from 'vue'
import {
  canRetryMessage,
  failureFromError,
  failureText,
  friendlyChatError,
  messageFailure,
  normalizeFailure
} from '../src/components/Apps/ChatAi/utils/failurePresentation.js'

const t = (key) => key
const uploadError = (code, status = 400) => ({
  chatAiStage: 'preparing',
  code: 'ERR_BAD_REQUEST',
  response: { status, data: { code, detail: 'Internal diagnostic' } }
})

test('Kael upload validation errors take precedence over Axios codes and HTTP 413', () => {
  for (const [code, status, key] of [
    ['artifact_sensitive', 400, 'ChatAIAttachmentSensitive'],
    ['artifact_text_too_large', 413, 'ChatAIAttachmentTextTooLarge'],
    ['artifact_invalid_encoding', 400, 'ChatAIAttachmentInvalidEncoding'],
    ['artifact_store_failed', 500, 'ChatAIAttachmentStorageFailed'],
    ['artifact_type_mismatch', 400, 'ChatAIAttachmentTypeMismatch'],
    ['invalid_image', 400, 'ChatAIAttachmentInvalidImage'],
    ['artifact_unavailable', 409, 'ChatAIAttachmentUnavailable'],
    ['artifact_too_large', 413, 'UploadFileTooLarge'],
    ['message_too_large', 400, 'ChatAIFailureInputTooLarge'],
    [undefined, 413, 'ChatAIFailureInputTooLarge']
  ]) {
    assert.equal(friendlyChatError(uploadError(code, status), t), key)
  }
  assert.equal(friendlyChatError({ code: 'artifact_sensitive' }, t), 'ChatAIAttachmentSensitive')
  assert.equal(
    friendlyChatError(uploadError('conversation_busy', 409), t),
    'ChatAIConversationBusy'
  )
  assert.equal(failureFromError(uploadError('model_timeout')).code, 'model_timeout')
  assert.equal(failureFromError({ code: 'ERR_NETWORK' }).code, 'interrupted')
})

test('a context overflow explains how to reduce input without retrying the same prompt', () => {
  const code = 'model_context_exceeded'
  const failure = { code, stage: 'model', next_action: 'reduce_input' }
  for (const message of [{ failure }, { error_code: code }]) {
    assert.equal(canRetryMessage(message), false)
    assert.deepEqual(failureText(messageFailure(message), t), {
      reason: 'ChatAIFailureModelContextExceeded',
      action: 'ChatAIFailureReduceInput'
    })
  }
  assert.equal(
    friendlyChatError(uploadError(code), t),
    'ChatAIFailureModelContextExceeded ChatAIFailureReduceInput'
  )
  const afterWrite = messageFailure({
    failure: { ...failure, completed_steps: [{ status: 'success', method: 'POST' }] }
  })
  assert.equal(
    failureText(afterWrite, t).action,
    'ChatAIFailureReduceInput ChatAIFailureReviewCompleted'
  )
  assert.equal(canRetryMessage({ error_code: 'model_timeout' }), true)
})

test('a rejected file leaves the draft intact and removes the optimistic exchange before notifying', async () => {
  const source = await readFile(
    new URL('../src/components/Apps/ChatAi/composables/useChatAi.js', import.meta.url),
    'utf8'
  )
  const conversation = { id: 'current', kind: 'general' }
  const file = new File(['x = 123\n'.repeat(12800)], 'main.py', { type: 'text/plain' })
  const deps = {
    computed,
    ref,
    onBeforeUnmount() {},
    normalizeFailure,
    async streamConversationMessage(id, content, options) {
      assert.equal(options.files[0].size, 100 * 1024)
      throw uploadError('artifact_sensitive')
    },
    listConversations: async () => [conversation],
    listConversationMessages: async () => []
  }
  const useChatAi = new Function(
    ...Object.keys(deps),
    source
      .replace(/^import [\s\S]*? from .*$/gm, '')
      .replace('export function useChatAi', 'return function useChatAi')
  )(...Object.values(deps))
  const errors = []
  const chat = useChatAi({
    onError(error) {
      assert.equal(chat.messages.value.length, 0)
      assert.deepEqual(chat.traces.value, {})
      errors.push(friendlyChatError(error, t))
    }
  })
  chat.conversations.value = [conversation]
  chat.activeConversationId.value = conversation.id
  const sent = await chat.sendMessage('Explain this script', [], {
    files: [file],
    onAccepted: () => assert.fail('Rejected upload should not clear the draft')
  })
  assert.equal(sent, false)
  assert.deepEqual(errors, ['ChatAIAttachmentSensitive'])
  assert.equal(chat.busy.value, false)
})
