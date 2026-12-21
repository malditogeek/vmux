import type { ReadonlySignal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { LocationProvider, Route, Router, useLocation, useRoute } from 'preact-iso'
import { FAQ_PATH } from '../shared/site.ts'
import { createRoomName, normalizeRoomName, roomPath, ROOMS_PATH } from '../shared/roomName.ts'
import type { StartLiquid } from './backdrop/liquid.ts'
import { LiquidBackground } from './components/LiquidBackground.tsx'
import { Logo } from './components/Logo.tsx'
import { rememberedIdentity, saveIdentity, type Identity, type RandomBytes } from './identity/identity.ts'
import type { InstallOffer } from './install/installOffer.ts'
import { loadHideAddress, saveHideAddress } from './rtc/addressPrivacy.ts'
import type { MicMeter } from './rtc/micLevel.ts'
import { loadVideoQuality, saveVideoQuality, type VideoQuality } from './rtc/videoQuality.ts'
import { Faq } from './screens/Faq.tsx'
import { Home } from './screens/Home.tsx'
import { RoomScreen } from './screens/RoomScreen.tsx'
import type { Session } from './session/session.ts'
import { SessionContext, useSession } from './session/sessionContext.ts'

export type AppEnvironment = {
  storage: Storage
  randomBytes: RandomBytes
  origin: string
  copyText: (text: string) => Promise<void>
  meter: MicMeter
  startLiquid: StartLiquid
  installOffer: ReadonlySignal<InstallOffer | null>
  createSession: (identity: Identity, videoQuality: VideoQuality, hideAddress: boolean) => Session
}

export function App({ env }: { env: AppEnvironment }) {
  const identity = useMemo(() => rememberedIdentity(env.storage, env.randomBytes), [env])
  const session = useMemo(() => env.createSession(identity, loadVideoQuality(env.storage), loadHideAddress(env.storage)), [identity, env])
  const [startedRoom, setStartedRoom] = useState<string | null>(null)

  useEffect(() => () => session.dispose(), [session])
  useEffect(() => session.name.subscribe((name) => saveIdentity(env.storage, { ...identity, name })), [session, identity, env])
  useEffect(() => session.videoQuality.subscribe((quality) => saveVideoQuality(env.storage, quality)), [session, env])
  useEffect(() => session.hidesAddress.subscribe((hide) => saveHideAddress(env.storage, hide)), [session, env])

  const useStart = () => {
    const { route } = useLocation()
    return () => {
      const roomName = createRoomName(env.randomBytes)
      setStartedRoom(roomName)
      route(roomPath(roomName))
    }
  }

  const HomeRoute = useMemo(() => {
    return () => {
      const { route } = useLocation()
      const start = useStart()
      return (
        <Home
          onStart={start}
          onJoin={(roomName) => route(roomPath(roomName))}
          canHideAddress={session.canHideAddress.value}
          installOffer={env.installOffer.value}
        />
      )
    }
  }, [session, env])

  const FaqRoute = useMemo(() => {
    return () => <Faq onStart={useStart()} />
  }, [env])

  const RoomRoute = useMemo(() => {
    return () => {
      const { route } = useLocation()
      const { params } = useRoute()
      const roomName = normalizeRoomName(params.name ?? '')
      if (!roomName) return <NothingHere />
      const leave = () => {
        setStartedRoom(null)
        route('/')
      }
      return (
        <RoomScreen
          key={roomName}
          session={session}
          roomName={roomName}
          link={`${env.origin}${roomPath(roomName)}`}
          copyText={env.copyText}
          meter={env.meter}
          started={roomName === startedRoom}
          onLeave={leave}
        />
      )
    }
  }, [session, env, startedRoom])

  return (
    <SessionContext.Provider value={session}>
      <LiquidBackground start={env.startLiquid} />
      <LocationProvider>
        <SessionShell>
          <Router>
            <Route path="/" component={HomeRoute} />
            <Route path={FAQ_PATH} component={FaqRoute} />
            <Route path={`${ROOMS_PATH}/:name`} component={RoomRoute} />
            <Route default component={NothingHere} />
          </Router>
        </SessionShell>
      </LocationProvider>
    </SessionContext.Provider>
  )
}

function SessionShell({ children }: { children: ComponentChildren }) {
  const session = useSession()
  const status = session.status.value
  if (status === 'replaced') return <Notice text="vmux is open in another tab." />
  return (
    <>
      {status === 'connecting' && <ConnectionNotice text="Connecting…" />}
      {status === 'reconnecting' && <ConnectionNotice text="Reconnecting…" />}
      {children}
    </>
  )
}

function ConnectionNotice({ text }: { text: string }) {
  return (
    <p class="connection waiting" role="status">
      {text}
    </p>
  )
}

function NothingHere() {
  return (
    <main class="notice">
      <p>Nothing here.</p>
      <a href="/">Home</a>
    </main>
  )
}

function Notice({ text }: { text: string }) {
  return (
    <main class="notice">
      <Logo />
      <p>{text}</p>
    </main>
  )
}
