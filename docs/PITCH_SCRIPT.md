# Blind Bid — 3-minute video pitch script

**Rules:** real person on camera, your own voice. No AI-generated video or voice.
**Setup:** face cam in a corner + screen share of the live demo. Have MetaMask
connected on Sepolia with the contract address already set, and do one practice
round before recording so there are no surprises. Total runtime target: **2:45–3:00**.

---

### 0:00–0:25 — The hook (face cam, demo visible behind you)

> "On a normal blockchain, you can't play a sealed-bid game. Every bid is public,
> so the last player always wins. I'm Amirhossein, and I built **Blind Bid** — a
> game against the house where *neither* bid is ever revealed. Not mine, not the
> house's. Only win or lose."

**Screen:** demo homepage, hero visible.

### 0:25–0:55 — The game in one breath

> "I pick a bid from 1 to 127. Low bid, big payout, low chance. High bid, small
> payout, almost guaranteed. If my bid beats the house's secret bid, I win
> 128 minus my bid, in confidential chips."

**Screen:** drag the slider — show win chance and payout changing (16 → 112 chips,
then 112 → 16 chips). Settle on a bid around 40–64 for the live round.

### 0:55–1:45 — Live round (the important part — don't rush it)

> "Watch what actually leaves my browser. I click play… my bid is encrypted
> *here*, on my machine, before anything is sent."

**Screen:** click **Encrypt bid & play**, point at the step list as it moves:
encrypting → sending → confirming. Approve in MetaMask.

> "The house bid is generated inside the contract as encrypted randomness.
> The contract compares two ciphertexts. It never decrypts my bid — it *can't*."

**Screen:** result reveals (win or lose — either is fine, react naturally).
Scroll to round history.

> "And here's the proof. This is my transaction. This handle is the result —
> anyone can decrypt it, that's the point. And this one is the house bid.
> It stays sealed forever. Nobody will ever know how close that was."

**Screen:** point at the won handle and house-bid handle in history; optionally
click through to the Sepolia Etherscan tx for 3–4 seconds.

### 1:45–2:25 — Why FHE + ERC-7984

> "Three things stay encrypted: my bid, the house bid, and the reward. The chips
> are an ERC-7984 confidential token — the contract mints `select(won, 128 - bid, 0)`
> without the amount ever being public. If the reward were public, it would leak
> my bid, because reward equals 128 minus bid. My balance is encrypted too —
> only I can decrypt it."

**Screen:** click **Decrypt my chip balance**, sign, show the number.
Then briefly show the contract code: `play()` — `randEuint8`, `gt`, `select`,
`makePubliclyDecryptable(won)`. One screen, ~10 seconds, don't read code aloud.

### 2:25–3:00 — Close

> "Remove the encryption and the game instantly breaks: you'd see the house bid
> and bid exactly one more, every time. With FHE, the sealed bid finally works
> onchain. Blind Bid is live on Sepolia — link below, come beat the house.
> Reveal nothing."

**Screen:** back to demo hero / your face. End cleanly, no trailing silence.

---

## Recording checklist

- [ ] Live demo URL open, wallet connected on Sepolia, Sepolia ETH available
- [ ] One practice round done (also warms up the encryption SDK)
- [ ] Notifications / other tabs closed; screen at 1080p if possible
- [ ] Say your name and the project name in the first 25 seconds
- [ ] Show: slider strategy → encrypt → tx → result → sealed handles → balance decrypt
- [ ] Under 3:00 total; trim pauses in editing if needed (your voice only)
- [ ] Upload (YouTube unlisted or similar) and put the link in README + form
