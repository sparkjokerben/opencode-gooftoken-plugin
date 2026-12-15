import { Rpc } from '@opencode/plugin/rpc'

const emptyInput = { type: 'object', properties: {}, additionalProperties: false } as const

const challengeProperties = {
  authorizationUrl: { type: 'string' },
  userCode: { type: 'string' },
  expiresAt: { type: 'number' },
  intervalMs: { type: 'number' },
} as const

export const GoofTokenRpc = Rpc.define({
  id: 'gooftoken',
  methods: {
    status: {
      input: emptyInput,
      output: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          loggedIn: { type: 'boolean' },
          connected: { type: 'boolean' },
          loginPending: { type: 'boolean' },
          credentialSource: { type: 'string', enum: ['auto', 'manual', ''] },
        },
        required: ['text', 'loggedIn', 'connected', 'loginPending', 'credentialSource'],
        additionalProperties: false,
      },
    },
    usage: {
      input: {
        type: 'object',
        properties: { force: { type: 'boolean' } },
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text'],
        additionalProperties: false,
      },
    },
    models: {
      input: {
        type: 'object',
        properties: { refresh: { type: 'boolean' } },
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          ids: { type: 'array', items: { type: 'string' } },
          defaultModel: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
              },
              required: ['id', 'label'],
              additionalProperties: false,
            },
          },
        },
        required: ['text', 'ids', 'defaultModel', 'items'],
        additionalProperties: false,
      },
    },
    selectModel: {
      input: {
        type: 'object',
        properties: { model: { type: 'string' } },
        required: ['model'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          model: { type: 'string' },
        },
        required: ['text', 'model'],
        additionalProperties: false,
      },
    },
    search: {
      input: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          limit: { type: 'number' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text'],
        additionalProperties: false,
      },
    },
    loginStart: {
      input: emptyInput,
      output: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          ...challengeProperties,
        },
        required: ['text', 'authorizationUrl', 'userCode', 'expiresAt', 'intervalMs'],
        additionalProperties: false,
      },
    },
    loginPoll: {
      input: emptyInput,
      output: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['pending', 'authorized', 'expired', 'denied', 'cancelled', 'error'] },
          message: { type: 'string' },
          loggedIn: { type: 'boolean' },
          retryable: { type: 'boolean' },
          ...challengeProperties,
        },
        required: ['status', 'message', 'loggedIn', 'retryable', 'authorizationUrl', 'userCode', 'expiresAt', 'intervalMs'],
        additionalProperties: false,
      },
    },
    loginCancel: {
      input: emptyInput,
      output: {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text'],
        additionalProperties: false,
      },
    },
  },
  events: {},
})
