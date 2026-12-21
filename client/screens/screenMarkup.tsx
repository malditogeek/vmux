import type { VNode } from 'preact'
import { prerender } from 'preact-iso'
import { Faq } from './Faq.tsx'
import { Home } from './Home.tsx'

const MARK_LEFT_FOR_HYDRATION = '<script type="isodata"></script>'
const nothing = () => {}

export function homeMarkup(): Promise<string> {
  return markupOf(<Home onStart={nothing} onJoin={nothing} canHideAddress={false} installOffer={null} />)
}

export function faqMarkup(): Promise<string> {
  return markupOf(<Faq onStart={nothing} />)
}

async function markupOf(screen: VNode): Promise<string> {
  const { html } = await prerender(screen)
  return html.replace(MARK_LEFT_FOR_HYDRATION, '')
}
