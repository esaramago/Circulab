<script setup lang="ts">
import { onMounted, ref, watch, computed, shallowRef } from 'vue'
import L, { type Map as LeafletMap, TileLayer, Marker, DivIcon, type TooltipOptions } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import ResourcePopup from './ResourcePopup.vue'
import type { Pin } from '@/types/domain/resource.ts'
import { CONFIG } from '@/config'
import { useStore } from '@nanostores/vue'
import { $selectedLayerId, MAP_LAYERS, selectLayer, $mapFilters, $mapView } from '@/stores/map'
import '@webawesome/button/button.js'
import '@webawesome/dropdown/dropdown.js'
import '@webawesome/dropdown-item/dropdown-item.js'
import '@webawesome/icon/icon.js'
import { actions } from 'astro:actions'
import isColorDark from '@/utils/isColorDark'
import { i18nDb } from '@/utils/i18nDb'

const selectedLayerId = useStore($selectedLayerId)
const filters = useStore($mapFilters)
const mapView = useStore($mapView)

const pins = ref<Pin[]>([])
const mapContainer = ref<HTMLElement | null>(null)
const activePin = ref<Pin | null>(null)
const mapInstance = shallowRef<LeafletMap | null>(null)
const markersLayer = shallowRef<L.MarkerClusterGroup | null>(null)
const activeTileLayer = shallowRef<TileLayer | null>(null)


// Compute filtered pins
const filteredPins = computed(() => {
  return pins.value.filter((pin: Pin) => {
    // Search filter
    if (filters.value.search && !i18nDb(pin.title).toLowerCase().includes(filters.value.search.toLowerCase())) {
      return false
    }
    // Typology filter
    if (filters.value.typology && pin.typology_id !== filters.value.typology) {
      return false
    }
    // Category filter
    if (filters.value.category && pin.category_id !== filters.value.category) {
      return false
    }
    // If characteristic filter is applied but pin doesn't have it, filter out
    // (Note: characteristic filtering would need characteristic data on the pin)
    return true
  })
})

const tooltipSize = 24
const tooltipAnchor = tooltipSize / 2

const tooltipOptions = {
  direction: 'top',
  offset: [0, -(tooltipAnchor / 1.5)],
  className: 'c-tooltip'
} as TooltipOptions

function updateTileLayer(layerId: string) {
  if (!mapInstance.value) return

  const layerSettings = MAP_LAYERS.find(l => l.id === layerId) || MAP_LAYERS[0]

  if (activeTileLayer.value) {
    mapInstance.value.removeLayer(activeTileLayer.value)
  }

  const options: Record<string, any> = {
    attribution: layerSettings.attribution,
    maxNativeZoom: 19,
    maxZoom: 22,
  }

  if (layerSettings.subdomains) {
    options.subdomains = layerSettings.subdomains
  }

  const newTileLayer = new TileLayer(layerSettings.url, options)

  newTileLayer.addTo(mapInstance.value)
  activeTileLayer.value = newTileLayer
}

// Watch for layer changes in the store
watch(selectedLayerId, (newLayerId) => {
  updateTileLayer(newLayerId)
})

// Watch for filter changes and update markers
watch(filteredPins, (newPins) => {
  if (mapInstance.value && markersLayer.value) {
    addPins(newPins, mapInstance.value, markersLayer.value)
  }
}, { deep: true })

// Invalidate Leaflet map size when toggling back to map view
watch(mapView, (newView) => {
  if (newView === 'map' && mapInstance.value) {
    setTimeout(() => {
      mapInstance.value?.invalidateSize()
    }, 100)
  }
})

const svgCache = new Map<string, string>()
const pendingSvgFetches = new Map<string, Promise<string>>()

async function getSvgContent(iconName: string): Promise<string> {
  if (!iconName) return ''
  if (iconName.trim().startsWith('<svg')) {
    return iconName
  }
  if (svgCache.has(iconName)) {
    return svgCache.get(iconName)!
  }
  if (pendingSvgFetches.has(iconName)) {
    return pendingSvgFetches.get(iconName)!
  }

  const fetchPromise = (async () => {
    try {
      const url = `${CONFIG.images_url}pin-images/${iconName}`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const svgText = await res.text()
      svgCache.set(iconName, svgText)
      return svgText
    } catch (err) {
      console.error(`Failed to fetch SVG icon: ${iconName}`, err)
      return ''
    } finally {
      pendingSvgFetches.delete(iconName)
    }
  })()

  pendingSvgFetches.set(iconName, fetchPromise)
  return fetchPromise
}

async function fetchSvgIcons(pins: Pin[]) {
  const uniqueIcons = Array.from(new Set(pins.map(p => p.icon).filter(Boolean))) as string[]
  await Promise.all(uniqueIcons.map(icon => getSvgContent(icon)))
}

function getSvgFromCache(iconName: string | null | undefined): string {
  if (!iconName) return ''
  return svgCache.get(iconName) || (iconName.trim().startsWith('<svg') ? iconName : '')
}

onMounted(async () => {
  if (!mapContainer.value) return

  const map = new L.Map(mapContainer.value, {
    center: [38.74, -9.14], // Lisboa coordinates
    zoom: 14,
  })
  
  mapInstance.value = map
  
  // Initialize the active tile layer
  updateTileLayer(selectedLayerId.value)
  
  // Create markers cluster layer with custom aggregated pin template
  const layer = L.markerClusterGroup({
    showCoverageOnHover: false,
    iconCreateFunction: (cluster) => {
      const childCount = cluster.getChildCount()
      let sizeClass = ''
      if (childCount >= 100) {
        sizeClass = 'c-pin--cluster--xl'
      } else if (childCount >= 10) {
        sizeClass = 'c-pin--cluster--l'
      }

      return new DivIcon({
        html: `<div class="c-pin c-pin--cluster ${sizeClass}"><span>${childCount}</span></div>`,
        iconSize: [tooltipSize, tooltipSize],
        iconAnchor: [tooltipAnchor, tooltipAnchor]
      })
    }
  })
  layer.addTo(map)
  markersLayer.value = layer

  const { data: mapPins } = await actions.getPins({}) as { data: Pin[] }

  pins.value = mapPins
  
  // Add initial pins
  addPins(filteredPins.value, map, layer)
})

