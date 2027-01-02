// Copyright 2026 Tether Operations Limited
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { jest } from '@jest/globals'

const requireUnlocked = jest.fn()
const quote = jest.fn()
const convertToUsd = jest.fn()

jest.unstable_mockModule('../../../src/daemon/client.js', () => ({
  daemonClient: { requireUnlocked, quote }
}))

jest.unstable_mockModule('../../../src/services/price-service.js', () => ({ convertToUsd }))

const { configService } = await import('../../../src/services/config-service.js')
const { previewSwap } = await import('../../../src/actions/swap.js')

const FROM = '0x1111111111111111111111111111111111111111'
const ETH_USDT = '0xdAC17F958D2ee523a2206206994597C13D831ec7'
const ARB_USDT0 = '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9'
const POL_USDT0 = '0xc2132D05D31c914a87C6611C10748AEb04B58e8F'
const NATIVE_SENTINEL = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE'
const UNKNOWN_PAYMASTER_TOKEN = '0x9999999999999999999999999999999999999999'

const SWAP_REQUEST = {
  fromToken: { address: ETH_USDT, decimals: 6, symbol: 'USDT', isNative: false },
  toToken: { address: NATIVE_SENTINEL, decimals: 18, symbol: 'ETH', isNative: true },
  toChain: undefined,
  amountIn: '100000000',
  amountOut: undefined,
  recipient: undefined,
  fromSymbol: 'USDT',
  toSymbol: 'ETH',
  toNetwork: undefined
}

