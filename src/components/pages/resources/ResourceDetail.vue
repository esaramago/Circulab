<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { FullResource } from '@/types/domain/resource'
import { CONFIG } from '@/config'
import Grid from '@/components/ui/Grid.vue'
import ResourceSummary from '@/components/pages/resources/ResourceSummary.vue'
import ResourceMap from '@/components/pages/resources/ResourceMap.vue'
import { i18nDb } from '@/utils/i18nDb'
import { localizeHref } from '@/paraglide/runtime.js'
import { m } from '@/paraglide/messages.js'
import '@webawesome/button/button.js'
import '@webawesome/badge/badge.js'
import '@webawesome/card/card.js'
import '@webawesome/icon/icon.js'

const props = defineProps<{
  resource: FullResource
  relatedResources: FullResource[]
  canEdit?: boolean
}>()

const shareUrl = ref('')
const canNativeShare = ref(false)
const copied = ref(false)
const activeImageIndex = ref(0)

onMounted(() => {
  shareUrl.value = window.location.href
  canNativeShare.value = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
})

const coordinates = computed(() => {
  const coords = props.resource.coordinates
  if (!coords) return null
  if ('coordinates' in coords && Array.isArray(coords.coordinates) && coords.coordinates.length >= 2) {
    return {
      latitude: coords.coordinates[1],
      longitude: coords.coordinates[0],
    }
  }
  return null
})

const activeImage = computed(() => {
  return props.resource.images?.[activeImageIndex.value] || props.resource.images?.[0] || null
})

const gMapsURL = computed(() => {
  if (!coordinates.value) return undefined
  const titleStr = i18nDb(props.resource.title)
  const encodedName = encodeURIComponent(titleStr || '')
  return `https://maps.google.com/?q=${encodedName}&ll=${coordinates.value.latitude},${coordinates.value.longitude}`
})

async function handleCopyLink() {
  if (!shareUrl.value) return
  try {
    await navigator.clipboard.writeText(shareUrl.value)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    // Clipboard API unavailable
  }
}

async function handleNativeShare() {
  if (!canNativeShare.value) return
  try {
    await navigator.share({
      title: i18nDb(props.resource.title),
      text: i18nDb(props.resource.description) || undefined,
      url: shareUrl.value,
    })
  } catch {
    // User cancelled share dialog
  }
}
</script>

<template>
  <Grid direction="column" gap="2xl">
    <Grid justify="space-between" align="center" gap="m" wrap>
      <wa-button appearance="outlined" size="s" :href="localizeHref('/mapa')">
        <wa-icon slot="start" name="arrow-left"></wa-icon>
        {{ m['resources.back_to_map']() }}
      </wa-button>

      <Grid gap="s" align="center">
        <wa-button
          v-if="canNativeShare"
          appearance="outlined"
          size="s"
          @click="handleNativeShare"
        >
          <wa-icon slot="start" name="share-nodes"></wa-icon>
          {{ m['resources.share']() }}
        </wa-button>

        <wa-button
          v-if="shareUrl"
          appearance="outlined"
          size="s"
          @click="handleCopyLink"
        >
          <wa-icon slot="start" :name="copied ? 'check' : 'copy'"></wa-icon>
          {{ copied ? m['resources.link_copied']() : m['resources.copy_link']() }}
        </wa-button>

        <wa-button
          v-if="canEdit"
          variant="primary"
          size="s"
          :href="localizeHref(`/recursos/editar?id=${resource.id}`)"
        >
          <wa-icon slot="start" name="pen"></wa-icon>
          {{ m['map.edit']() }}
        </wa-button>
      </Grid>
    </Grid>

    <div>
      <h1>{{ i18nDb(resource.title) }}</h1>
      <p>
        <template v-if="resource.category">{{ i18nDb(resource.category) }}</template>
        <template v-if="resource.typology"> ({{ i18nDb(resource.typology) }})</template>
      </p>
      <Grid v-if="resource.characteristics_list && resource.characteristics_list.length > 0" gap="xs" wrap>
        <wa-badge v-for="char in resource.characteristics_list" :key="char.id" appearance="outlined">
          {{ i18nDb(char.name) }}
        </wa-badge>
      </Grid>
    </div>

    <Grid direction="column" gap="xs" v-if="coordinates">
      <Grid justify="space-between">
        <h2>{{ m['resources.location_heading']() }}</h2>
        <wa-button v-if="gMapsURL" appearance="outlined" :href="gMapsURL" target="_blank" rel="noopener noreferrer">
          <wa-icon slot="start" name="map-location-dot"></wa-icon>
          {{ m['map.open_google_maps']() }}
        </wa-button>
      </Grid>
      <ResourceMap
        :latitude="coordinates.latitude"
        :longitude="coordinates.longitude"
        :title="i18nDb(resource.title)"
        :color="resource.color"
        :icon="resource.icon"
      />
    </Grid>

    <Grid columns="50rem">

      <Grid direction="column" gap="xs">
        <h2>{{ m['resources.detail_heading']() }}</h2>
        <ResourceSummary :resource="resource" :show-header="false" />
      </Grid>

      <div v-if="resource.images && resource.images.length > 0" class="galery">
        <img
          v-if="activeImage"
          :src="CONFIG.images_url + 'pin-images/' + activeImage.url"
          :alt="i18nDb(resource.title)"
          class="galery__image"
        />
        <Grid v-if="resource.images.length > 1" gap="xs" wrap>
          <button
            v-for="(img, idx) in resource.images"
            :key="img.url"
            type="button"
            :class="{ 'is-active': idx === activeImageIndex }"
            @click="activeImageIndex = idx"
            class="galery__thumb"
          >
            <img
              :src="CONFIG.images_url + 'pin-images/' + img.url"
              :alt="i18nDb(resource.title)"
              loading="lazy"
            />
          </button>
        </Grid>
      </div>
    </Grid>

    <Grid direction="column" v-if="relatedResources.length > 0">
      <h2>{{ m['resources.related_title']() }}</h2>
      <Grid columns="20rem">
        <wa-card v-for="rel in relatedResources" :key="rel.id" appearance="filled">
          <img
            v-if="rel.images?.[0]"
            slot="media"
            :src="CONFIG.images_url + 'pin-images/' + rel.images[0].url"
            :alt="i18nDb(rel.title)"
            loading="lazy"
          />
          <div slot="header">
            <h3>{{ i18nDb(rel.title) }}</h3>
            <p>
              {{ i18nDb(rel.category) }}<template v-if="rel.typology"> ({{ i18nDb(rel.typology) }})</template>
            </p>
          </div>
          <p v-if="rel.location || rel.address">
            <wa-icon name="location-dot"></wa-icon>
            <span>
              <template v-if="rel.location">{{ rel.location }}</template>
              <template v-if="rel.location && rel.address">, </template>
              <template v-if="rel.address">{{ rel.address }}</template>
            </span>
          </p>
          <wa-button slot="footer" appearance="outlined" size="s" :href="localizeHref(`/recursos/${rel.id}`)">
            {{ m['resources.view_details']() }}
          </wa-button>
        </wa-card>
      </Grid>
    </Grid>
  </Grid>
</template>

<style scoped>
.galery__image {
  aspect-ratio: 4/3;
  object-fit: cover;

}
.galery__thumb {
  width: 8rem;
  opacity: .8;
  cursor: pointer;
  transition: all .2s;
  &:hover:not(.is-active) {
    opacity: 1;
  }
  > img {
    aspect-ratio: 1/1;
    object-fit: cover;
  }
  &.is-active {
    border: 2px solid var(--wa-color-brand-40);
    opacity: 1;
    cursor: default;
  }
}
</style>