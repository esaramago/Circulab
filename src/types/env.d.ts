/// <reference path="../../.astro/types.d.ts" />
/// <reference types="astro/client" />

import type { AppUser } from '@/types/domain/user'
import type { Locale } from '@inlang/paraglide-js'

declare global {
  interface Window {
    umami?: {
      track: (eventName: string, eventData?: Record<string, string | number | boolean>) => void
    }
  }

  namespace App {
    interface Locals {
      user?: AppUser
      locale?: Locale
    }
  }
}
