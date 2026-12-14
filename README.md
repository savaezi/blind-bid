# 🔐 Blind Bid — Beat the House, Reveal Nothing

A sealed-bid game that **only works because the bids stay encrypted**.

You pick a secret bid from **1–127**. It is encrypted in your browser before it ever
leaves the page. The house bid is generated onchain as **encrypted randomness**
(`FHE.randEuint8(128)`, uniform 0–127) — nobody ever sees it. The smart contract
compares the two ciphertexts, mints your reward as a **confidential ERC-7984 token**
amount, and reveals exactly one thing: **whether you won**.

Low bids pay more but win less often. That tension is the whole game:

| Your bid | Win chance | Reward if you win |
|---------:|-----------:|------------------:|
| 16       | ~12.5%     | 112 chips         |
| 64       | ~50%       | 64 chips          |
| 112      | ~87.5%     | 16 chips          |
| 127      | ~99.2%     | 1 chip            |

Built with FHE (Fully Homomorphic Encryption) for confidential smart contracts,
deployed on **Sepolia testnet**. Chips have no monetary value.

> This project is not audited, endorsed or operated by Zama. Use at your own risk.

**Live demo:** [blind-bid-three.vercel.app](https://blind-bid-three.vercel.app/) — connect MetaMask on Sepolia (a little Sepolia ETH for gas) and play a full round
**Contract (Sepolia):** [0x619d75fE1121f5041e20A09C1f2CEDeD64118Bc9](https://sepolia.etherscan.io/address/0x619d75fE1121f5041e20A09C1f2CEDeD64118Bc9) · [deploy tx](https://sepolia.etherscan.io/tx/0xfc79946693612404252e81403d16e3d397f8084801353a88714409b3d1045c3a) (block 12337952, record in `deployments/sepolia.json`) — **source verified on Etherscan** (Solidity 0.8.27, optimizer 800 runs), Sourcify, and Routescan
**Code:** https://github.com/savaezi/blind-bid
**Video pitch:** [3-minute pitch](https://drive.google.com/file/d/1o3rTLcIw-wqVZN70lHNbUCyJAbq7aK3a/view?usp=sharing)
**X thread:** [https://x.com/0xmeshki/status/2132594874977308757](https://x.com/0xmeshki/status/2132594874977308757) — by [@0xmeshki](https://x.com/0xmeshki)
**Author:** [@0xmeshki](https://x.com/0xmeshki) · [github.com/savaezi](https://github.com/savaezi)

---

## How a round works

1. **Encrypt (browser).** The frontend uses `@zama-fhe/relayer-sdk`
   (`initSDK` → `createInstance(SepoliaConfig)` → `createEncryptedInput(...).add8(bid).encrypt()`)
   to turn your bid into an `externalEuint8` handle + input proof. The plaintext
   bid never touches the network or the chain.
2. **Play (one transaction).** `BlindBid.play(encryptedBid, inputProof)`:
   - `playerBid = FHE.fromExternal(encryptedBid, inputProof)` — verified and imported, still encrypted.
   - `houseBid = FHE.randEuint8(128)` — encrypted onchain randomness, uniform in [0, 127].
   - `won = FHE.and(FHE.gt(playerBid, houseBid), FHE.le(playerBid, 127))` — the entire
     outcome, computed on ciphertexts. (Validity is folded into the encrypted
     computation because the contract cannot see the bid to `require()` on it:
     a bid above 127 simply can never win.)
   - `reward = FHE.select(won, 128 - playerBid, 0)` is **minted to you as an
     ERC-7984 confidential token** (`Blind Bid Chips`, `BID`) via OpenZeppelin
     Confidential Contracts. The amount is never revealed; your balance is an
     encrypted balance only you can decrypt.
   - `FHE.makePubliclyDecryptable(won)` — the **single public reveal** of the game.
   - Emits `RoundPlayed(roundId, player, wonHandle)`.
3. **Reveal (browser).** The frontend parses `RoundPlayed`, calls
   `publicDecrypt([wonHandle])`, and shows win/lose. Both bid handles are displayed
   in the round history as opaque ciphertext pointers — they cannot be decrypted
   by anyone, including the player who placed the bid (no `FHE.allow` is ever
   granted for either bid).

### What stays encrypted, and why the game breaks if it's public

| Value | Who can decrypt it? |
|-------|---------------------|
| Your bid | **Nobody** |
| House bid | **Nobody** |
| Reward amount | **Nobody** (minted as encrypted ERC-7984 amount) |
| Your chip balance | **Only you** (ERC-7984 encrypted balance, user-decryption) |
| Win / lose | **Everyone** (intentionally — that's the game result) |

On a transparent blockchain this game is impossible:
- If the house bid were public, you would always bid exactly one more than it and win every round.
- If player bids were public, everyone's strategy and risk appetite would be visible forever, and later players could copy or counter earlier ones.
- If rewards/balances were public, your winnings would leak information about your bids (`reward = 128 - bid`).

Confidentiality isn't decoration here — remove it and there is no game left.

### Fairness

- The house bid comes from **encrypted onchain randomness** generated inside the
  same transaction that settles the round. It cannot be chosen, previewed, or
  changed by the contract owner, the player, or a block producer reading calldata
  (the player's bid is ciphertext, so there's nothing to front-run either).
- The rules are fixed in the contract: house uniform in [0, 127], you win iff
  `house < bid ≤ 127`, reward `128 - bid`. Anyone can verify a round happened and
  decrypt its result from the `RoundPlayed` event; the result decryption is
  produced by the threshold KMS, not by the game operator.
- Expected value (`bid/128 × (128 − bid)`) peaks at bid = 64 and falls off
  symmetrically, so aggressive low bids and safe high bids are both viable
  strategies — exactly the risk-appetite decision a sealed bid is supposed to force.

## Repository layout

```
contracts/BlindBid.sol   Game + ERC-7984 confidential chip token (one contract)
test/BlindBid.ts         FHEVM mock tests (7 tests)
deploy/deploy.ts         Hardhat deploy script (Sepolia)
frontend/                Vite vanilla-JS app (ethers + relayer-sdk)
docs/PITCH_SCRIPT.md     3-minute real-person video script
docs/X_THREAD.md         X thread draft
vercel.json              Frontend build + COOP/COEP headers for the FHE WASM SDK
```

## Run it locally

Prerequisites: Node.js ≥ 20, npm.

```bash
npm install
npm run compile   # compile contracts + generate types
npm test          # FHEVM mock tests
npm run dev       # frontend dev server (needs a deployed contract address, below)
```

## Deploy to Sepolia

The live deployment above is recorded in `deployments/sepolia.json`. To redeploy,
you need a wallet with a little **Sepolia ETH**. Credentials come from the
environment / Hardhat vars — never commit them:

```bash
# Option A: private key of a testnet-only wallet (env only, never in a file)
PRIVATE_KEY=0x... npm run deploy:sepolia

# Option B: mnemonic via Hardhat vars
npx hardhat vars set MNEMONIC          # deployer wallet mnemonic (testnet only!)
npm run deploy:sepolia
# → prints: BlindBid contract: 0x...
```

RPC: set `SEPOLIA_RPC_URL` to any Sepolia RPC, or `INFURA_API_KEY` via Hardhat
vars; with neither set, a public Sepolia RPC is used by default. Optional
contract verification needs `ETHERSCAN_API_KEY` (env or Hardhat vars).

Optional verification:

```bash
npx hardhat verify --network sepolia 0x619d75fE1121f5041e20A09C1f2CEDeD64118Bc9
```

Then point the frontend at the contract, either way:

- **Env var (recommended for the public demo):** copy `frontend/.env.example` to
  `frontend/.env.local` and set `VITE_CONTRACT_ADDRESS=0x...`, or set the same
  variable in Vercel (below).
- **In the UI:** paste the address into the Contract field on the page.

## Deploy the frontend (Vercel)

1. Push this repo to GitHub.
2. Import it in Vercel. `vercel.json` already sets the build command
   (`npm run build:frontend`), output directory (`frontend/dist`), and the
   `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` headers the
   FHE relayer SDK's WASM workers need.
3. Add Environment Variable `VITE_CONTRACT_ADDRESS` = your deployed Sepolia address.
4. Deploy, open the URL, connect MetaMask on Sepolia, and play a full round
   before submitting anything.

## Tests

`npm test` runs against the FHEVM mock and covers:

- ERC-7984 token identity (name/symbol) and initial state
- A round played from an encrypted input emits `RoundPlayed` and stores handles
- The `won` handle public-decrypts to a bool **consistent with the confidential
  reward**: the player's decrypted balance is exactly `128 - bid` on a win, `0` on a loss
- A bid above 127 can never win and mints nothing
- A bid of 0 can never win
- **Neither bid is publicly decryptable** — only the `won` flag is
- Multiple rounds/players increment counters independently

## Submission checklist

- [x] Contract deployed to Sepolia; address added above and in `VITE_CONTRACT_ADDRESS`
- [x] Frontend deployed (Vercel: https://blind-bid-three.vercel.app/) and **full rounds played end-to-end** on Sepolia
- [x] Repo public on GitHub with this README (demo/contract/code links filled in; video/X links added at submission)
- [x] 3-minute **real-person** video pitch recorded (script in `docs/PITCH_SCRIPT.md`) — no AI video/voice
- [x] X thread/article published introducing the project (draft in `docs/X_THREAD.md`)
- [x] Project name does **not** include "Zama" (Blind Bid ✓)
- [x] Disclaimer present in app footer and this README ✓
- [ ] Form fields ready: email, GitHub, X (required); LinkedIn/team (optional)
- [ ] ⚠️ **One project per email, and submissions cannot be edited after submission** — double-check every link before hitting submit

## Attribution

Scaffolded from the official
[fhevm-hardhat-template](https://github.com/zama-ai/fhevm-hardhat-template)
(BSD-3-Clause-Clear, license retained in `LICENSE`), using `@fhevm/solidity`,
`@fhevm/hardhat-plugin`, `@zama-fhe/relayer-sdk`, and OpenZeppelin
`@openzeppelin/confidential-contracts` for ERC-7984.

This project is not audited, endorsed or operated by Zama. Use at your own risk.
