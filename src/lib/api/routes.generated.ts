// OpenAPI 3.3.0 4ac101279c42a9d9353053e0e1f7713a09fcbf53761a3424c2c99b900fade487
export const endpoints = {
  "session": {
    "path": "/api/session",
    "method": "POST"
  },
  "createRun": {
    "path": "/api/runs",
    "method": "POST"
  },
  "getRun": {
    "path": "/api/runs/{id}",
    "method": "GET"
  },
  "advance": {
    "path": "/api/runs/{id}/advance",
    "method": "POST"
  },
  "answer": {
    "path": "/api/runs/{id}/answer",
    "method": "POST"
  },
  "cancel": {
    "path": "/api/runs/{id}/cancel",
    "method": "POST"
  },
  "getCheckpoint": {
    "path": "/api/checkpoints/{id}",
    "method": "GET"
  },
  "getPlan": {
    "path": "/api/plans/{id}",
    "method": "GET"
  },
  "preview": {
    "path": "/api/checkpoints/{id}/preview",
    "method": "POST"
  },
  "decide": {
    "path": "/api/checkpoints/{id}/decide",
    "method": "POST"
  },
  "reply": {
    "path": "/api/purchase-orders/{id}/reply",
    "method": "POST"
  },
  "receive": {
    "path": "/api/purchase-orders/{id}/receive",
    "method": "POST"
  },
  "pdf": {
    "path": "/api/purchase-orders/{id}/pdf",
    "method": "GET"
  },
  "retry": {
    "path": "/api/notifications/{id}/retry",
    "method": "POST"
  },
  "sample": {
    "path": "/api/price-documents/sample",
    "method": "POST"
  },
  "document": {
    "path": "/api/price-documents/{id}",
    "method": "GET"
  },
  "confirm": {
    "path": "/api/price-documents/{id}/confirm",
    "method": "POST"
  },
  "settings": {
    "path": "/api/settings",
    "method": "PATCH"
  },
  "reset": {
    "path": "/api/demo/reset",
    "method": "POST"
  },
  "health": {
    "path": "/api/health",
    "method": "GET"
  },
  "menus": {
    "path": "/api/menus",
    "method": "GET"
  },
  "inventory": {
    "path": "/api/inventory",
    "method": "GET"
  },
  "audit": {
    "path": "/api/audit",
    "method": "GET"
  },
  "orders": {
    "path": "/api/purchase-orders",
    "method": "GET"
  },
  "dashboard": {
    "path": "/api/dashboard",
    "method": "GET"
  },
  "analysis": {
    "path": "/api/plans/{id}/analysis",
    "method": "GET"
  }
} as const
