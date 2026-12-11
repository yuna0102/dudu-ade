/** What the model is asked to return; positions are worked out here, never taken from the model. */
export const AI_BOARD_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    areas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          cards: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                kind: {
                  type: 'string',
                  enum: ['sticky', 'text', 'checklist', 'kanban', 'web', 'window']
                },
                text: { type: 'string' },
                columns: { type: 'array', items: { type: 'string' } },
                items: { type: 'array', items: { type: 'string' } },
                url: { type: 'string' }
              },
              required: ['kind']
            }
          }
        },
        required: ['name', 'cards']
      }
    },
    links: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          fromArea: { type: 'integer' },
          toArea: { type: 'integer' },
          rule: { type: 'string' }
        },
        required: ['fromArea', 'toArea', 'rule']
      }
    }
  },
  required: ['name', 'areas']
} as const
