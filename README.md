# Lazycat AI Provider Vue

A reusable Vue 3 provider-management UI and lifecycle composable for harness-style
applications. It supports cloud OpenAI-compatible providers, local Ollama
providers, and providers automatically discovered from Lazycat AI Pod deployments.

This first version is source-first and expects a Vue 3 application with a Vue-aware
bundler such as Vite. It does not own the host application's settings dialog,
persistence format, routes, or inference pipeline. The package is currently a
local module prototype and has not yet been published to a package registry.

## Contents

- `AIProviderManager.vue`: Provider list, model selection, add/edit dialog, and
  model discovery controls.
- `useAIProviderManager`: Startup discovery, five-minute refresh, persistence
  callback, visibility handling, and status state.
- `types.ts`: Shared frontend data and API contracts.

## Installation

Once the standalone module has been published, install it from its GitHub
repository/tag and import the component and composable:

```ts
import {
  AIProviderManager,
  useAIProviderManager,
} from 'lazycat-ai-provider-vue'
```

For local development in this repository, it is available at
`modules/lazycat-ai-provider-vue/` and is linked through the root npm workspace.

## Integration

The host supplies provider state, a request adapter, and its own provider save
callback. `useAIProviderManager` handles discovery and merges only Lazycat
providers into the supplied state. Call `start()` after loading persisted
settings. The composable scans immediately and every five minutes while the
application page is visible; it resumes with a scan when the page becomes
visible again. It does not trigger requests while the host settings dialog is
open, avoiding accidental persistence of edits that are still in progress.

```ts
const manager = useAIProviderManager({
  providers,
  activeProvider,
  legacyModel,
  settingsOpen,
  api: {
    discoverLazycat: () => api.get('/api/ai/lazycat/providers'),
    persistProviders: (items, active) => api.saveProviders(items, active),
    discoverModels: (request) => api.discoverModels(request),
  },
})

// After loading provider settings:
manager.start()
```

Render the manager inside the host's model settings tab:

```vue
<AIProviderManager
  :providers="providers"
  :active-provider="activeProvider"
  :discovery-message="manager.discoveryMessage"
  :discovery-error="manager.discoveryError"
  :ollama-url="ollamaUrl"
  :discover-models="manager.discoverModels"
  @update:active-provider="activeProvider = $event"
  @provider-model-change="updateProviderModel"
  @save-provider="saveProviderDraft"
  @remove-provider="removeProvider"
/>
```

The host remains responsible for API-key persistence and redaction. Never
serialize an API key into a response sent to the browser.

## API contract

`AIProviderManagerAPI` has three host-supplied methods:

- `discoverLazycat()` returns `{ providers, preferred }` from the host backend.
- `persistProviders(providers, activeProvider)` saves the merged provider list.
- `discoverModels(request)` returns model IDs for a cloud or local provider.

The component does not call the Lazycat deployment API directly. The host
backend should make that request server-side, where it can derive the box host,
apply `LAZYCAT_AI_DEPLOYMENTS_URL`, and avoid browser CORS and credential
exposure concerns.

## Styling and dialogs

The stylesheet is included by the package entry point. It is namespaced under
`.provider-manager` and works without application-specific CSS. Hosts can
customize `--ai-provider-*` variables, including `--ai-provider-text`,
`--ai-provider-panel`, `--ai-provider-border`, `--ai-provider-accent`, and
`--ai-provider-muted`.

The editor uses a native modal `<dialog>` opened with `showModal()`, with a
visible close button and native Escape dismissal. The host does not need to add
a second focus trap or dialog role.

## Relationship to `lazycat-ai-provider`

The existing `lazycat-ai-provider` npm package is the framework-free Node.js
discovery client. This Vue package deliberately consumes the host backend API
instead of querying the AI Pod deployment API from the browser. Both packages
use the same deployment payload and provider-selection rules; the server-side
Go implementation is kept in the companion Go module because Go cannot import
the JavaScript package directly.
