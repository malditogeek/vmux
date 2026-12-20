import { prerender } from 'preact-iso'
import { Home } from './Home.tsx'

const MARK_LEFT_FOR_HYDRATION = '<script type="isodata"></script>'

export async function homeMarkup(): Promise<string> {
  const { html } = await prerender(<Home onStart={() => {}} onJoin={() => {}} canHideAddress={false} />)
  return html.replace(MARK_LEFT_FOR_HYDRATION, '')
}