beforeEach(() => {
  requireUnlocked.mockReset()
  quote.mockReset()
  convertToUsd.mockReset()
  requireUnlocked.mockResolvedValue('main')
  convertToUsd.mockResolvedValue(100)
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('previewSwap', () => {
  it('formats swap gas fees in native currency on EOA networks', async () => {
    const DUMMY_QUOTE = {
      protocol: 'velora',
      from: FROM,
      outputAmount: '50000000000000000',
      fees: { gas: '21000000000000' },
      skipped: []
    }
    quote.mockResolvedValue(DUMMY_QUOTE)

    const preview = await previewSwap({
      kind: 'swap',
      network: 'ethereum',
      index: 0,
      fromToken: 'usdt',
      toToken: 'eth',
      amountIn: '100'
    })

    expect(preview).toEqual({
      kind: 'swap',
      network: 'ethereum',
      toNetwork: undefined,
      from: FROM,
      protocol: 'velora',
      fromToken: 'USDT',
      toToken: 'ETH',
      exactSide: 'in',
      payFormatted: '100 USDT',
      receiveFormatted: '0.05 ETH',
      outputAmount: '50000000000000000',
      receiveUsd: 100,
      fees: { gas: '21000000000000' },
      feesFormatted: '0.000021 ETH gas',
      skipped: []
    })
    expect(quote).toHaveBeenCalledWith('swap', 'ethereum', 0, SWAP_REQUEST, undefined, 'main')
    expect(convertToUsd).toHaveBeenCalledWith('ethereum', 50000000000000000n, undefined)
  })

  it('formats swap gas fees in the paymaster token on smart-account networks', async () => {
    const DUMMY_QUOTE = {
      protocol: 'velora',
      from: FROM,
      outputAmount: '50000000000000000',
      fees: { gas: '96000' },
      skipped: []
    }
    quote.mockResolvedValue(DUMMY_QUOTE)

    const preview = await previewSwap({
      kind: 'swap',
      network: 'smart-account-ethereum',
      index: 0,
      fromToken: 'usdt',
      toToken: 'eth',
      amountIn: '100'
    })

    expect(preview).toEqual({
      kind: 'swap',
      network: 'smart-account-ethereum',
      toNetwork: undefined,
      from: FROM,
      protocol: 'velora',
      fromToken: 'USDT',
      toToken: 'ETH',
      exactSide: 'in',
      payFormatted: '100 USDT',
      receiveFormatted: '0.05 ETH',
      outputAmount: '50000000000000000',
      receiveUsd: 100,
      fees: { gas: '96000' },
      feesFormatted: '0.096 USDT gas',
      skipped: []
    })
    expect(quote).toHaveBeenCalledWith('swap', 'smart-account-ethereum', 0, SWAP_REQUEST, undefined, 'main')
    expect(convertToUsd).toHaveBeenCalledWith('smart-account-ethereum', 50000000000000000n, undefined)
  })

  it('formats bridge gas in the paymaster token while keeping the bridge fee in native currency', async () => {
    const DUMMY_QUOTE = {
      protocol: 'usdt0',
      from: FROM,
      outputAmount: '100000000',
      fees: { gas: '96000', bridge: '100000000000000' },
      skipped: []
    }
    quote.mockResolvedValue(DUMMY_QUOTE)

    const preview = await previewSwap({
      kind: 'bridge',
      network: 'smart-account-arbitrum',
      toNetwork: 'smart-account-polygon',
      index: 0,
      fromToken: 'usdt0',
      toToken: 'usdt0',
      amountIn: '100'
    })

    expect(preview).toEqual({
      kind: 'bridge',
      network: 'smart-account-arbitrum',
      toNetwork: 'smart-account-polygon',
      from: FROM,
      protocol: 'usdt0',
      fromToken: 'USDT0',
      toToken: 'USDT0',
      exactSide: 'in',
      payFormatted: '100 USDT0',
      receiveFormatted: '100 USDT0',
      outputAmount: '100000000',
      receiveUsd: 100,
      fees: { gas: '96000', bridge: '100000000000000' },
      feesFormatted: '0.096 USDT0 gas + 0.0001 ETH bridge fee',
      skipped: []
    })
    expect(quote).toHaveBeenCalledWith(
      'bridge',
      'smart-account-arbitrum',
      0,
      {
        fromToken: { address: ARB_USDT0, decimals: 6, symbol: 'USDT0', isNative: false },
        toToken: { address: POL_USDT0, decimals: 6, symbol: 'USDT0', isNative: false },
        toChain: 'smart-account-polygon',
        amountIn: '100000000',
        amountOut: undefined,
        recipient: undefined,
        fromSymbol: 'USDT0',
        toSymbol: 'USDT0',
        toNetwork: 'smart-account-polygon'
      },
      undefined,
      'main'
    )
    expect(convertToUsd).toHaveBeenCalledWith('smart-account-polygon', 100000000n, POL_USDT0)
  })

  it('formats smart-account swap gas fees in native currency when useNativeCoins is enabled', async () => {
    jest.spyOn(configService, 'get').mockImplementation((key) =>
      key === 'networks.smart-account-ethereum'
        ? { useNativeCoins: true, paymasterToken: { address: ETH_USDT } }
        : undefined
    )
    const DUMMY_QUOTE = {
      protocol: 'velora',
      from: FROM,
      outputAmount: '50000000000000000',
      fees: { gas: '21000000000000' },
      skipped: []
    }
    quote.mockResolvedValue(DUMMY_QUOTE)

    const preview = await previewSwap({
      kind: 'swap',
      network: 'smart-account-ethereum',
      index: 0,
      fromToken: 'usdt',
      toToken: 'eth',
      amountIn: '100'
    })

    expect(preview).toEqual({
      kind: 'swap',
      network: 'smart-account-ethereum',
      toNetwork: undefined,
      from: FROM,
      protocol: 'velora',
      fromToken: 'USDT',
      toToken: 'ETH',
      exactSide: 'in',
      payFormatted: '100 USDT',
      receiveFormatted: '0.05 ETH',
      outputAmount: '50000000000000000',
      receiveUsd: 100,
      fees: { gas: '21000000000000' },
      feesFormatted: '0.000021 ETH gas',
      skipped: []
    })
    expect(quote).toHaveBeenCalledWith('swap', 'smart-account-ethereum', 0, SWAP_REQUEST, undefined, 'main')
    expect(convertToUsd).toHaveBeenCalledWith('smart-account-ethereum', 50000000000000000n, undefined)
  })

  it('falls back to raw base units for swap gas when the paymaster token is unregistered', async () => {
    jest.spyOn(configService, 'get').mockImplementation((key) =>
      key === 'networks.smart-account-ethereum'
        ? { paymasterToken: { address: UNKNOWN_PAYMASTER_TOKEN } }
        : undefined
    )
    const DUMMY_QUOTE = {
      protocol: 'velora',
      from: FROM,
      outputAmount: '50000000000000000',
      fees: { gas: '96000' },
      skipped: []
    }
    quote.mockResolvedValue(DUMMY_QUOTE)

    const preview = await previewSwap({
      kind: 'swap',
      network: 'smart-account-ethereum',
      index: 0,
      fromToken: 'usdt',
      toToken: 'eth',
      amountIn: '100'
    })

    expect(preview).toEqual({
      kind: 'swap',
      network: 'smart-account-ethereum',
      toNetwork: undefined,
      from: FROM,
      protocol: 'velora',
      fromToken: 'USDT',
      toToken: 'ETH',
      exactSide: 'in',
      payFormatted: '100 USDT',
      receiveFormatted: '0.05 ETH',
      outputAmount: '50000000000000000',
      receiveUsd: 100,
      fees: { gas: '96000' },
      feesFormatted: '96000 tokens (base units) gas',
      skipped: []
    })
    expect(quote).toHaveBeenCalledWith('swap', 'smart-account-ethereum', 0, SWAP_REQUEST, undefined, 'main')
    expect(convertToUsd).toHaveBeenCalledWith('smart-account-ethereum', 50000000000000000n, undefined)
  })

  it('formats swidge source-chain gas in the paymaster token even when neither traded token is the paymaster token', async () => {
    const XAUT = '0x68749665FF8D2d112Fa859AA293F07A622782F38'
    const DUMMY_QUOTE = {
      protocol: 'rhinofi',
      from: FROM,
      outputAmount: '1000000',
      fees: [
        {
          type: 'network',
          amount: '96000',
          token: 'USDT',
          included: false,
          description: 'Source-chain gas for the deposit'
        },
        {
          type: 'network',
          amount: '50000',
          token: ETH_USDT.toLowerCase(),
          included: false,
          description: 'Approval gas'
        }
      ],
      skipped: []
    }
    quote.mockResolvedValue(DUMMY_QUOTE)

    const preview = await previewSwap({
      kind: 'swap',
      network: 'smart-account-ethereum',
      index: 0,
      fromToken: 'eth',
      toToken: 'xaut',
      amountIn: '1'
    })

    expect(preview).toEqual({
      kind: 'swap',
      network: 'smart-account-ethereum',
      toNetwork: undefined,
      from: FROM,
      protocol: 'rhinofi',
      fromToken: 'ETH',
      toToken: 'XAUT',
      exactSide: 'in',
      payFormatted: '1 ETH',
      receiveFormatted: '1 XAUT',
      outputAmount: '1000000',
      receiveUsd: 100,
      fees: DUMMY_QUOTE.fees,
      feesFormatted: '0.096 USDT Source-chain gas for the deposit + 0.05 USDT Approval gas',
      skipped: []
    })
    expect(quote).toHaveBeenCalledWith(
      'swap',
      'smart-account-ethereum',
      0,
      {
        fromToken: { address: NATIVE_SENTINEL, decimals: 18, symbol: 'ETH', isNative: true },
        toToken: { address: XAUT, decimals: 6, symbol: 'XAUT', isNative: false },
        toChain: undefined,
        amountIn: '1000000000000000000',
        amountOut: undefined,
        recipient: undefined,
        fromSymbol: 'ETH',
        toSymbol: 'XAUT',
        toNetwork: undefined
      },
      undefined,
      'main'
    )
    expect(convertToUsd).toHaveBeenCalledWith('smart-account-ethereum', 1000000n, XAUT)
  })

  it('falls back to the paymaster token on Arbitrum when Rhino.fi reports USDT for a USDT0 paymaster', async () => {
    const UNKNOWN_TOKEN_ADDR = '0x9999999999999999999999999999999999999999'
    const DUMMY_QUOTE = {
      protocol: 'rhinofi',
      from: FROM,
      outputAmount: '1000000',
      fees: [
        {
          type: 'network',
          amount: '96000',
          token: 'USDT',
          included: false,
          description: 'Source-chain gas for the deposit'
        },
        {
          type: 'provider',
          amount: '50000',
          token: 'UNKNOWN',
          included: true,
          description: 'Provider spread'
        },
        {
          type: 'network',
          amount: '12345',
          token: UNKNOWN_TOKEN_ADDR,
          included: false
        }
      ],
      skipped: []
    }
    quote.mockResolvedValue(DUMMY_QUOTE)

    const preview = await previewSwap({
      kind: 'swap',
      network: 'smart-account-arbitrum',
      index: 0,
      fromToken: 'eth',
      toToken: 'usdt0',
      amountIn: '1'
    })

    expect(preview).toEqual({
      kind: 'swap',
      network: 'smart-account-arbitrum',
      toNetwork: undefined,
      from: FROM,
      protocol: 'rhinofi',
      fromToken: 'ETH',
      toToken: 'USDT0',
      exactSide: 'in',
      payFormatted: '1 ETH',
      receiveFormatted: '1 USDT0',
      outputAmount: '1000000',
      receiveUsd: 100,
      fees: DUMMY_QUOTE.fees,
      feesFormatted: `0.096 USDT0 Source-chain gas for the deposit + 12345 ${UNKNOWN_TOKEN_ADDR} network fee`,
      feesIncludedFormatted: 'provider fees included in quote',
      skipped: []
    })
    expect(convertToUsd).toHaveBeenCalledWith('smart-account-arbitrum', 1000000n, ARB_USDT0)
  })

  it('uses source paymaster USDT0 (not destination USDT) on cross-network bridge quotes and never mis-maps foreign symbols like POL', async () => {
    const DUMMY_QUOTE = {
      protocol: 'rhinofi',
      from: FROM,
      outputAmount: '1000000',
      fees: [
        {
          type: 'network',
          amount: '96000',
          token: 'USDT',
          included: false,
          description: 'Source-chain gas for the deposit'
        },
        {
          type: 'network',
          amount: '10000000000000000',
          token: 'POL',
          included: false,
          description: 'Foreign gas fee'
        }
      ],
      skipped: []
    }
    quote.mockResolvedValue(DUMMY_QUOTE)

    const preview = await previewSwap({
      kind: 'bridge',
      network: 'smart-account-arbitrum',
      toNetwork: 'ethereum',
      index: 0,
      fromToken: 'usdt0',
      toToken: 'usdt',
      amountIn: '1'
    })

    expect(preview).toEqual({
      kind: 'bridge',
      network: 'smart-account-arbitrum',
      toNetwork: 'ethereum',
      from: FROM,
      protocol: 'rhinofi',
      fromToken: 'USDT0',
      toToken: 'USDT',
      exactSide: 'in',
      payFormatted: '1 USDT0',
      receiveFormatted: '1 USDT',
      outputAmount: '1000000',
      receiveUsd: 100,
      fees: DUMMY_QUOTE.fees,
      feesFormatted: '0.096 USDT0 Source-chain gas for the deposit + 10000000000000000 POL Foreign gas fee',
      skipped: []
    })
  })
})
