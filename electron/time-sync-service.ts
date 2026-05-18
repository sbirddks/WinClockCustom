import dgram from 'node:dgram'

const DEFAULT_NTP_TIMEOUT_MS = 2500
const NTP_PORT = 123
const NTP_PACKET_SIZE = 48
const NTP_UNIX_EPOCH_OFFSET_SECONDS = 2_208_988_800
const NTP_FRACTION_DIVISOR = 4_294_967_296

const DEFAULT_NTP_SERVERS = ['time.cloudflare.com', 'time.google.com', 'pool.ntp.org']

export interface TimeSyncResult {
  server: string
  offsetMs: number
  roundTripMs: number
  networkTimeIso: string
}

function readNtpTimestampMs(buffer: Buffer, offset: number): number {
  const seconds = buffer.readUInt32BE(offset)
  const fraction = buffer.readUInt32BE(offset + 4)

  return (seconds - NTP_UNIX_EPOCH_OFFSET_SECONDS) * 1000 + Math.round((fraction * 1000) / NTP_FRACTION_DIVISOR)
}

async function queryServer(server: string, timeoutMs = DEFAULT_NTP_TIMEOUT_MS): Promise<TimeSyncResult> {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4')
    const packet = Buffer.alloc(NTP_PACKET_SIZE)
    const startedAtMs = Date.now()
    let settled = false

    packet[0] = 0x1b

    const finalize = (callback: () => void) => {
      if (settled) {
        return
      }

      settled = true
      socket.close()
      callback()
    }

    const timeoutHandle = setTimeout(() => {
      finalize(() => {
        reject(new Error(`${server} 回應逾時`))
      })
    }, timeoutMs)

    socket.once('error', (error) => {
      clearTimeout(timeoutHandle)
      finalize(() => {
        reject(new Error(`${server} 連線失敗：${error.message}`))
      })
    })

    socket.once('message', (message) => {
      clearTimeout(timeoutHandle)

      if (message.length < NTP_PACKET_SIZE) {
        finalize(() => {
          reject(new Error(`${server} 回傳的 NTP 封包格式不正確`))
        })

        return
      }

      const receivedAtMs = Date.now()
      const serverReceiveMs = readNtpTimestampMs(message, 32)
      const serverTransmitMs = readNtpTimestampMs(message, 40)
      const offsetMs = Math.round(((serverReceiveMs - startedAtMs) + (serverTransmitMs - receivedAtMs)) / 2)
      const roundTripMs = Math.max(0, Math.round(receivedAtMs - startedAtMs - (serverTransmitMs - serverReceiveMs)))

      finalize(() => {
        resolve({
          server,
          offsetMs,
          roundTripMs,
          networkTimeIso: new Date(receivedAtMs + offsetMs).toISOString(),
        })
      })
    })

    socket.send(packet, 0, packet.length, NTP_PORT, server, (error) => {
      if (!error) {
        return
      }

      clearTimeout(timeoutHandle)
      finalize(() => {
        reject(new Error(`${server} 傳送失敗：${error.message}`))
      })
    })
  })
}

export async function syncClockWithNetwork(servers = DEFAULT_NTP_SERVERS): Promise<TimeSyncResult> {
  const errorMessages: string[] = []

  for (const server of servers) {
    try {
      return await queryServer(server)
    } catch (error) {
      const message = error instanceof Error ? error.message : `${server} 校時失敗`
      errorMessages.push(message)
    }
  }

  throw new Error(`網路校時失敗：${errorMessages.join('；')}`)
}