<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, shallowRef } from 'vue'
import L, { type Map as LeafletMap, TileLayer, Marker, DivIcon } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CONFIG } from '@/config'
import { MAP_LAYERS, $selectedLayerId } from '@/stores/map'
import { useStore } from '@nanostores/vue'
import isColorDark from '@/utils/isColorDark'

const props = defineProps<{
  latitude: number
  longitude: number
  title?: string
  color?: string | null
  icon?: string | null
}>()

const selectedLayerId = useStore($selectedLayerId)
const mapContainer = ref<HTMLElement | null>(null)
const mapInstance = shallowRef<LeafletMap | null>(null)

const pinSize = 32
const pinAnchor = pinSize / 2

async function fetchSvgIcon(iconName?: string | null): Promise<string> {
  if (!iconName) return ''
  if (iconName.trim().startsWith('<svg')) return iconName
  try {
    const res = await fetch(`${CONFIG.images_url}pin-images/${iconName}`)
    if (!res.ok) return ''
    return await res.text()
  } catch {
    return ''
  }
}

onMounted(async () => {
  if (!mapContainer.value) return

  const map = new L.Map(mapContainer.value, {
    center: [props.latitude, props.longitude],
    zoom: 16,
    scrollWheelZoom: false,
  })
  mapInstance.value = map

  const layerSettings = MAP_LAYERS.find((l) => l.id === selectedLayerId.value) || MAP_LAYERS[0]
  const options: Record<string, any> = {
    attribution: layerSettings.attribution,
    maxNativeZoom: 19,
    maxZoom: 22,
  }
  if (layerSettings.subdomains) {
    options.subdomains = layerSettings.subdomains
  }
  new TileLayer(layerSettings.url, options).addTo(map)

  const pinSvg = await fetchSvgIcon(props.icon)
  const isDark = props.color && isColorDark(props.color)
  const pinClass = isDark ? 'c-resource-pin c-resource-pin--dark' : 'c-resource-pin'
  const customStyle = props.color ? `background-color: ${props.color};` : ''

  const pinIcon = new DivIcon({
    html: `<div class="${pinClass}" style="${customStyle}">${pinSvg}</div>`,
    iconSize: [pinSize, pinSize],
    iconAnchor: [pinAnchor, pinAnchor],
  })

  const marker = new Marker([props.latitude, props.longitude], { icon: pinIcon })
  if (props.title) {
    marker.bindTooltip(props.title, {
      direction: 'top',
      offset: [0, -(pinAnchor / 1.2)],
    })
  }
  marker.addTo(map)
})

onBeforeUnmount(() => {
  mapInstance.value?.remove()
  mapInstance.value = null
})
</script>

<template>
  <div ref="mapContainer" class="c-resource-map"></div>
</template>

<style>
.c-resource-pin {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background-color: var(--wa-color-brand-40);
  border: 2px solid var(--wa-color-neutral-20);
  box-shadow: var(--wa-shadow-m);
  padding: 5px;
  box-sizing: border-box;
  color: #111;
}
.c-resource-pin--dark {
  color: #FFF;
}
.c-resource-pin svg {
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
}
</style>

<style scoped>
.c-resource-map {
  width: 100%;
  height: 32rem;
  border-radius: var(--wa-border-radius-l);
  overflow: hidden;
  z-index: 1;
}
</style>
