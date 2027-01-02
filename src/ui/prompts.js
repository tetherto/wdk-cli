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

import { createInterface } from 'node:readline'
import { text } from 'node:stream/consumers'
import { input, password } from '@inquirer/prompts'
import chalk from 'chalk'
import { WdkCliError, ErrorCode } from '../errors/index.js'

let envPassphraseNoticeShown = false

/**
 * Prompts the user for a passphrase, or reads it from the WDK_PASSPHRASE environment variable.
 *
 * @param {string} [message] - Prompt message. Defaults to `'Enter passphrase:'`.
 * @param {{ allowEnv?: boolean }} [options] - Set `allowEnv` to `false` to always prompt, ignoring WDK_PASSPHRASE.
 * @returns {Promise<string>} The entered passphrase.
 * @throws {WdkCliError} When a prompt is needed but stdin is not a terminal.
 */
export async function promptPassphrase (message = 'Enter passphrase:', { allowEnv = true } = {}) {
  const envPassphrase = process.env.WDK_PASSPHRASE
  if (allowEnv && envPassphrase) {
    if (!envPassphraseNoticeShown) {
      console.error(chalk.dim('Note: using passphrase from WDK_PASSPHRASE env var.'))
      envPassphraseNoticeShown = true
    }
    return envPassphrase
  }
  if (!process.stdin.isTTY) {
    throw new WdkCliError(
      'Cannot prompt for a passphrase when stdin is piped.',
      ErrorCode.INVALID_ARGUMENT,
      allowEnv ? 'Set WDK_PASSPHRASE, or run from a terminal.' : 'Run from a terminal.'
    )
  }
  return password({ message })
}

/**
 * Prompts the user to enter their BIP-39 seed phrase.
 *
 * @returns {Promise<string>} The entered seed phrase.
 */
export async function promptSeedPhrase () {
  return input({ message: 'Enter your seed phrase:' })
}

/**
 * Reads a single line from stdin without rendering a prompt or echoing the
 * value back to stdout. Works with piped input, file redirection, and a
 * terminal (type the value and press Enter).
 *
 * @returns {Promise<string>} The first line of stdin, trimmed.
 */
export async function readLineFromStdin () {
  const rl = createInterface({ input: process.stdin })
  try {
    const { value } = await rl[Symbol.asyncIterator]().next()
    return (value ?? '').trim()
  } finally {
    rl.close()
  }
}

/**
 * Reads everything piped to stdin and joins the words with single spaces, so a
 * seed phrase saved over several lines is read in full.
 *
 * @returns {Promise<string>} The words, or an empty string when there are none.
 */
export async function readWordsFromStdin () {
  return (await text(process.stdin)).trim().split(/\s+/).join(' ')
}
