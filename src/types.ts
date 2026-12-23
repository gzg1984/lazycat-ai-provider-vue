import type { Ref } from 'vue'

export type ProviderType = 'cloud' | 'local' | 'lazycat'

export interface AIProvider {
  id: string
  name: string
  base_url: string
  model: string
  type?: ProviderType
  models?: string[]
  api_key?: string
  api_key_set?: boolean
  source?: string
  package_id?: string
  runtime_status?: string
}

export interface AIProviderDraft extends AIProvider {
  type: ProviderType
  models: string[]
  api_key: string
}

export interface ProviderModelDiscoveryRequest {
  id: string
  type: Exclude<ProviderType, 'lazycat'>
  base_url: string
  api_key: string
}

export interface LazycatDiscoveryResult {
  providers: AIProvider[]
  preferred?: AIProvider | null
}

export interface AIProviderManagerAPI {
  discoverLazycat: () => Promise<LazycatDiscoveryResult>
  persistProviders: (providers: AIProvider[], activeProvider: string) => Promise<void>
  discoverModels: (request: ProviderModelDiscoveryRequest) => Promise<string[]>
}

export interface AIProviderManagerOptions {
  providers: Ref<AIProvider[]>
  activeProvider: Ref<string>
  legacyModel: Ref<string>
  settingsOpen: Ref<boolean>
  api: AIProviderManagerAPI
  intervalMs?: number
}
