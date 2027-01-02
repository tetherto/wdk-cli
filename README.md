# @tetherto/wdk-cli

[![npm version](https://img.shields.io/npm/v/%40tetherto%2Fwdk-cli?style=flat-square)](https://www.npmjs.com/package/@tetherto/wdk-cli)
[![npm downloads](https://img.shields.io/npm/dw/%40tetherto%2Fwdk-cli?style=flat-square)](https://www.npmjs.com/package/@tetherto/wdk-cli)
[![license](https://img.shields.io/npm/l/%40tetherto%2Fwdk-cli?style=flat-square)](https://github.com/tetherto/wdk-cli/blob/main/LICENSE)

A multi-chain crypto wallet for AI agents, built on [WDK (Wallet Development Kit) by Tether](https://wdk.tether.io/). Designed to be operated by AI agents (e.g. Claude, ChatGPT, OpenClaw).

> **AI agents:** see [`SKILL.md`](./SKILL.md) for the complete operational guide — commands, workflows, error handling, and safety rules.

See the [WDK CLI documentation](https://docs.wdk.tether.io/cli/).

## Architecture

```
┌───────────┐        ┌───────────────────────────────────┐
│  wdk-cli  │──IPC──▶│          wdk-daemon               │
│  (CLI)    │        │        (wallet daemon)             │
└───────────┘        │                                   │
                     │  Holds WDK instances in memory    │
┌───────────┐        │  Handles wallet operations:       │
│  wdk-mcp  │──IPC──▶│  derivation, signing, balances    │
│  (MCP)    │        │  Auto-locks after TTL expires     │
└───────────┘        │                                   │
                     │  Signs tx locally, then submits   │
                     └───────────┬───────────────────────┘
                                 │
                                 │  submits signed tx
                                 ▼
                          ┌──────────────┐
                          │  Blockchain  │
                          │   (RPC/P2P)  │
                          └──────────────┘
```

**wdk-daemon** (Wallet Daemon):
- Starts empty — wallets unlocked individually via socket requests
- Holds WDK instances in memory — owns all signing
- Listens on a Unix socket (`daemon.sock`, 0700 permissions)
- Exposes: `unlock_wallet`, `lock_wallet`, `get_address`, `get_balance`, `estimate_fee`, `send`, `call_method`, `sign_message`, `verify_message`, `get_transaction`, `quote_swap`, `quote_bridge`, `execute_swap`, `execute_bridge`, `list_wallets`, `status`, `lock`
- Per-wallet TTL — each wallet has its own timeout (default: 5 min, maximum: 10080 min / 7 days, `--ttl 0` for unlimited)
- Auto-exits when last wallet is locked

**wdk-cli** (CLI):
- Commands that take a passphrase handle the seed in the CLI process, e.g. `wallet unlock` and `wallet export` decrypt it
- Parses user commands, sends requests to daemon, formats and displays results
- Only interface for passphrase-protected operations: unlock wallet, export seed, delete wallet

**wdk-mcp** (MCP Server):
- Thin client — no crypto, no keys
- Exposes structured wallet tools to AI agents via [Model Context Protocol](https://modelcontextprotocol.io/)
- Routes all operations through the daemon

## Features

- **Wallet** — Multiple named wallets with per-wallet passphrases and BIP-39 seed phrases, encrypted at rest with AES-256-GCM. Background daemon holds keys in memory after unlock, with per-wallet TTL
- **Network** — Bitcoin, Ethereum, Polygon, Arbitrum, Base, BSC, Avalanche, Solana, Tron, Spark, Smart Account (ERC-4337) + testnets. Add custom networks with `network create`
- **Token** — Built-in registry of tokens per network (symbol, decimals, address, indexer/MoonPay/Transak/price-feed mappings). Add your own with `token add`
- **Get** — Derive wallet addresses, check balances, and view transaction history across all networks
- **Send** — Native and token transfers with fee estimation and dry-run preview. Decimal amounts by default
- **Buy/Sell** — On/off ramp via MoonPay or Transak (buy crypto with fiat, sell crypto for fiat)
- **Config** — Per-network configuration with env var overrides

## Requirements

- Node.js ^22.23.4, ^24.22.1 or >=26.12.1 (the oldest versions the dependencies support, e.g. tronweb 6.5.2)

## Install

```bash
npm install -g @tetherto/wdk-cli
```

From source:

```bash
git clone https://github.com/tetherto/wdk-cli.git
cd wdk-cli
npm install
npm link  # makes `wdk` available globally
```

## Quick Start

```bash
# Create wallets (each has its own passphrase)
wdk wallet create --name trading --words 24
wdk wallet create --name savings --words 12

# List all wallets
wdk wallet list

# Unlock wallets individually (starts daemon on first unlock)
wdk wallet unlock --name trading --ttl 0      # unlimited session
wdk wallet unlock --name savings --ttl 60     # 60 min session

# Set default wallet
wdk wallet default --name trading

# Get all wallet addresses across networks
wdk get address --all

# Get address for a specific network
wdk get address --network ethereum

# Use a specific wallet
wdk get address --network ethereum --wallet trading

# Check all balances across networks (with USD totals)
wdk get balance --all

# Check balance for a specific wallet
wdk get balance --all --wallet savings

# Send 1.23456 ETH (decimal default; add --base-units to send in wei)
wdk send --to 0x000000000000000000000000000000000000dEaD --amount 1.23456 --network ethereum

# Send 100.5 USDT (registered token ticker — see `wdk token list`)
wdk send --to 0x... --amount 100.5 --token usdt --network ethereum --wallet trading

# Swap 100 USDT for ETH via the best available protocol (preview first)
wdk swap --network ethereum --from-token usdt --to-token eth --amount-in 100 --dry-run

# Bridge 100 USDT from Ethereum to Avalanche
wdk bridge --network ethereum --token usdt --to-network avalanche --amount 100 --dry-run

# Show network details and config
wdk network info --network ethereum

# List supported networks
wdk network list

# Lock a single wallet
wdk wallet lock --name trading

# Lock all wallets when done
wdk wallet lock --all
```

## Commands

### Wallet

Wallet commands that require passphrase input (create, import, unlock, export, delete) are interactive by default. Set `WDK_PASSPHRASE` env var to skip the interactive prompt for automation and `--json` output. Two commands take an extra flag for non-interactive use: `import` reads the seed phrase from stdin with `--seed-stdin`, and `change-passphrase` reads the new passphrase from stdin with `--new-passphrase-stdin` (`WDK_PASSPHRASE` supplies only the current passphrase, never the new one).

```bash
wdk wallet create --name <name> [--words 12|24]       # Create a new wallet with a generated seed phrase
wdk wallet import --name <name> [--seed-stdin]        # Import a wallet from an existing seed phrase
wdk wallet export --name <name>                       # Display the seed phrase of an existing wallet
wdk wallet list                                       # List all wallets with lock/default status
wdk wallet unlock --name <name> [--ttl <minutes>]     # Unlock a wallet for signing transactions (max 10080)
wdk wallet lock --name <name>                         # Lock a single wallet
wdk wallet lock --all                                 # Lock all wallets (stops daemon)
wdk wallet delete --name <name>                       # Delete a wallet (requires passphrase)
wdk wallet change-passphrase --name <name> [--new-passphrase-stdin]  # Change the wallet passphrase (requires current passphrase)
wdk wallet default --name <name>                      # Set the default wallet
wdk wallet rename --name <old> --new-name <new>       # Rename a wallet
```

Supports **multiple named wallets** with **per-wallet passphrases**. Each wallet is stored as `~/.config/wdk-cli/wallets/<name>/seed.enc`. The first wallet created is auto-set as default. Use `--wallet <name>` on other commands to target a specific wallet (defaults to the default wallet).

Passphrase is optional (empty for none). If provided, it encrypts the seed phrase with AES-256-GCM + scrypt.

`wdk wallet unlock` unlocks a single wallet and starts the daemon if not running. Each wallet has its own TTL, up to 10080 minutes (7 days). `--ttl 0` means no expiry, so the wallet stays unlocked until someone locks it, and any process running as you can sign and send until then (see [Trust model](#trust-model)). Give AI agents a bounded session. The daemon auto-exits when the last wallet is locked.

### Networks

```bash
wdk network list              # List all networks (built-in + custom)
wdk network list --testnet    # Show only testnets
wdk network list --mainnet    # Show only mainnets
wdk network info --network <network>  # Show network details and config
wdk network delete --name <name>      # Delete a custom network (requires unlocked wallet)
wdk network disable --name <name>     # Hide a network
wdk network enable --name <name>      # Bring it back
```

`delete` permanently removes a network you created; `disable` hides any network reversibly (see [Module](#module) for how overrides are stored).

#### Adding Custom Networks

`wdk network create <data>` takes a single argument — either an inline JSON string or a path to a JSON file. Requires an unlocked wallet.

```bash
# Inline JSON
wdk network create '{"network":"optimism","module":"@tetherto/wdk-wallet-evm","indexerSlug":"ethereum","config":{"provider":"https://mainnet.optimism.io","chainId":10}}'

# Or from a file
wdk network create ./optimism.json
```

Example spec file:

```json
{
  "network": "optimism",
  "module": "@tetherto/wdk-wallet-evm",
  "displayName": "Optimism",
  "testnet": false,
  "indexerSlug": "ethereum",
  "config": { "provider": "https://mainnet.optimism.io", "chainId": 10 },
  "tokens": [
    {
      "token": "eth",
      "symbol": "ETH",
      "decimals": 18,
      "isNative": true,
      "metadata": { "slugs": { "moonpay": "eth" } }
    },
    {
      "token": "usdt",
      "symbol": "USDT",
      "decimals": 6,
      "isNative": false,
      "address": "0x...",
      "metadata": { "slugs": { "indexer": "usdt", "moonpay": "usdt", "bitfinex": "UST" } }
    }
  ]
}
```

**Spec fields:**

| Field | Required | Description |
|-------|----------|-------------|
| `network` | Yes | Network identifier (lowercase, hyphens allowed) |
| `module` | Yes | Wallet module: `@tetherto/wdk-wallet-evm`, `@tetherto/wdk-wallet-btc`, `@tetherto/wdk-wallet-solana`, `@tetherto/wdk-wallet-spark`, `@tetherto/wdk-wallet-tron`, `@tetherto/wdk-wallet-evm-erc-4337` |
| `displayName` | No | Human-readable name (defaults to `network`) |
| `testnet` | No | `true` to mark as a testnet |
| `indexerSlug` | Required for indexer support | Chain slug used by the WDK indexer API (e.g. `ethereum`, `polygon`, `bitcoin`). If omitted, the indexer is disabled for this network and `wdk get history` will error with `NETWORK_NOT_SUPPORTED`. For most networks the slug equals the network name; smart-account / forked networks point at the underlying chain (e.g. `smart-account-ethereum` uses `"indexerSlug": "ethereum"`). |
| `config` | No | SDK config object (provider URL, chainId, etc.). May be set later via `wdk config set --network <name>`. |
| `tokens` | No | Token registry entries to register atomically with the network. At most one entry may have `isNative: true`. Each entry's shape matches the [Tokens](#tokens) spec. |

The spec is parsed and validated atomically: if any token in `tokens[]` fails validation, the network is not created (full rollback). Unknown top-level fields pass through silently (so you can annotate specs with comments, tags, owner, etc.).

Deleting a custom network (`wdk network delete --name <n>`) also removes its registered tokens.

### Tokens

The CLI ships with a registry (`wdk.tokens.json`) of all known tokens per network — symbol, decimals, contract address, and provider mappings (indexer code, MoonPay asset code, price-feed currency code). The `--token` flag on `get balance` / `send` / `get history` / `buy` / `sell` resolves against this registry.

```bash
wdk token list                                                 # All tokens, grouped by network
wdk token list --network ethereum                              # Filter to one network
wdk token info --network ethereum --token usdt                 # Show full entry

# Add a token from inline JSON or a file
wdk token add '{"network":"ethereum","token":"dai","symbol":"DAI","decimals":18,"isNative":false,"address":"0x..."}'
wdk token add ./dai-on-ethereum.json

wdk token delete --network <n> --token <t>                     # Remove a custom entry
wdk token disable --network <n> --token <t>                    # Hide an entry (built-in or custom)
wdk token enable --network <n> --token <t>                     # Bring it back
```

`wdk token add <data>` takes a single argument — inline JSON or a path to a JSON file. `delete` permanently removes an entry you added; `disable` hides any entry reversibly (native tokens cannot be disabled — disable the network instead).

**Token entry fields — and why each one is needed:**

| Field | Required | What the CLI does with it |
|-------|----------|---------------------------|
| `network` | Yes | Parent network the token belongs to. Must already exist. |
| `token` | Yes | Registry key (lowercased) used by `--token <ticker>` flags across the CLI. |
| `symbol` | Yes | Display label shown in `get balance`, `send` previews, fee lines, and tables (e.g. `1.5 ETH`, `100 USDT`). |
| `decimals` | Yes | Used to convert between the CLI's decimal `--amount` (e.g. `1.5`) and the SDK's base units (wei / satoshi / lamport). Integer 0–24. |
| `isNative` | Yes | Routes transfers through the native-coin path (no contract call) vs the token-contract path. Each network can have **at most one** native entry. |
| `address` | If `!isNative` | Contract / mint address used by the SDK to call `transfer` / `getBalance` on the right token. Required for ERC-20 / SPL / TRC-20; omit for native. |
| `metadata.slugs` | No | How external systems name this token, keyed by system. Each value is a slug string, or an object carrying `slug` plus the extra fields that system's API takes with it. |
| `metadata.slugs.indexer` | No | Token slug sent to the WDK indexer (`/api/v1/{chain}/{indexerSlug}/{slug}/{addr}/token-transfers`). Without it, this token is skipped by `wdk get history`. **Requires the network to also have `indexerSlug` set** — a token slug alone doesn't enable the indexer; the network's `indexerSlug` is what tells the CLI the indexer is available for that chain. |
| `metadata.slugs.moonpay` | No | MoonPay asset code used in the buy/sell URL. Without it, `wdk buy`/`wdk sell` rejects the token. |
| `metadata.slugs.bitfinex` | No | The currency code the price feed knows this token by, when it differs from `symbol`. Without it the CLI asks the feed for `symbol` itself, so most tokens need no entry — see [USD prices](#usd-prices). |

Every entry under `metadata.slugs` is optional. Omit a system when the integration doesn't apply — the rest of the CLI keeps working; only that feature is disabled for the token. The block grows by key, so a newly registered provider needs no schema change: `{"slugs":{"transak":{"slug":"USDT","network":"tron"}}}`. Unknown fields *beside* `slugs` are rejected, so a mistyped mapping fails loudly instead of being dropped. Unknown top-level fields (outside `metadata`) still pass through silently so you can annotate entries with comments, tags, owner, etc.

**What a slug becomes.** The key always means the same thing — *what that system calls this token* — but each consumer uses it in its own idiom, and the CLI never interprets the value:

| system | the slug becomes |
| --- | --- |
| `indexer` | the token segment of the indexer URL |
| a pricing provider | the `from` currency of the USD price lookup |
| a fiat provider | `cryptoAsset` in the SDK's `quoteBuy` / `buy` / `quoteSell` / `sell` calls |

That is why `usdt`, `UST` and `usdt_trx` can all be correct for the same token: three systems, three names.

For a fiat provider the object form splits in two — `slug` fills the contract's required `cryptoAsset`, and **every other key is forwarded verbatim** as the call's `config` bag, which the CLI neither validates nor understands:

```jsonc
"transak": { "slug": "USDT", "network": "tron" }
// → quoteBuy({ cryptoAsset: "USDT", fiatCurrency: "usd", config: { network: "tron" } })
```

This is what lets a new fiat provider be added as data: whatever extra fields it takes, write them beside `slug` and they reach it untouched. For a fiat provider there is deliberately **no fallback** — the CLI never guesses a slug from the token symbol, because a plausible guess can name a real asset on the wrong chain, and the mistake is paid for in real money. Pricing is the one system that does fall back, for the reasons in [USD prices](#usd-prices).

Example full entry (file or inline):

```json
{
  "network": "optimism",
  "token": "usdt",
  "symbol": "USDT",
  "decimals": 6,
  "isNative": false,
  "address": "0x...",
  "metadata": {
    "slugs": {
      "indexer": "usdt",
      "moonpay": "usdt",
      "bitfinex": "UST"
    }
  }
}
```

#### USD prices

USD figures come from `bitfinex`, an entry of the `providers` registry with
`kind: pricing` (see [Provider](#provider)); `wdk provider disable --name
bitfinex` drops the USD column and changes nothing else.

To use a different feed, register one with `kind: pricing`. Exactly one may be
enabled at a time, so disable the current one first:

```bash
wdk module add --name @tetherto/wdk-pricing-coingecko-http
wdk provider disable --name bitfinex
wdk provider add '{"name":"coingecko","kind":"pricing","module":"@tetherto/wdk-pricing-coingecko-http"}'
```

Adding or enabling a second feed is refused, naming the one already on. Whatever
you put in `config` reaches the module untouched, which is where a feed that
keeps its own asset ids wants them — CoinGecko needs
`{"coinIds":{"SOL":"solana","TRX":"tron"}}` for anything outside its small
built-in map.

The CLI asks it for the token's own `symbol`, so **most tokens need no
`bitfinex` slug**. Add one only when the symbol is not what the feed calls the
asset — a different code (Bitfinex lists Tether as `UST`, not `USDT`) or a
testnet-prefixed symbol (`tBTC` → `BTC`). The value is a currency code, not a
trading pair: `tUSTUSD` will not resolve.

Slugs are keyed by provider name, so a feed you add yourself starts with none
and falls back to `symbol` for every token.

Custom entries (added via `token add`) live under `customTokens.<network>.<ticker>` and survive `wdk config reset --all`. Built-in entries can be **overridden** by adding a custom entry with the same ticker — a yellow warning is shown when this happens. `token delete` only removes custom entries; the built-in falls through after deletion.

### Get

```bash
wdk get address --network <network> [--index <n>]              # Derive wallet address
wdk get address --all                                           # All mainnet addresses
wdk get address --all --testnet                                 # All addresses incl. testnets
wdk get balance --network ethereum                              # Native ETH balance
wdk get balance --network ethereum --token usdt                 # ERC-20 by registered ticker
wdk get balance --all                                           # All mainnet balances with USD
wdk get balance --all --testnet                                 # All balances incl. testnets
wdk get history --network ethereum                                              # All supported tokens
wdk get history --network ethereum --token xaut --limit 50                      # XAUT transfers, last 50
wdk get history --network ethereum --from-date 2026-01-01 --to-date 2026-03-31  # Date range filter
wdk get transaction --network ethereum --hash <txHash>                          # Normalized receipt by hash
wdk get transaction --network ethereum --hash <txHash> --finality confirmed     # Block until mined
```

`--token` accepts a registered token ticker (e.g. `usdt`, `eth`, `xaut`). See `wdk token list` for available tokens. Use `wdk token add` to register a new token.

Wallets are derived deterministically from your seed phrase using HD paths (BIP-84 for BTC, BIP-44 for EVM/Solana) — no local state is stored. `get address` works without a provider configured (local derivation only), while `get balance` requires a provider connection.

`get history` needs an indexer — the `wdk-indexer` provider (see [Provider](#provider)). Turn it off with `wdk provider disable --name wdk-indexer`.

Its `config` is passed untouched to [`@tetherto/wdk-indexer-http`](https://github.com/tetherto/wdk-indexer-http), so any option that client takes can be set. Set it as one object:

```bash
wdk config set --key providers.wdk-indexer.config \
  --value '{"baseUrl":"https://wdk-api.tether.io","apiKey":"<key>"}'
```

The object replaces your override for that provider, so include every key you want; anything you leave out falls back to the packaged default.

`get transaction` returns a normalized receipt (`finality`: `pending` | `confirmed` | `final` | `dropped`, plus `success`, `block`, `fee`). Pass `--finality confirmed|final` to block until the target is reached; `--timeout <ms>` caps the wait.

### Send

```bash
wdk send --to <address> --amount <decimal> --network <network>                     # Native (decimal, e.g. 1.5)
wdk send --to <address> --amount <decimal> --token <ticker> --network ethereum     # ERC-20 by registered ticker
wdk send --to <address> --amount <decimal> --token <ticker> --network solana       # SPL by registered ticker
wdk send --to <address> --amount <baseUnits> --base-units --network ethereum       # Opt-in: raw base units
wdk send --to <address> --amount <decimal> --network ethereum --dry-run            # preview without sending
```

`--amount` is decimal by default (e.g. `1.5` for 1.5 ETH, `0.001` for 0.001 BTC, `1.23456789012345678` for full 18-decimal ETH precision). The CLI converts using the token's registered decimals. If the value has more decimal places than the token allows (e.g. `1.12345678` with 6-decimal USDT), it's rejected with `INVALID_AMOUNT`. Pass `--base-units` to interpret the value as raw base units (wei/satoshi/lamport) — useful for scripts that already have BigInt amounts. Fee estimation runs before confirmation; use `--dry-run` to preview the transaction — sender, recipient, amount, fee and USD estimates — without sending.

### Message

```bash
wdk message sign --network ethereum --message "hello"                        # Sign with the account key
wdk message verify --network ethereum --message "hello" --signature <sig>    # Check a signature
```

`message sign` uses each chain's standard scheme (EIP-191 `personal_sign` on EVM). `message verify` reports whether the signature was produced by the wallet account at the given `--index`.

### Swap / Bridge

```bash
wdk swap --network ethereum --from-token usdt --to-token eth --amount-in 100 --dry-run       # swap (exact-in)
wdk swap --network ethereum --from-token usdt --to-token eth --amount-out 0.05 --dry-run     # exact-out
wdk swap --network ethereum --from-token usdt --to-token avax --to-network avalanche --amount-in 100  # cross-chain swap
wdk bridge --network ethereum --token usdt --to-network avalanche --amount 100 --dry-run     # same token, other chain
wdk swap --network ethereum --from-token usdt --to-token eth --amount-in 100 --protocol velora  # force a protocol
```

`wdk swap` exchanges one token for another (add `--to-network` to swap across chains); `wdk bridge` moves the *same* token to another chain (single `--token`, exact-in `--amount`). Both are **best-route**: every installed protocol capable of the request is quoted and the best quote wins (highest output for exact-in, lowest input for `--amount-out`) — pass `--protocol <name>` to force one. Use `--dry-run` to preview the route, amounts, and skipped protocols without executing.

Protocols come from the `providers` registry in `wdk.config.json`. Each entry names the module that implements it and declares its `kind` — for routing, `swap` (same network), `bridge` (same token, another network), or `swidge` (both) — and that declaration is what decides which protocols a request quotes: `wdk swap` quotes the `swap` and `swidge` entries, `wdk bridge` the `bridge` and `swidge` ones. Add more with `wdk module add`.

### Method

```bash
wdk method list --network spark                                   # Methods declared by the network's module
wdk method list --all                                             # Every module's declared methods
wdk method call --network spark --name getStaticDepositAddress    # Invoke a read method
wdk method call --network spark-regtest --name claimStaticDeposit --txid <btc-txid>  # Invoke a write method
wdk method call --network ethereum --name getAllowance --token <address> --spender <address>
wdk method call --network ethereum --name approve --token <address> --spender <address> --amount <baseUnits>
```

Wallet modules expose chain-specific methods beyond the generic interface (address, balance, send). `wdk method` invokes the ones declared in the catalog (`wdk.config.json`) under the module's `methods` entry — each with a `read`/`write` kind and a typed parameter schema. Method parameters are passed as flags: camelCase parameter names map to kebab-case flags (`maxFee` → `--max-fee`), `bigint` parameters take integer strings in base units (e.g. sats), `string[]` parameters take comma-separated values, and structured parameters (nested objects or arrays of them) take a JSON string — with `bigint` fields inside the JSON given as strings so amounts never lose precision. Only declared methods are invocable — the daemon re-validates every call against its own catalog copy.

### Buy / Sell (On/Off Ramp)

```bash
# Buy crypto with fiat
wdk buy --network ethereum --token eth --fiat-amount 100 --provider moonpay
wdk buy --network bitcoin --token btc --crypto-amount 0.05 --provider transak

# Sell crypto for fiat
wdk sell --network ethereum --token eth --fiat-amount 200 --provider moonpay
wdk sell --network tron --token usdt --crypto-amount 50 --provider transak
```

Fiat providers come from the provider registry, like swap and bridge, and can be added with `wdk provider add`. **MoonPay and Transak both ship enabled**, so `--provider` is required until you disable one. Configure whichever you use:

```bash
wdk config set --key providers.moonpay.config.apiKey --value <your-publishable-key>
wdk config set --key providers.moonpay.config.signUrl --value <your-sign-url>
wdk config set --key providers.moonpay.config.environment --value sandbox    # or production

wdk provider disable --name transak     # or just turn one off
```

`signUrl` is an endpoint the CLI POSTs to, not a value passed on: these providers mint their widget URL on your backend, where the API secret lives.

**Options:**

| Flag | Description |
|------|-------------|
| `--network <network>` | Blockchain network (required) |
| `--token <token>` | Crypto asset code, e.g. `usdt`, `eth`, `btc` (required) |
| `--provider <name>` | Fiat provider; required while more than one is enabled |
| `--fiat-currency <currency>` | Fiat currency code (default: `usd`) |
| `--fiat-amount <value>` | Fiat amount (mutually exclusive with `--crypto-amount`) |
| `--crypto-amount <value>` | Crypto amount (mutually exclusive with `--fiat-amount`) |

Supported tokens are whatever the provider has a mapping for — `metadata.slugs.<provider>` in `wdk.tokens.json`, or on a custom token added via `wdk token add`. There is no fallback: an unmapped token is an error naming the tokens that provider does carry, never a guess from the symbol.

### Adding another fiat provider

Every fiat module implements WDK's `FiatProtocol`, so adding one needs no CLI
code. Register it like any other provider:

```bash
wdk module add --name @banxa/wdk-protocol-fiat-banxa
wdk provider add '{"name":"banxa","kind":"fiat","module":"@banxa/wdk-protocol-fiat-banxa",
                   "config":{"apiKey":"","widgetUrl":""},"endpointKeys":["widgetUrl"]}'
wdk config set --key overrides.tokens.ethereum/usdt.metadata.slugs.banxa --value '{"slug":"USDT","network":"ethereum"}'
```

`endpointKeys` names the config keys the module takes as a **callback** rather
than a value. The CLI stores a URL for each and POSTs to it when the module
calls back — that is how a provider that mints its widget URL on your backend
is configured without writing code.

A provider that ships with the CLI is the same shape, declared in
`wdk.config.json` instead:

```jsonc
"transak": {
  "kind": "fiat",
  "module": "@transak/wdk-protocol-fiat-transak",
  "config": { "apiKey": "", "widgetUrl": "", "getOrder": "", "environment": "" },
  "endpointKeys": ["widgetUrl", "getOrder"]
}
```

Users then configure and toggle it like any other provider:

```bash
wdk provider list
wdk config set --key providers.<name>.config.apiKey --value <key>
wdk provider disable --name <name>
wdk buy --provider <name> --network ethereum --token eth --fiat-amount 100
```

`--provider` is only required when more than one fiat provider is available.


MoonPay is an entry of the `providers` registry with `kind: fiat` (see [Provider](#provider)), so it is configured like any other provider and `wdk provider disable --name moonpay` turns `buy` and `sell` off:

```bash
wdk config set --key providers.moonpay.config.apiKey --value <key>    # also signUrl, environment
wdk provider info --name moonpay                                      # what the module receives
```

The pre-registry `ramp.moonpay.*` keys are **no longer read**. An existing setup must be moved to `providers.moonpay.config.*` with the commands above, or the provider comes back unconfigured.

### Provider

```bash
wdk provider list                                  # Registered providers with kind, module and status
wdk provider info --name symbiosis                 # Config the module receives, in general and per network
wdk provider add '{"name":"lifi","kind":"swidge","module":"@lifi/wdk-protocol-swidge-lifi"}'
wdk provider add ./lifi.json                       # Same, from a file
wdk provider delete --name lifi                    # Remove a provider you added
wdk provider disable --name rhinofi                # Leave it out of routing, reversibly
wdk provider enable --name rhinofi
```

A **provider** is a named, configured use of a protocol module: `velora` is the swap protocol backed by `@tetherto/wdk-protocol-swap-velora-evm`. The packaged ones live in the `providers` registry of `wdk.config.json`; your own are stored in user config and merged after them.

Each entry declares a `kind` — `swap`, `bridge`, `swidge` (which serves both), `fiat`, or `pricing` — and that declaration is what decides which requests reach it. `wdk swap` quotes the `swap` and `swidge` providers, `wdk bridge` the `bridge` and `swidge` ones, `wdk buy` / `wdk sell` use the `fiat` ones, and the `pricing` entry supplies every USD figure, all without importing a module first.

To register your own, install the package with `wdk module add`, then name it in a spec:

| Field | Required | Meaning |
|---|---|---|
| `name` | Yes | Short name used by `--protocol`. Lowercase alphanumeric with hyphens, and not one already registered. |
| `kind` | Yes | `swap`, `bridge`, `swidge`, `fiat`, or `pricing`. Checked against the module when you add it, so a mistyped kind fails then rather than at quote time. Only one `pricing` provider may be enabled at a time — adding or enabling a second is refused and names the active one. |
| `module` | Yes | The package backing it. Must already be registered, built-in or added with `wdk module add`. |
| `config` | No | Settings applied on every network, such as an API key. |
| `networks` | No | Per-network settings keyed by network name, shallow-merged over `config`. |
| `endpointKeys` | No | Config keys the module takes as a **callback** rather than a value (fiat providers that mint a widget URL on your backend). The CLI stores a URL for each and POSTs to it when the module calls back. |

Because the module runs inside the wallet daemon, adding, deleting or toggling a provider requires the default wallet's passphrase and locks the wallets, the same as `module add`. Disabling follows the rule the other registries use: a disabled provider keeps showing in `provider list` with a `disabled` status so you can find it again, a provider hidden by its disabled module drops out of the listing and cannot be toggled until the module is back, and deleting your own provider also drops any override it had.

#### Provider configuration

Settings are changed with `wdk config set`, for packaged and user-added providers alike. Everything about a provider lives under one key, with per-network settings nested inside it:

```bash
wdk config set --key providers.rhinofi.config.apiKey --value <key>                          # every network
wdk config set --key providers.velora.networks.ethereum.swapMaxFee --value 200000000000000  # one network
wdk config reset --key providers.rhinofi.config.apiKey                                      # back to the packaged value
wdk provider info --name rhinofi                                                            # what the module receives
```

Per-network settings go under the provider rather than under `config set --network`, because `networks.<network>` in your config is handed to the wallet module verbatim as its SDK config.

Four layers are shallow-merged, each winning over the ones above it:

| | Layer |
|---|---|
| 1 | Packaged `providers.<name>.config` |
| 2 | Your `providers.<name>.config` |
| 3 | Packaged `networks.<network>.providers.<name>`, or a user-added provider's own `networks.<network>` |
| 4 | Your `providers.<name>.networks.<network>` |

`wdk provider info` prints the result of that merge, in general and for each network that overrides something, so it is the way to check what a module will actually be given. Changing any provider config locks the wallets, since the daemon caches a protocol instance per account.

### Module

```bash
wdk module list                                            # Built-in and custom modules: pinned vs installed
wdk module add --name @tetherto/wdk-wallet-ton             # Add a custom module (latest, pinned once)
wdk module add --name @tetherto/wdk-wallet-ton@1.0.0-beta.12   # Pin a specific version
wdk module remove --name @tetherto/wdk-wallet-ton          # Remove a custom module
wdk module disable --name @tetherto/wdk-wallet-solana      # Disable a module and everything it backs
wdk module enable --name @tetherto/wdk-wallet-solana       # Re-enable it
wdk module add --name @tetherto/wdk-wallet-evm@1.0.0-beta.20   # Replace a built-in module's version
wdk module remove --name @tetherto/wdk-wallet-evm          # Restore its default version
```

Built-in modules ship as regular npm dependencies of the CLI — installing the CLI installs them, with no lifecycle scripts. `wdk module add` registers an *additional* package (stored in user config, pinned to an exact version) and installs it; because module code runs inside the wallet daemon, adding or removing one requires the default wallet's passphrase to confirm (set `WDK_PASSPHRASE` for non-interactive use), same as `network create` and `token add`. After adding, the module can back a custom network — `wdk network create '{"network":"ton","module":"@tetherto/wdk-wallet-ton",...}'` — and a running daemon keeps the previously loaded code, so lock and unlock again to pick up module changes.

Any entry can be disabled — built-in or your own. Each command matches its own registry exactly: `--name` is a module **package** name here, a **network** name for `wdk network enable|disable`, a **provider** name for `wdk provider enable|disable`, and `--network` + `--token` for `wdk token enable|disable`:

```bash
wdk module   disable --name @tetherto/wdk-wallet-tron   # module: hides every network and provider it backs
wdk network  disable --name tron                        # one network
wdk provider disable --name rhinofi                     # one provider
wdk token    disable --network ethereum --token usdt    # one token
```

The rule is **everything can be disabled; only entries you created can be deleted** — built-ins ship inside the package, so there is nothing to delete, and `delete` on your own entry also drops any override it had. Disabling is reversible: `module list`, `network list`, `provider list` and `token list` keep showing disabled entries with a `Status` of `disabled` (so you can see what to re-enable), and `network info` / `provider info` / `token info` still print the full entry. What the entry *contains* is unavailable while it is off: a disabled module's networks and providers drop out of their listings and cannot be toggled until the module is back, and on a disabled network `token list --network <n>`, `token info` and `method list` fail — as does any command that would *use* it, each with the exact enable command in the hint.

Two levels, then: a **module** is the package, installed, pinned and versioned, while a **network** or a **provider** is a configured use of one. Disabling a module hides every network and provider it backs; disabling a network or provider hides that one entry. Native tokens cannot be disabled — disable the network instead.

Choices are stored in user config under `overrides` as deltas — only what you changed, never a copy of the defaults — so a CLI upgrade that ships new modules, versions, networks, providers, or tokens applies automatically to everything you have not overridden, with no migration step. Re-enabling deletes the delta, and the key disappears once the last one is gone. `wdk module list` also marks a module `overridden` with its `(default: …)` version, or `stale override` for an entry the catalog no longer ships (harmless; clear it by enabling that name). `--json` output carries the state directly: networks gain an `enabled` field, and token listings include a `disabled` array of `<network>/<token>` ids. The MCP server lists only usable entries, so agents are never offered a disabled network or token. Any enable/disable locks the wallets, like other SDK-affecting config changes — unlock again to apply.

Custom modules are not package.json dependencies, so a plain `npm install` prunes them from `node_modules`. `wdk module list` shows them as `not installed`; re-running `wdk module add --name <pkg>` reinstalls them at their registered pin.

For maintainers: module pins live in the `modules` registry of `wdk.config.json`. After adding, removing, or bumping a module, run `npm run sync-modules` to reconcile the `package.json` dependencies (adds and updates catalog modules, removes redundant `wdk-wallet-*` / `wdk-protocol-*` deps no longer in the catalog), then `npm install` to refresh the lockfile — a unit test fails if they disagree.

### Configuration

Config read commands (`get`, `path`) work without a wallet. Write operations (`set`, `reset`) require an unlocked wallet. All config commands support `--json`.

```bash
# Get
wdk config get --all                                            # Show all config
wdk config get --key providers.moonpay.config.apiKey            # Show a specific value
wdk config get --network ethereum                               # Show Ethereum config
wdk config get --key provider --network ethereum                # Show a network-specific value

# Set
wdk config set --key providers.moonpay.config.apiKey --value pk_test_...   # Set a value
wdk config set --key provider --value <rpc-url> --network ethereum              # Network-scoped value
wdk config set --key providers.moonpay.config --value '{"apiKey":"...","signUrl":"...","environment":"sandbox"}'  # JSON object
wdk config set --value '{"provider":"https://...","transferMaxFee":5000}' --network optimism    # Full network config

# Reset
wdk config reset --key provider --network ethereum              # Reset a key to default
wdk config reset --all                                          # Reset everything to factory defaults
                                                                # (preserves defaultWallet, customNetworks, customTokens)

# Path
wdk config path                                                 # Config file path
```

Values passed to `--value` support JSON — objects and arrays are parsed and stored as structured data. Use `--network` to scope config to a specific network. When `--key` is omitted with `--network`, the entire network config is set.

Network configuration is passed directly to the wallet SDK. Refer to each [wallet module's documentation](https://docs.wdk.tether.io/sdk/wallet-modules) for supported config keys. Default values are in [`wdk.config.json`](wdk.config.json).

### Global Flags

| Flag | Description |
|------|-------------|
| `--index <n>` | Account index (default: 0) |
| `--wallet <name>` | Wallet name (uses default wallet if omitted) |
| `--json` | Machine-readable JSON output |
| `--verbose` | Debug logging |

## Supported Networks

All built-in networks are defined in [`wdk.config.json`](wdk.config.json). Run `wdk network list` to see all available networks.

Additional networks can be added with `wdk network create`. See [Adding Custom Networks](#adding-custom-networks).

## Non-Interactive Mode

All commands support `--json` for machine-parseable output. Commands that require passphrase input (wallet create, unlock, export, delete, and config set/reset) can be run non-interactively by setting the `WDK_PASSPHRASE` environment variable. `wallet import` additionally reads the seed phrase from stdin with `--seed-stdin`. Piped input is read to the end, so the phrase can span several lines, but the input must be closed and contain nothing else. In a terminal, only the first line is read. `wallet change-passphrase` reads the new passphrase from stdin with `--new-passphrase-stdin`.

```bash
# CI/CD: create and unlock a wallet without interactive prompts
WDK_PASSPHRASE=mypass wdk wallet create --name ci-wallet --json
WDK_PASSPHRASE=mypass wdk wallet unlock --name ci-wallet --ttl 0 --json

# Docker: unlock at container start
WDK_PASSPHRASE=$WALLET_PASS wdk wallet unlock --name default --ttl 0 --json

# Import a seed from a secret manager or file — never echo a real seed
op read "op://vault/wallet/seed" | WDK_PASSPHRASE=mypass wdk wallet import --name restored --seed-stdin --json
wdk wallet import --name restored --seed-stdin --json < /run/secrets/seed

# Rotate a wallet passphrase
printf '%s\n' "$NEW_PASS" | WDK_PASSPHRASE=$OLD_PASS wdk wallet change-passphrase --name ci-wallet --new-passphrase-stdin --json

# Scripting: check balance and parse output
wdk get balance --network ethereum --json | jq '.balance'
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `WDK_PASSPHRASE` | Wallet passphrase (skip interactive prompt) |

## Security

- Seed phrases encrypted at rest (AES-256-GCM + scrypt), per-wallet passphrases with unique salt per wallet
- Seeds and passphrases never accepted as CLI arguments
- Unix socket with 0700 permissions (same-user access only, like ssh-agent)
- No telemetry, no analytics, no external data collection

### Trust model

The daemon's trust boundary is the user account. The socket and the config
directory are mode 0700, so another user cannot reach the daemon — but any
process running as you can. While a wallet is unlocked, such a process can sign
and send with it without knowing the passphrase. This is by design.

Everything local is inside that boundary, so a check made against a file on disk
can be forged by anyone able to rewrite that file. The passphrase prompts on
commands that change configuration confirm intent; they do not authorize.

The daemon grants use of a key, never the key: no action returns seed material,
and `wdk wallet export` requires the passphrase even while the wallet is
unlocked.

Some effects outlive a lock. A token allowance stays on-chain until it is used
up or revoked (approve 0), whether it came from `call_method approve` or a swap
or bridge's approval step. A signature from `sign_message` stays valid even
after the wallet is locked or deleted; the wallet can't revoke it.

### Data flow

1. **Unlock**: User unlocks a wallet by name → passphrase sent to daemon over Unix socket → daemon decrypts seed via scrypt + AES-256-GCM → initializes WDK instance in RAM → starts per-wallet TTL timer
2. **Request**: CLI/MCP sends operation (e.g. `get_address`) with wallet name over Unix socket → daemon performs crypto operation → returns result only
3. **Lock**: Individual wallet locked → WDK instance disposed and cleared. When last wallet locks → daemon exits

### Encrypted wallet files

Each wallet is stored in its own directory as `~/.config/wdk-cli/wallets/<name>/seed.enc`:

```json
{ "version": 1, "salt": "...", "iv": "...", "tag": "...", "ciphertext": "..." }
```

Per-wallet passphrase with unique random salt → unique derived key per wallet.

## AI Agent Integration

AI agents interact with wdk-wallet in two ways, depending on their environment:

### MCP — structured tools for AI models

For AI models in MCP clients (Claude Desktop, Claude Code, OpenClaw, etc.). MCP isn't a sandbox: it only limits an agent when the client gives it no other route, such as a shell.

```bash
wdk mcp setup --ai-tool claude-desktop    # Configure for Claude Desktop
wdk mcp setup --ai-tool claude-code       # Configure for Claude Code
wdk mcp setup --ai-tool openclaw          # Configure for OpenClaw

wdk mcp remove --ai-tool claude-desktop   # Remove configuration
wdk mcp verify-setup --ai-tool claude-code # Verify config and test MCP server
wdk mcp list                               # Show status across all AI tools
```

Setup auto-detects the Node.js path, validates the MCP server, and writes the config. For Claude Code and OpenClaw, it uses their native CLI (`claude mcp add`, `openclaw mcp set`). For Claude Desktop, it writes the config file directly.

**MCP Tools:**

| Tool | Parameters | Description |
|------|-----------|-------------|
| `get_networks` | `testnet?`, `mainnet?` | List all supported blockchain networks |
| `list_tokens` | `network?` | List registered tokens (omit network for every network) |
| `get_token` | `network`, `token` | Get a single registered token entry (symbol, decimals, address, provider mappings) |
| `list_wallets` | none | List wallets with their default flag, lock state and session time |
| `get_address` | `network?`, `index?`, `testnet?`, `wallet?` | Get wallet address (omit network for all) |
| `get_balance` | `network?`, `token?`, `index?`, `testnet?`, `wallet?` | Get balance with USD values (omit network for all). `token` is a registered ticker. |
| `get_history` | `network`, `token?`, `limit?`, `index?`, `fromDate?`, `toDate?`, `wallet?` | Transaction history (requires indexer API) |
| `send_token` | `to`, `amount`, `baseUnits?`, `network`, `token?`, `index?`, `dryRun?`, `wallet?` | Send tokens. `amount` is decimal by default; set `baseUnits=true` to interpret as base units. Returns dry-run preview by default; set `dryRun=false` to execute |
| `buy_crypto` | `network`, `token`, `fiatCurrency?`, `fiatAmount?`, `cryptoAmount?`, `provider?`, `index?`, `wallet?` | Buy crypto with fiat. Returns the provider's URL. `provider` is required while more than one fiat provider is enabled. |
| `sell_crypto` | `network`, `token`, `fiatCurrency?`, `fiatAmount?`, `cryptoAmount?`, `provider?`, `index?`, `wallet?` | Sell crypto for fiat. Returns the provider's URL. `provider` is required while more than one fiat provider is enabled. |
| `list_methods` | `network?` | List a wallet module's chain-specific methods (omit network for all modules). Each entry includes its kind (read/write) and parameter schema. |
| `call_method` | `network`, `name`, `args?`, `index?`, `wallet?` | Invoke a declared module method. `args` maps parameter names to string values, using the declared camelCase name — `{"maxFee": "1000"}`, not the CLI flag `--max-fee`. A structured parameter's value is a JSON-encoded string. |
| `swap_token` | `network`, `fromToken`, `toToken`, `toNetwork?`, `amountIn?`, `amountOut?`, `recipient?`, `protocol?`, `index?`, `dryRun?`, `wallet?` | Swap tokens via the best available protocol, cross-chain when `toNetwork` is set. Give exactly one of `amountIn` and `amountOut`. |
| `bridge_token` | `network`, `token`, `toNetwork`, `amount`, `recipient?`, `protocol?`, `index?`, `dryRun?`, `wallet?` | Bridge a token to another chain via the best available protocol. |
| `sign_message` | `network`, `message`, `index?`, `wallet?` | Sign a message with the wallet account's private key |
| `verify_message` | `network`, `message`, `signature`, `index?`, `wallet?` | Verify a message signature against the wallet account's key |
| `get_transaction` | `network`, `hash`, `finality?`, `timeout?`, `index?`, `wallet?` | Get a transaction's normalized receipt by hash. Set `finality` to block until it reaches that target, with `timeout` in milliseconds |

All wallet-dependent tools accept an optional `wallet` parameter (uses default wallet if omitted).

**Important: `send_token`, `swap_token` and `bridge_token` require two calls.** These tools default to `dryRun=true` (preview mode). AI agents must:
1. Call the tool first to get a preview
2. Show the preview to the user and wait for confirmation
3. Call the tool again with `dryRun=false` only after the user confirms

**Important: `call_method` write methods require user confirmation.** Only methods declared in the catalog are invocable. Methods with kind `write` move funds or mutate on-chain state and have no preview mode — AI agents must show the exact method and args to the user and call `call_method` only after the user explicitly confirms. `read` methods can be called freely.

**Important: `sign_message` requires user confirmation.** Signatures can authorize actions on some chains and there is no preview mode — AI agents must show the exact message to the user and call `sign_message` only after the user explicitly confirms.

These confirmations are instructions to the agent. The server doesn't enforce them.

None of these tools lets the model run shell commands, browse the filesystem or read seed material.

### CLI — for local AI agents

For AI agents with full system access (Claude Code, OpenClaw, custom agents). The agent runs `wdk` commands directly with `--json` for machine-parseable output.

```bash
wdk get balance --network ethereum --json
wdk send --to 0xRECIPIENT --amount 1.23456 --network ethereum --dry-run --json   # decimal accepted (up to token precision)
wdk send --to 0xRECIPIENT --amount 100.5 --token usdt --network ethereum --json  # decimal USDT by ticker
```

The `SKILL.md` file contains complete instructions for AI agents — commands, workflows, error handling, and amount conversions. Feed it as context to your agent.

### Before using either mode

Create and unlock wallets first:
```bash
wdk wallet create --name default --words 24
wdk wallet unlock --name default --ttl 30
```

Neither mode contains the agent: while a wallet is unlocked, the agent can spend from it and sign with it. See [Trust model](#trust-model).

## Development

```bash
npm test                  # Run unit tests
npm run test:integration  # Run integration tests (spawns CLI in isolated temp dir)
npm run format            # Format with Prettier
npm run format:check      # Check formatting
```

This project is plain JavaScript (ESM) — no build step. Source under `src/` is run directly via the `bin/*.mjs` entry points.

## License

This project is licensed under the Apache License 2.0 - see the [LICENSE](LICENSE) file for details.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## Support

For support, please open an issue on the GitHub repository.

