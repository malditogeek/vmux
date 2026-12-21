import { render } from 'preact'
import { App, type AppEnvironment } from './app.tsx'
import { browserLiquid } from './backdrop/browserLiquid.ts'
import { browserRandomBytes } from './identity/identity.ts'
import { browserInstallOffer } from './install/browserInstallOffer.ts'
import { browserMicMeter } from './rtc/browserMicMeter.ts'
import { browserStillCapture } from './rtc/browserStill.ts'
import type { CountCameras, GetDisplayMedia } from './rtc/media.ts'
import { mostEfficientFirst } from './rtc/videoCodecs.ts'
import { Session } from './session/session.ts'
import { openBrowserSocket, signalingUrl } from './signaling/browserSocket.ts'
import { browserPost, openPostSocket } from './signaling/postSocket.ts'
import { SignalingClient, type SocketLike } from './signaling/signalingClient.ts'
import './tokens.css'
import './styles.css'

const installOffer = browserInstallOffer()
const relayOnly = new URLSearchParams(location.search).has('relay')
const videoCodecs = mostEfficientFirst(RTCRtpReceiver.getCapabilities('video')?.codecs ?? [])

function screenCaptureOfThisBrowser(): GetDisplayMedia | undefined {
  if (typeof navigator.mediaDevices?.getDisplayMedia !== 'function') return undefined
  return (options) => navigator.mediaDevices.getDisplayMedia(options)
}

const countCamerasOfThisDevice: CountCameras = async () =>
  (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'videoinput').length

function postSocketsThatSayGoodbyeWithThePage(): () => SocketLike {
  let latest: SocketLike | null = null
  addEventListener('pagehide', () => latest?.close())
  return () => (latest = openPostSocket(browserPost()))
}

const openSocket =
  import.meta.env.VITE_SIGNALING === 'post' ? postSocketsThatSayGoodbyeWithThePage() : () => openBrowserSocket(signalingUrl(location))

const browser: AppEnvironment = {
  storage: localStorage,
  randomBytes: browserRandomBytes,
  origin: location.origin,
  copyText: (text) => navigator.clipboard.writeText(text),
  meter: browserMicMeter,
  startLiquid: browserLiquid,
  installOffer,
  createSession: (identity, videoQuality, hideAddress) =>
    new Session({
      identity,
      videoQuality,
      hideAddress,
      signaling: new SignalingClient(identity, openSocket, (task, delayMs) => setTimeout(task, delayMs)),
      createConnection: (config) => new RTCPeerConnection(config),
      getUserMedia: (constraints) => navigator.mediaDevices.getUserMedia(constraints),
      getDisplayMedia: screenCaptureOfThisBrowser(),
      countCameras: countCamerasOfThisDevice,
      videoCodecs,
      captureStill: browserStillCapture(),
      relayOnly,
      schedule: (task, delayMs) => setTimeout(task, delayMs),
      now: () => Date.now(),
    }),
}

const root = document.getElementById('app')
if (root) render(<App env={browser} />, root)
