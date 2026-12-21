import { Icon, type IconName } from './Icon.tsx'

type IconButtonProps = {
  icon: IconName
  offIcon?: IconName
  label: string
  onClick: () => void
  pressed?: boolean
  expanded?: boolean
  unread?: number
  disabled?: boolean
  primary?: boolean
  tip?: boolean
}

export function IconButton({ icon, offIcon, label, onClick, pressed, expanded, unread = 0, disabled = false, primary = false, tip = true }: IconButtonProps) {
  const shown = pressed === false && offIcon ? offIcon : icon
  return (
    <button
      type="button"
      class={primary ? 'icon-button primary' : 'icon-button'}
      aria-label={unread > 0 ? `${label}, ${unread} unread` : label}
      data-tip={tip ? label : undefined}
      aria-pressed={pressed}
      aria-expanded={expanded}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={shown} />
      {unread > 0 && (
        <span class="unread" aria-hidden="true">
          {unread}
        </span>
      )}
    </button>
  )
}
