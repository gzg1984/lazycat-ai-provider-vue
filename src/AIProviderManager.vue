<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type {
  AIProvider,
  AIProviderDraft,
  ProviderModelDiscoveryRequest,
  ProviderType,
} from './types'

const props = defineProps<{
  providers: AIProvider[]
  activeProvider: string
  discoveryMessage: string
  discoveryError: boolean
  ollamaUrl: string
  discoverModels: (request: ProviderModelDiscoveryRequest) => Promise<string[]>
}>()

const emit = defineEmits<{
  'update:activeProvider': [providerId: string]
  'provider-model-change': [providerId: string, model: string]
  'save-provider': [provider: AIProviderDraft]
  'remove-provider': [providerId: string]
}>()

const editorDialog = ref<HTMLDialogElement | null>(null)
const draft = ref<AIProviderDraft | null>(null)
const modelDiscoveryBusy = ref(false)
const editorMessage = ref('')
const editorError = ref(false)
const managerMessage = ref('')
const editorTitle = computed(() =>
  props.providers.some((provider) => provider.id === draft.value?.id)
    ? '编辑 Provider'
    : '添加 Provider')

function newDraft(type: ProviderType = 'cloud'): AIProviderDraft {
  const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `manual:${crypto.randomUUID()}`
    : `manual:${Date.now()}-${Math.random().toString(36).slice(2)}`
  const isLocal = type === 'local'
  return {
    id,
    name: isLocal ? '本地 Ollama' : '',
    type,
    base_url: isLocal ? props.ollamaUrl.trim() || 'http://ollama:11434' : '',
    model: '',
    models: [],
    api_key: '',
  }
}

async function openEditor(provider?: AIProvider) {
  managerMessage.value = ''
  editorMessage.value = ''
  editorError.value = false
  draft.value = provider
    ? {
        ...provider,
        type: provider.type || (provider.source === 'lazycat' ? 'lazycat' : 'cloud'),
        models: [...(provider.models || [provider.model])],
        api_key: '',
      }
    : newDraft()
  await nextTick()
  if (editorDialog.value && !editorDialog.value.open) editorDialog.value.showModal()
}

function closeEditor() {
  if (editorDialog.value?.open) editorDialog.value.close()
  else draft.value = null
}

function onEditorClose() {
  draft.value = null
}

function selectProviderType(type: ProviderType) {
  if (!draft.value) return
  draft.value.type = type
  if (type === 'local') {
    if (!draft.value.name || draft.value.name === '云端 Provider') draft.value.name = '本地 Ollama'
    if (!draft.value.base_url) draft.value.base_url = props.ollamaUrl.trim() || 'http://ollama:11434'
  } else if (type === 'cloud' && draft.value.name === '本地 Ollama') {
    draft.value.name = '云端 Provider'
  }
}

async function discoverProviderModels() {
  const current = draft.value
  if (!current || current.type === 'lazycat' || modelDiscoveryBusy.value) return
  modelDiscoveryBusy.value = true
  editorError.value = false
  editorMessage.value = '正在连接 Provider 并读取模型…'
  try {
    const models = await props.discoverModels({
      id: current.id,
      type: current.type,
      base_url: current.base_url.trim(),
      api_key: current.api_key.trim(),
    })
    current.models = models
    if (!models.includes(current.model)) current.model = models[0] || ''
    editorMessage.value = `连接成功，发现 ${models.length} 个模型。`
  } catch (error) {
    editorError.value = true
    editorMessage.value = `模型查询失败：${error instanceof Error ? error.message : '无法连接 Provider'}`
  } finally {
    modelDiscoveryBusy.value = false
  }
}

function saveDraft() {
  const current = draft.value
  if (!current || current.type === 'lazycat') return
  const provider: AIProviderDraft = {
    ...current,
    name: current.name.trim(),
    base_url: current.base_url.trim(),
    model: current.model.trim(),
    models: [...new Set([...(current.models || []), current.model.trim()].filter(Boolean))],
    api_key: current.api_key.trim(),
    api_key_set: Boolean(current.api_key.trim()) || Boolean(current.api_key_set),
  }
  if (!provider.name || !provider.base_url || !provider.model) return
  emit('save-provider', provider)
  managerMessage.value = 'Provider 已更新；保存设置后生效。'
  closeEditor()
}

function removeProvider(providerId: string) {
  emit('remove-provider', providerId)
  if (draft.value?.id === providerId) closeEditor()
}

function changeModel(providerId: string, event: Event) {
  emit('provider-model-change', providerId, (event.target as HTMLSelectElement).value)
}

function providerTypeLabel(type?: string) {
  if (type === 'lazycat') return '懒猫算力仓'
  if (type === 'local') return '本地'
  return '云端'
}
</script>

