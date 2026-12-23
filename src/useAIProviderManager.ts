import { onMounted, onUnmounted, ref, watch } from 'vue'
import type { AIProvider, AIProviderManagerOptions, ProviderModelDiscoveryRequest } from './types'

const DEFAULT_SYNC_INTERVAL_MS = 5 * 60 * 1000

export function useAIProviderManager(options: AIProviderManagerOptions) {
  const discoveryBusy = ref(false)
  const discoveryMessage = ref('应用启动后会自动查找懒猫算力仓，并每 5 分钟同步一次。')
  const discoveryError = ref(false)
  let timer: number | undefined
  let started = false

  function canSync() {
    return started &&
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      !options.settingsOpen.value
  }

  async function syncLazycatProviders(): Promise<boolean> {
    if (!canSync() || discoveryBusy.value) return false
    discoveryBusy.value = true
    discoveryError.value = false
    discoveryMessage.value = '正在后台查询懒猫算力仓中的可用模型…'
    try {
      const result = await options.api.discoverLazycat()
      if (!result.providers.length) {
        discoveryMessage.value = '暂未发现可用的懒猫算力仓模型；系统会继续在后台定时查找。'
        return false
      }

      const previousProviders = options.providers.value
      const previousActiveProvider = options.activeProvider.value
      const previousState = JSON.stringify(previousProviders)
      const preferred = result.preferred || result.providers[0]
      const discovered: AIProvider[] = result.providers.map((provider) => {
        const existing = previousProviders.find((item) => item.id === provider.id)
        return {
          ...provider,
          type: 'lazycat',
          models: provider.models?.length ? provider.models : [provider.model],
          name: existing?.name || provider.name,
          api_key: provider.api_key || existing?.api_key || '',
          api_key_set: Boolean(provider.api_key || existing?.api_key || existing?.api_key_set),
        }
      })
      const remaining = previousProviders.filter((existing) =>
        !result.providers.some((provider) => provider.id === existing.id))
      const mergedProviders = [...discovered, ...remaining]
      const shouldSelectPreferred = !previousActiveProvider && !options.legacyModel.value
      const activeProvider = shouldSelectPreferred ? preferred.id : previousActiveProvider
      options.providers.value = mergedProviders
      options.activeProvider.value = activeProvider

      const stateChanged = JSON.stringify(mergedProviders) !== previousState ||
        activeProvider !== previousActiveProvider
      if (stateChanged) {
        try {
          await options.api.persistProviders(mergedProviders, activeProvider)
        } catch (error) {
          options.providers.value = previousProviders
          options.activeProvider.value = previousActiveProvider
          throw error
        }
      }

      discoveryMessage.value = stateChanged
        ? `已在后台同步 ${result.providers.length} 个算力仓模型${shouldSelectPreferred ? `，并选择「${preferred.name}」` : ''}。`
        : `后台已同步 ${result.providers.length} 个算力仓模型；当前 Provider 选择未更改。`
      return true
    } catch (error) {
      discoveryError.value = true
      discoveryMessage.value = `算力仓后台查找失败：${error instanceof Error ? error.message : '无法连接懒猫算力仓'}。系统会稍后自动重试。`
      return false
    } finally {
      discoveryBusy.value = false
    }
  }

  function start() {
    if (started) return
    started = true
    if (canSync()) void syncLazycatProviders()
    timer = window.setInterval(() => {
      if (canSync()) void syncLazycatProviders()
    }, options.intervalMs ?? DEFAULT_SYNC_INTERVAL_MS)
  }

  function onVisibilityChange() {
    if (canSync()) void syncLazycatProviders()
  }

  async function discoverModels(request: ProviderModelDiscoveryRequest) {
    return options.api.discoverModels(request)
  }

  onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))
  onUnmounted(() => {
    document.removeEventListener('visibilitychange', onVisibilityChange)
    if (timer !== undefined) window.clearInterval(timer)
  })
  watch(options.settingsOpen, (isOpen) => {
    if (!isOpen) void syncLazycatProviders()
  })

  return {
    discoveryBusy,
    discoveryMessage,
    discoveryError,
    start,
    discoverModels,
    syncLazycatProviders,
  }
}
