<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { i18n } from '../i18n'

const props = defineProps<{ disabled: boolean; pending: boolean }>()
const emit = defineEmits<{ scan: [code: string] }>()
const t = i18n.global.t
const video = ref<HTMLVideoElement>()
const active = ref(false)
const starting = ref(false)
const issue = ref('')
let stream: MediaStream | undefined
let generation = 0
let timer: number | undefined
let lastCode = ''
let facing = 'environment'

function stop() {
  generation++
  lastCode = ''
  window.clearTimeout(timer)
  stream?.getTracks().forEach((track) => track.stop())
  stream = undefined
  if (video.value) video.value.srcObject = null
  starting.value = active.value = false
}

function fail(key: string) {
  stop()
  issue.value = key
}

async function start(switching = false) {
  stop()
  if (!switching) lastCode = ''
  issue.value = ''
  if (!window.isSecureContext) return fail('secure')
  if (!navigator.mediaDevices?.getUserMedia) return fail('unavailable')
  const id = generation
  const side = switching
    ? facing === 'environment'
      ? 'user'
      : 'environment'
    : facing
  starting.value = true
  try {
    const { default: decode } = await import('jsqr')
    if (generation !== id) return
    const media = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: switching ? { exact: side } : { ideal: side } },
    })
    if (generation !== id) {
      media.getTracks().forEach((track) => track.stop())
      return
    }
    stream = media
    const track = media.getVideoTracks()[0]!
    facing = track.getSettings().facingMode || side
    track.onended = () => {
      if (id === generation) fail('unavailable')
    }
    const preview = video.value!
    preview.srcObject = media
    await preview.play()
    if (generation !== id) return
    starting.value = false
    active.value = true
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 480
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return fail('unavailable')
    let absentSince = 0
    function read() {
      if (generation !== id) return
      timer = window.setTimeout(read, 200)
      if (props.pending || preview.readyState < 2) return
      const w = preview.videoWidth
      const h = preview.videoHeight
      const size = Math.min(w, h)
      if (!size) return
      try {
        ctx!.drawImage(
          preview,
          (w - size) / 2,
          (h - size) / 2,
          size,
          size,
          0,
          0,
          480,
          480,
        )
        const result = decode(ctx!.getImageData(0, 0, 480, 480).data, 480, 480)
        if (!result) {
          absentSince ||= Date.now()
          if (Date.now() - absentSince > 1500) lastCode = ''
          return
        }
        absentSince = 0
        const code = result.data.trim().toLowerCase()
        if (code && code !== lastCode) {
          lastCode = code
          emit('scan', code)
        }
      } catch {
        fail('unavailable')
      }
    }
    read()
  } catch (e) {
    if (generation !== id) return
    if (e instanceof DOMException && e.name === 'NotAllowedError')
      fail('denied')
    else if (switching) {
      await start()
      if (active.value) issue.value = 'oneCamera'
    } else fail('unavailable')
  }
}

function hide() {
  if (document.hidden) stop()
}
watch(
  () => props.disabled,
  (disabled) => {
    if (disabled) stop()
  },
)
onMounted(() => document.addEventListener('visibilitychange', hide))
onUnmounted(() => {
  document.removeEventListener('visibilitychange', hide)
  stop()
})
</script>

<template>
  <div class="camera">
    <div v-show="active || starting" class="viewfinder">
      <video ref="video" muted playsinline :aria-label="t('scanner.camera')" />
      <div class="frame" aria-hidden="true"></div>
    </div>
    <div class="controls">
      <button
        v-if="!active && !starting"
        type="button"
        :disabled="disabled || pending"
        @click="start()"
      >
        {{ t('scanner.start') }}
      </button>
      <button v-else type="button" @click="stop">
        {{ t('scanner.stop') }}
      </button>
      <button
        v-if="active"
        type="button"
        :disabled="pending"
        @click="start(true)"
      >
        {{ t('scanner.switch') }}
      </button>
    </div>
    <p v-if="issue" role="alert">{{ t('scanner.' + issue) }}</p>
    <p v-else-if="active">{{ t('scanner.aim') }}</p>
  </div>
</template>

<style scoped>
.viewfinder {
  position: relative;
  margin: 0 auto 12px;
  max-width: 320px;
  aspect-ratio: 1;
  border-radius: 18px;
  overflow: hidden;
  background: #08070a;
}
video {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.frame {
  position: absolute;
  inset: 12%;
  border: 2px solid #d5c4ff;
  border-radius: 16px;
  box-shadow: 0 0 0 100vmax #100b214f;
}
.frame::after {
  content: '';
  position: absolute;
  inset: 5% 4% auto;
  height: 2px;
  background: #c5acff;
  box-shadow: 0 0 10px #be9fff;
  animation: scan 2s ease-in-out infinite alternate;
}
@keyframes scan {
  to {
    top: 95%;
  }
}
@media (prefers-reduced-motion: reduce) {
  .frame::after {
    animation: none;
  }
}
.controls {
  display: flex;
  gap: 8px;
}
button {
  flex: 1;
  padding: 10px;
  min-height: 46px;
  border-radius: 10px;
  border: 1px solid #bba8ff;
  background: #c4b5fd;
  color: #20152f;
  font: inherit;
  font-weight: bold;
  cursor: pointer;
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
p {
  font-size: 0.9rem;
  color: #c8c0da;
  margin: 10px 0 0;
}
[role='alert'] {
  color: #ffd498;
}
</style>
