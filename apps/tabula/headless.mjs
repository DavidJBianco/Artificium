import { Duplex } from 'node:stream'
import { createHost } from 'artificium-server'
import { create } from './model.mjs'

const host = createHost({ limit: 1, create })
host.accept(Duplex.from({ readable: process.stdin, writable: process.stdout }))
