import type {
  PinRow,
  TypologyRow,
  CategoryRow,
  LocationRow,
  ImageType,
  GeoJsonPoint
} from '@/types/database'
import type { WeekSchedule } from '@/types/add-resource-draft'
import { z } from 'astro/zod'
import { resourceSchema } from '@/schemas/resource.server'

export type Resource = z.infer<typeof resourceSchema>

export type Pin = Pick<PinRow, 'id' | 'title' | 'category_id'> & {
  coordinates: {
    latitude: number
    longitude: number
  }
  typology_id: CategoryRow['typology_id']
  typology: TypologyRow['name']
  category: CategoryRow['name']
  color?: TypologyRow['color'] | null
  category_color?: CategoryRow['color'] | null
  typology_color?: TypologyRow['color'] | null
  icon?: CategoryRow['icon'] | null
}

export type FullResource = Pick<PinRow, 'id' | 'title' | 'description'> & {
  images: ImageType[]
  category: CategoryRow['name']
  category_id?: CategoryRow['id'] | null
  typology: TypologyRow['name']
  typology_id?: TypologyRow['id'] | null
  characteristics?: CategoryRow['name'] | null
  characteristics_ids?: string[]
  characteristics_list?: { id: string; name: CategoryRow['name'] }[]
  color?: string | null
  icon?: string | null
  location: LocationRow['name']
  coordinates: GeoJsonPoint
  access?: LocationRow['access']
  accessibility?: LocationRow['accessibility']
  status?: PinRow['status']
  networks?: { slug: string; name: string; value: string; icon?: string | null }[]
  has_opening_hours?: boolean
  opening_hours?: WeekSchedule | null
} & Pick<LocationRow, 'address' | 'postal_code' | 'email' | 'phone' | 'phone_area_code'>

export type ResourceSummaryData = {
  title?: I18nText | string | null
  category?: I18nText | string | null
  typology?: I18nText | string | null
  characteristics?: I18nText | string | null
  location?: string | null
  location_name?: string | null
  address?: string | null
  postal_code?: string | null
  coordinates?: { latitude: number; longitude: number } | GeoJsonPoint | null
  email?: string | null
  phone?: string | number | null
  phone_area_code?: string | number | null
  networks?: { slug: string; name?: string; value: string; icon?: string | null }[] | null
  access?: string | null
  accessibility?: boolean | null
  has_opening_hours?: boolean | null
  opening_hours?: WeekSchedule | null
  description?: I18nText | string | null
}

export type SuggestedResource = FullResource & {
  suggestion_id: string
  pin_id: string | null
  suggested_by_email?: string | null
  created_at: string
}

