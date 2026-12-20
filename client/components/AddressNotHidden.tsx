import type { Session } from '../session/session.ts'
import { HideAddressSwitch } from './HideAddressSwitch.tsx'

export function AddressNotHidden({ session }: { session: Session }) {
  if (!session.cannotHideAddress.value) return null
  return (
    <div class="address-not-hidden">
      <p role="alert">Can't hide your IP address right now. Nobody connects until you switch it off.</p>
      <HideAddressSwitch on onSwitch={(hide) => session.setHideAddress(hide)} />
    </div>
  )
}
