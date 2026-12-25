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
const estimateFee = jest.fn()
const send = jest.fn()
const convertToUsd = jest.fn()

jest.unstable_mockModule('../../../src/daemon/client.js', () => ({
  daemonClient: { requireUnlocked, estimateFee, send }
}))

jest.unstable_mockModule('../../../src/services/price-service.js', () => ({ convertToUsd }))

const { configService } = await import('../../../src/services/config-service.js')
const { previewSend, executeSend } = await import('../../../src/actions/send.js')

const FROM = '0x1111111111111111111111111111111111111111'
const TO = '0x2222222222222222222222222222222222222222'
const USDT = '0xdAC17F958D2ee523a2206206994597C13D831ec7'
const SEPOLIA_USDT = '0xd077A400968890Eacc75cdc901F0356c943e4fDb'
const UNKNOWN_PAYMASTER_TOKEN = '0x9999999999999999999999999999999999999999'
const ONE_ETH = '1000000000000000000'
const DUMMY_TX_HASH = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const DUMMY_FEE_QUOTE = { fee: '21000000000000', feeFormatted: '0.000021 ETH', from: FROM }

beforeEach(() => {
  requireUnlocked.mockReset()
  estimateFee.mockReset()
  send.mockReset()
  convertToUsd.mockReset()
  requireUnlocked.mockResolvedValue('main')
  estimateFee.mockResolvedValue(DUMMY_FEE_QUOTE)
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('previewSend', () => {
  it('returns the sender alongside the recipient, amount, and fee', async () => {
    convertToUsd.mockResolvedValueOnce(2000).mockResolvedValueOnce(0.04)

    const preview = await previewSend({ network: 'ethereum', index: 0, to: TO, amount: ONE_ETH })

    expect(preview).toEqual({
      network: 'ethereum',
      networkName: 'Ethereum',
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      amountFormatted: '1 ETH',
      amountUsd: 2000,
      token: undefined,
      tokenSymbol: 'ETH',
      estimatedFee: '21000000000000',
      estimatedFeeFormatted: '0.000021 ETH',
      estimatedFeeUsd: 0.04
    })
    expect(estimateFee).toHaveBeenCalledWith('ethereum', 0, TO, ONE_ETH, undefined, 'main')
  })

  it('previews a token transfer with the token contract passed to the daemon', async () => {
    convertToUsd.mockResolvedValueOnce(1.5).mockResolvedValueOnce(0.04)

    const preview = await previewSend({ network: 'ethereum', index: 0, to: TO, amount: '1500000', token: USDT })

    expect(preview).toEqual({
      network: 'ethereum',
      networkName: 'Ethereum',
      from: FROM,
      to: TO,
      amount: '1500000',
      amountFormatted: '1.5 USDT',
      amountUsd: 1.5,
      token: USDT,
      tokenSymbol: 'USDT',
      estimatedFee: '21000000000000',
      estimatedFeeFormatted: '0.000021 ETH',
      estimatedFeeUsd: 0.04
    })
    expect(estimateFee).toHaveBeenCalledWith('ethereum', 0, TO, '1500000', USDT, 'main')
  })

  it('leaves the USD fields undefined when no price is available', async () => {
    convertToUsd.mockRejectedValue(new Error('no price'))

    const preview = await previewSend({ network: 'ethereum', index: 0, to: TO, amount: ONE_ETH })

    expect(preview).toEqual({
      network: 'ethereum',
      networkName: 'Ethereum',
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      amountFormatted: '1 ETH',
      amountUsd: undefined,
      token: undefined,
      tokenSymbol: 'ETH',
      estimatedFee: '21000000000000',
      estimatedFeeFormatted: '0.000021 ETH',
      estimatedFeeUsd: undefined
    })
  })

  it('rejects an invalid recipient before asking the daemon', async () => {
    await expect(
      previewSend({ network: 'ethereum', index: 0, to: 'not-an-address', amount: ONE_ETH })
    ).rejects.toThrow("Invalid recipient address for 'ethereum' (INVALID_FORMAT).")
    expect(estimateFee).not.toHaveBeenCalled()
  })

  it('prices smart-account fees using the configured paymaster token', async () => {
    const DUMMY_SMART_ACCOUNT_QUOTE = { fee: '96000', feeFormatted: '0.096 USDT', from: FROM }
    estimateFee.mockResolvedValue(DUMMY_SMART_ACCOUNT_QUOTE)
    convertToUsd.mockResolvedValueOnce(1).mockResolvedValueOnce(0.1)

    const preview = await previewSend({
      network: 'smart-account-sepolia',
      index: 0,
      to: TO,
      amount: '1000000',
      token: SEPOLIA_USDT
    })

    expect(preview).toEqual({
      network: 'smart-account-sepolia',
      networkName: 'Smart Account Sepolia',
      from: FROM,
      to: TO,
      amount: '1000000',
      amountFormatted: '1 USDT',
      amountUsd: 1,
      token: SEPOLIA_USDT,
      tokenSymbol: 'USDT',
      estimatedFee: '96000',
      estimatedFeeFormatted: '0.096 USDT',
      estimatedFeeUsd: 0.1
    })
    expect(estimateFee).toHaveBeenCalledWith('smart-account-sepolia', 0, TO, '1000000', SEPOLIA_USDT, 'main')
    expect(convertToUsd).toHaveBeenNthCalledWith(1, 'smart-account-sepolia', 1000000n, SEPOLIA_USDT)
    expect(convertToUsd).toHaveBeenNthCalledWith(2, 'smart-account-sepolia', 96000n, SEPOLIA_USDT)
  })

  it('prices smart-account fees in native currency when useNativeCoins is enabled', async () => {
    jest.spyOn(configService, 'get').mockImplementation((key) =>
      key === 'networks.smart-account-sepolia'
        ? { useNativeCoins: true, paymasterToken: { address: SEPOLIA_USDT } }
        : undefined
    )
    convertToUsd.mockResolvedValueOnce(2000).mockResolvedValueOnce(0.04)

    const preview = await previewSend({
      network: 'smart-account-sepolia',
      index: 0,
      to: TO,
      amount: ONE_ETH
    })

    expect(preview).toEqual({
      network: 'smart-account-sepolia',
      networkName: 'Smart Account Sepolia',
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      amountFormatted: '1 ETH',
      amountUsd: 2000,
      token: undefined,
      tokenSymbol: 'ETH',
      estimatedFee: '21000000000000',
      estimatedFeeFormatted: '0.000021 ETH',
      estimatedFeeUsd: 0.04
    })
    expect(estimateFee).toHaveBeenCalledWith('smart-account-sepolia', 0, TO, ONE_ETH, undefined, 'main')
    expect(convertToUsd).toHaveBeenNthCalledWith(1, 'smart-account-sepolia', 1000000000000000000n, undefined)
    expect(convertToUsd).toHaveBeenNthCalledWith(2, 'smart-account-sepolia', 21000000000000n, undefined)
  })
})

describe('executeSend', () => {
  it('formats native-gas fees with the network native symbol', async () => {
    const DUMMY_SEND_RESULT = {
      txHash: DUMMY_TX_HASH,
      network: 'ethereum',
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      fee: '21000000000000'
    }
    send.mockResolvedValue(DUMMY_SEND_RESULT)

    const result = await executeSend({ network: 'ethereum', index: 0, to: TO, amount: ONE_ETH })

    expect(result).toEqual({
      network: 'ethereum',
      txHash: DUMMY_TX_HASH,
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      amountFormatted: '1 ETH',
      fee: '21000000000000',
      feeFormatted: '0.000021 ETH'
    })
    expect(send).toHaveBeenCalledWith('ethereum', 0, TO, ONE_ETH, undefined, 'main')
  })

  it.each([
    ['smart-account-sepolia', '96000', '0.096 USDT'],
    ['smart-account-arbitrum', '96000', '0.096 USDT0'],
    ['smart-account-base', '96000', '0.096 USDT']
  ])('formats paymaster-token fees on %s', async (network, fee, expectedFeeFormatted) => {
    const DUMMY_SEND_RESULT = {
      txHash: DUMMY_TX_HASH,
      network,
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      fee
    }
    send.mockResolvedValue(DUMMY_SEND_RESULT)

    const result = await executeSend({ network, index: 0, to: TO, amount: ONE_ETH })

    expect(result).toEqual({
      network,
      txHash: DUMMY_TX_HASH,
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      amountFormatted: '1 ETH',
      fee,
      feeFormatted: expectedFeeFormatted
    })
    expect(send).toHaveBeenCalledWith(network, 0, TO, ONE_ETH, undefined, 'main')
  })

  it('formats smart-account fees in native currency when useNativeCoins is enabled', async () => {
    jest.spyOn(configService, 'get').mockImplementation((key) =>
      key === 'networks.smart-account-sepolia'
        ? { useNativeCoins: true, paymasterToken: { address: SEPOLIA_USDT } }
        : undefined
    )
    const DUMMY_SEND_RESULT = {
      txHash: DUMMY_TX_HASH,
      network: 'smart-account-sepolia',
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      fee: '21000000000000'
    }
    send.mockResolvedValue(DUMMY_SEND_RESULT)

    const result = await executeSend({
      network: 'smart-account-sepolia',
      index: 0,
      to: TO,
      amount: ONE_ETH
    })

    expect(result).toEqual({
      network: 'smart-account-sepolia',
      txHash: DUMMY_TX_HASH,
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      amountFormatted: '1 ETH',
      fee: '21000000000000',
      feeFormatted: '0.000021 ETH'
    })
    expect(send).toHaveBeenCalledWith('smart-account-sepolia', 0, TO, ONE_ETH, undefined, 'main')
  })

  it('falls back to raw base units when the paymaster token is missing from the registry', async () => {
    jest.spyOn(configService, 'get').mockImplementation((key) =>
      key === 'networks.smart-account-sepolia'
        ? { paymasterToken: { address: UNKNOWN_PAYMASTER_TOKEN } }
        : undefined
    )
    const DUMMY_SEND_RESULT = {
      txHash: DUMMY_TX_HASH,
      network: 'smart-account-sepolia',
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      fee: '96000'
    }
    send.mockResolvedValue(DUMMY_SEND_RESULT)

    const result = await executeSend({
      network: 'smart-account-sepolia',
      index: 0,
      to: TO,
      amount: ONE_ETH
    })

    expect(result).toEqual({
      network: 'smart-account-sepolia',
      txHash: DUMMY_TX_HASH,
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      amountFormatted: '1 ETH',
      fee: '96000',
      feeFormatted: '96000 tokens (base units)'
    })
    expect(send).toHaveBeenCalledWith('smart-account-sepolia', 0, TO, ONE_ETH, undefined, 'main')
  })

  it('leaves feeFormatted undefined when the daemon omits the fee', async () => {
    const DUMMY_SEND_RESULT = {
      txHash: DUMMY_TX_HASH,
      network: 'smart-account-sepolia',
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      fee: undefined
    }
    send.mockResolvedValue(DUMMY_SEND_RESULT)

    const result = await executeSend({
      network: 'smart-account-sepolia',
      index: 0,
      to: TO,
      amount: ONE_ETH
    })

    expect(result).toEqual({
      network: 'smart-account-sepolia',
      txHash: DUMMY_TX_HASH,
      from: FROM,
      to: TO,
      amount: ONE_ETH,
      amountFormatted: '1 ETH',
      fee: undefined,
      feeFormatted: undefined
    })
    expect(send).toHaveBeenCalledWith('smart-account-sepolia', 0, TO, ONE_ETH, undefined, 'main')
  })
})