<template>
  <div class="provider-manager">
    <div class="provider-toolbar">
      <button type="button" class="button primary" @click="openEditor()">添加 Provider</button>
    </div>

    <p class="provider-notice" :class="{ error: discoveryError }" role="status" aria-live="polite">
      {{ discoveryMessage }}
    </p>
    <p v-if="managerMessage" class="provider-notice" role="status" aria-live="polite">
      {{ managerMessage }}
    </p>

    <div class="provider-list-heading">
      <h3>已添加 Provider</h3>
      <span>{{ providers.length }} 个</span>
    </div>
    <div v-if="!providers.length" class="provider-empty">
      <strong>还没有添加 Provider</strong>
      <span>算力仓模型会在后台自动发现；也可以添加云端或本地模型服务。</span>
    </div>
    <div class="provider-card-list">
      <article
        v-for="provider in providers"
        :key="provider.id"
        class="provider-card"
        :class="{ active: activeProvider === provider.id }"
      >
        <header class="provider-card-header">
          <label class="provider-choice">
            <input
              type="radio"
              name="active_ai_provider"
              :checked="activeProvider === provider.id"
              @change="emit('update:activeProvider', provider.id)"
            >
            <span>
              <strong>{{ provider.name }}</strong>
              <small>{{ providerTypeLabel(provider.type) }}<template v-if="provider.package_id"> · {{ provider.package_id }}</template></small>
            </span>
          </label>
          <div class="provider-actions">
            <button type="button" class="button mini" @click="openEditor(provider)">编辑</button>
            <button type="button" class="button mini danger" @click="removeProvider(provider.id)">删除</button>
          </div>
        </header>
        <p class="provider-endpoint">{{ provider.base_url }}</p>
        <div class="provider-model-row">
          <label class="provider-field">
            <span>当前模型 · {{ provider.models?.length || 1 }} 个可用</span>
            <select :value="provider.model" @change="changeModel(provider.id, $event)">
              <option v-for="model in (provider.models?.length ? provider.models : [provider.model])" :key="model" :value="model">{{ model }}</option>
            </select>
          </label>
          <span class="provider-credential">{{ provider.api_key_set ? 'API Key 已保存' : '无需 API Key' }}</span>
        </div>
        <small v-if="provider.runtime_status" class="provider-runtime">{{ provider.runtime_status }}</small>
      </article>
    </div>

    <Teleport to="body">
      <dialog
        v-if="draft"
        ref="editorDialog"
        class="provider-manager provider-editor-dialog"
        closedby="closerequest"
        aria-labelledby="provider-editor-heading"
        @close="onEditorClose"
      >
        <form class="provider-editor" aria-labelledby="provider-editor-heading" @submit.prevent="saveDraft">
          <header class="provider-editor-header">
            <div>
              <p class="provider-editor-kicker">{{ editorTitle === '编辑 Provider' ? '编辑连接' : '新建连接' }}</p>
              <h1 id="provider-editor-heading">{{ editorTitle }}</h1>
            </div>
            <button type="button" class="button mini" aria-label="关闭 Provider 编辑器" @click="closeEditor">关闭</button>
          </header>
          <fieldset class="provider-type-picker">
            <legend>Provider 类型</legend>
            <label class="provider-type-option" :class="{ selected: draft.type === 'cloud' }">
              <input type="radio" name="provider_type" value="cloud" :checked="draft.type === 'cloud'" @change="selectProviderType('cloud')">
              <span><strong>云端</strong><small>OpenAI-compatible API</small></span>
            </label>
            <label class="provider-type-option" :class="{ selected: draft.type === 'local' }">
              <input type="radio" name="provider_type" value="local" :checked="draft.type === 'local'" @change="selectProviderType('local')">
              <span><strong>本地</strong><small>Ollama 服务与本地模型</small></span>
            </label>
            <label class="provider-type-option provider-type-lazycat" :class="{ selected: draft.type === 'lazycat' }">
              <input type="radio" name="provider_type" value="lazycat" :checked="draft.type === 'lazycat'" @change="selectProviderType('lazycat')">
              <span><strong>懒猫算力仓</strong><small>自动发现已部署模型</small></span>
            </label>
          </fieldset>

          <div v-if="draft.type === 'lazycat'" class="lazycat-provider-flow">
            <div>
              <strong>从算力仓导入可用模型</strong>
              <p class="muted">系统会在后台定时查找并自动保存当前盒子可访问的模型部署，无需手动扫描或填写地址、密钥。</p>
            </div>
            <p class="provider-notice" :class="{ error: discoveryError }" role="status" aria-live="polite">
              {{ discoveryMessage }}
            </p>
          </div>

          <template v-else>
            <div class="provider-editor-fields">
              <label class="provider-field">
                <span>显示名称</span>
                <input v-model="draft.name" name="provider_name" required maxlength="100" autocomplete="off" autofocus>
              </label>
              <label class="provider-field provider-field-wide">
                <span>服务地址</span>
                <input v-model="draft.base_url" name="provider_base_url" type="url" required autocomplete="url" autocapitalize="none" spellcheck="false" :placeholder="draft.type === 'local' ? 'http://ollama:11434' : 'https://api.example.com/v1'">
              </label>
              <label class="provider-field provider-field-wide">
                <span>API Key <small>可选</small></span>
                <input v-model="draft.api_key" name="provider_api_key" type="password" autocomplete="new-password" :placeholder="draft.api_key_set ? '已保存；留空以保留现有密钥' : '无需认证时留空'">
              </label>
              <label v-if="draft.models.length" class="provider-field provider-field-wide">
                <span>默认模型</span>
                <select v-model="draft.model" required>
                  <option v-for="model in draft.models" :key="model" :value="model">{{ model }}</option>
                </select>
              </label>
              <label v-else class="provider-field provider-field-wide">
                <span>模型 ID</span>
                <input v-model="draft.model" name="provider_model" required maxlength="200" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="例如 qwen3:8b">
              </label>
            </div>
            <p class="provider-help">API Key 保存在宿主应用后端设置中，读取设置不会返回密钥明文。编辑时留空会保留原密钥。</p>
            <div class="provider-editor-actions">
              <button type="button" class="button" :disabled="modelDiscoveryBusy" @click="discoverProviderModels">
                {{ modelDiscoveryBusy ? '正在读取模型…' : '测试连接并获取模型' }}
              </button>
              <button type="button" class="button" @click="closeEditor">取消</button>
              <button type="submit" class="button primary">保存 Provider</button>
            </div>
            <p v-if="editorMessage" class="provider-notice" :class="{ error: editorError }" role="status" aria-live="polite">
              {{ editorMessage }}
            </p>
          </template>
        </form>
      </dialog>
    </Teleport>
  </div>
</template>
