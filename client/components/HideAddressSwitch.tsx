type HideAddressSwitchProps = { on: boolean; onSwitch: (on: boolean) => void }

export function HideAddressSwitch({ on, onSwitch }: HideAddressSwitchProps) {
  return (
    <button type="button" class="address-switch" role="switch" aria-checked={on} aria-label="Hide my IP address" onClick={() => onSwitch(!on)}>
      <span class="mark" aria-hidden="true" />
      Hide my IP address
      <span class="detail">Slower. Goes through a relay.</span>
    </button>
  )
}
