import type { APIRoute } from 'astro'
import { createClient } from '@/utils/supabase'
import { userHasAccess } from '@/utils/userHasAccess'
import { i18nDb } from '@/utils/i18nDb'
import geojson from '@/utils/geojson'
import type { I18nText, Json } from '@/types/database'

interface PinExportRow {
  id: string
  title: string
  description: string | null
  status: string | null
  characteristics_ids: string[]
  created_date: string
  updated_date: string | null
  coordinates: unknown
  category: {
    name: I18nText | null
    typology: { name: I18nText | null } | null
  } | null
  location: {
    name: string | null
    address: string | null
    postal_code: string | null
    email: string | null
    phone: string | null
    phone_area_code: number | null
  } | null
}

function coordinatesToLatLng(value: any): string {
  if (!value) return ''
  return `${geojson.getLatitude(value)},${geojson.getLongitude(value)}`
}

export const GET: APIRoute = async ({ url, request, cookies, locals }) => {
  const user = locals.user

  if (!user || !userHasAccess(user, 'backoffice')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const supabase = createClient({ request, cookies })

  // Accept repeated (?categories=a&categories=b) or comma separated (?categories=a,b) ids
  const categoryIds = url.searchParams
    .getAll('categories')
    .flatMap((value) => value.split(','))
    .map((value) => value.trim())
    // Remove any empty strings resulting from trimming
    .filter(Boolean)

  let query = supabase
    .from('pins')
    .select(
      'id, title, description, status, characteristics_ids, created_date, updated_date, coordinates: get_geojson, category:categories(name, typology:typologies(name)), location:locations(name, address, postal_code, email, phone, phone_area_code)'
    )
    .order('created_date', { ascending: false })

  if (categoryIds.length > 0) {
    query = query.in('category_id', categoryIds)
  }

  const { data, error } = await query

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const pins = (data || []) as unknown as PinExportRow[]

  const headers = [
    'id',
    'title',
    'description',
    'status',
    'category',
    'typology',
    'characteristics_ids',
    'location_name',
    'address',
    'postal_code',
    'email',
    'phone',
    'coordinates_lat_lng',
    'created_date',
    'updated_date',
  ]

  const rows = pins.map((pin) => [
    pin.id,
    pin.title,
    pin.description,
    pin.status,
    i18nDb(pin.category?.name),
    i18nDb(pin.category?.typology?.name),
    (pin.characteristics_ids || []).join(' | '),
    pin.location?.name,
    pin.location?.address,
    pin.location?.postal_code,
    pin.location?.email,
    pin.location?.phone ? [pin.location.phone_area_code, pin.location.phone].filter(Boolean).join(' ') : '',
    coordinatesToLatLng(pin.coordinates),
    pin.created_date,
    pin.updated_date,
  ])

  const csv = toCsv(headers, rows)
  const date = new Date().toISOString()

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="pins-${date}.csv"`,
    },
  })
}

/**
 * Basic CSV sanitization. 
 * Values containing quotes, commas or line breaks are quoted and escaped.
 */
export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const escapeCell = (value: string | number | null | undefined): string => {
    const cell = value === null || value === undefined ? '' : String(value)
    if (/[",\r\n]/.test(cell)) {
      return `"${cell.replaceAll('"', '""')}"`
    }
    return cell
  }

  const lines = [headers, ...rows].map((row) => row.map(escapeCell).join(','))

  return lines.join('\r\n') + '\r\n'
}

