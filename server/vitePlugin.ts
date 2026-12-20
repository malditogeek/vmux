import { Server } from 'node:http'
import type { Plugin } from 'vite'
import { NEW_ROOM_PATH } from '../shared/roomName.ts'
import { readConfig } from './config.ts'
import { sendNewRoom } from './httpServer.ts'
import { iceServerSource } from './iceServers.ts'
import { attachSignaling } from './signaling.ts'
import { pathOf } from './staticFiles.ts'

export function vmuxSignaling(): Plugin {
  return {
    name: 'vmux-signaling',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (pathOf(request.url ?? '/') === NEW_ROOM_PATH) sendNewRoom(request, response)
        else next()
      })
      if (!(server.httpServer instanceof Server)) return
      attachSignaling(server.httpServer, { iceServers: iceServerSource(readConfig(process.env)) })
    },
  }
}
