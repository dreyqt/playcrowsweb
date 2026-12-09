export type PlayCrowsServer = 'v1' | 'v2' | 'v3'
export const PUBLIC_SHOP_SERVERS = ['v1', 'v3'] as const
export const V1_SHOP_PATH = '/?server=v1'
export const V3_SHOP_PATH = '/?server=v3'
export type PublicShopServer = typeof PUBLIC_SHOP_SERVERS[number]

export const PLAYCROWS_SERVERS: Record<PlayCrowsServer, {
  id: PlayCrowsServer
  name: string
  shortName: string
  description: string
}> = {
  v1: {
    id: 'v1',
    name: 'PlayCrows V1',
    shortName: 'V1',
    description: 'Server 1',
  },
  v2: {
    id: 'v2',
    name: 'PlayCrows V2',
    shortName: 'V2',
    description: 'Server 2',
  },
  v3: {
    id: 'v3',
    name: 'PlayCrows V3',
    shortName: 'V3',
    description: 'Server 2',
  },
}

export function isPlayCrowsServer(value: unknown): value is PlayCrowsServer {
  return value === 'v1' || value === 'v2' || value === 'v3'
}
