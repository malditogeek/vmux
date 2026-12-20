import { join } from 'node:path'
import { readConfig } from './config.ts'
import { createHttpServer } from './httpServer.ts'
import { iceServerSource } from './iceServers.ts'
import { attachSignaling } from './signaling.ts'

const config = readConfig(process.env)
const server = createHttpServer(join(import.meta.dirname, '..', 'dist'))
attachSignaling(server, { iceServers: iceServerSource(config), answersEveryUpgrade: true })
server.listen(config.port)
