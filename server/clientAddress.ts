type ForwardedRequest = {
  headers: Record<string, string | string[] | undefined>
  socket: { remoteAddress?: string | undefined }
}

const ADDRESS_NOT_KNOWN = 'unknown'

export function clientAddressOf(request: ForwardedRequest): string {
  return lastForwardedAddress(request.headers['x-forwarded-for']) ?? request.socket.remoteAddress ?? ADDRESS_NOT_KNOWN
}

function lastForwardedAddress(header: string | string[] | undefined): string | null {
  const addresses = [header ?? []]
    .flat()
    .flatMap((value) => value.split(','))
    .map((address) => address.trim())
    .filter((address) => address.length > 0)
  return addresses.at(-1) ?? null
}