async function addPins(pins: Pin[], map: LeafletMap, layer: L.MarkerClusterGroup) {
  await fetchSvgIcons(pins)
  layer.clearLayers()
  const markers: Marker[] = []
  pins.forEach(pin => {
    const marker = createPinMarker(pin)
    if (marker) {
      markers.push(marker)
    }
  })
  layer.addLayers(markers)
}

function createPinMarker(pin: Pin): Marker | null {
  if (!pin?.coordinates) return null

  const pinColor = (filters.value.typology && pin.category_color) ? pin.category_color : pin.typology_color
  const isDark = pinColor && isColorDark(pinColor)
  const pinClass = isDark ? 'c-pin c-pin--dark' : 'c-pin'
  const customStyle = pinColor ? `background-color: ${pinColor};` : ''
  const pinSvg = pin.icon ? getSvgFromCache(pin.icon) : ''
  const pinIcon = new DivIcon({
    html: `<div class="${pinClass}" style="${customStyle}">${pinSvg}</div>`,
    iconSize: [tooltipSize, tooltipSize],
    iconAnchor: [tooltipAnchor, tooltipAnchor]
  })

  const tooltipContent = `
    ${i18nDb(pin.title)}<br>
    <small>${i18nDb(pin.typology)} - ${i18nDb(pin.category)}</small>
  `
  const marker = new Marker([
    pin.coordinates?.latitude,
    pin.coordinates?.longitude],
    { icon: pinIcon })
  .bindTooltip(tooltipContent, tooltipOptions)

  marker.on('click', () => {
    const typologyName = i18nDb(pin.typology, 'en') || String(pin.typology_id)
    const typologySlug = typologyName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    const eventName = `pin-click-${typologySlug}`.slice(0, 50)

    window.umami?.track(eventName, {
      id: pin.id,
      title: i18nDb(pin.title),
      typology: i18nDb(pin.typology),
      category: i18nDb(pin.category),
    })
    showPopup(pin)
  })

  return marker
}
function showPopup(pin: Pin) {
  activePin.value = pin // set active pin
}
</script>

<template>
  <div v-show="mapView === 'map'" class="c-map-container">

    <div ref="mapContainer" id="map"></div>
    
    <div class="map-actions">
      <wa-dropdown placement="bottom-end">
        <wa-button slot="trigger" size="m" variant="neutral">
          <wa-icon name="layer-group" label="Layers"></wa-icon>
        </wa-button>
        <wa-dropdown-item
          v-for="layer in MAP_LAYERS"
          :key="layer.id"
          :checked="selectedLayerId === layer.id"
          @click="selectLayer(layer.id)"
          :class="{ 'is-active': selectedLayerId === layer.id }"
        >
          {{ layer.name }}
        </wa-dropdown-item>
      </wa-dropdown>
    </div>

    <ResourcePopup :open="activePin !== null" :resourceId="activePin?.id ?? null" @close="activePin = null" />
  </div>
</template>

<style>
.c-pin {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--wa-space-2xs);
  box-shadow: var(--wa-shadow-s);
  background-color: var(--wa-color-neutral-60);
  border-radius: var(--wa-border-radius-circle);
  border: 2px solid #FFF;
  font-size: var(--wa-font-size-xs);
  font-weight: var(--wa-font-weight-semibold);
  color: var(--wa-color-neutral-30);
  text-align: center;
  line-height: 1;
  transition: transform 160ms ease;
  fill: var(--wa-color-neutral-10);
  &:hover {
    transform: scale(1.2);
  }
}
.c-pin--dark {
  fill: #FFF;
}
.c-pin--cluster {
  opacity: 0.8;
  border: 3px solid var(--wa-color-neutral-70);
  outline: 3px solid var(--wa-color-neutral-80);
  color: #FFF;
  font-weight: 600;
  font-size: var(--wa-font-size-s);
}
.c-pin--cluster--l {
  border-width: 4px;
  outline-width: 4px;
}
.c-pin--cluster--xl {
  border-width: 6px;
  outline-width: 6px;
}
.leaflet-container {
  font-family: inherit;
}
.c-pin svg,
.c-pin__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
}
.leaflet-marker-icon {
  border: none !important;
  background-color: transparent !important;
}
.c-tooltip {
  padding: var(--wa-space-2xs) var(--wa-space-xs);
  font-size: var(--wa-font-size-xs);
  background-color: #FFF;
  line-height: 1;
  opacity: 1 !important;
  font-weight: var(--wa-font-weight-semibold);
  border-color: var(--wa-color-neutral-90);
  border-radius: var(--wa-border-radius-m);
  box-shadow: var(--wa-shadow-m);
  &::before {
    display: none;
  }
}
</style>
<style scoped>
#map {
  position: relative;
  flex: 1;
  overflow: hidden;
  border-radius: var(--wa-border-radius-l);
}
.map-actions {
  position: absolute;
  inset-inline-end: 2rem;
  inset-block-start: 2rem;
  z-index: 1001;

  wa-button::part(base) {
    border-radius: var(--wa-border-radius-s);
    border: 2px solid var(--wa-color-brand-40);
  }
  .is-active {
    color: var(--wa-color-neutral-20);
    background-color: var(--wa-color-neutral-90);
  }
}
.c-map-container {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
}
</style>
