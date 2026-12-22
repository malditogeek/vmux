import type { GetDisplayMedia } from './media.ts'

export const TOUCH_FIRST = '(pointer: coarse) and (hover: none)'

export type ScreenCaptureBrowser = { getDisplayMedia: GetDisplayMedia | undefined; touchFirst: boolean }

export function screenCaptureOf({ getDisplayMedia, touchFirst }: ScreenCaptureBrowser): GetDisplayMedia | undefined {
  return touchFirst ? undefined : getDisplayMedia
}
