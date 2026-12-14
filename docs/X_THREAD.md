# Blind Bid — X thread draft

Before posting: replace `[VIDEO_URL]` with the pitch video link (demo and contract links are filled in). Attach a gameplay screenshot or the pitch video to post 1.

---

**1/**
🔐 I built Blind Bid — a sealed-bid game where neither bid is ever revealed.

You bid 1–127 against the house. Low bid = big payout, low odds. High bid = small payout, near-guaranteed.

Your bid is encrypted in your browser. The house bid is encrypted randomness onchain. Only win/lose is public.

Play it: https://blind-bid-three.vercel.app/

**2/**
Why can't this exist on a transparent chain?

If the house bid were public, you'd bid exactly 1 more and win every round.
If player bids were public, everyone's strategy would be visible forever.
If rewards were public, they'd leak the bid (reward = 128 − bid).

Remove encryption and the game breaks. That's the point.

**3/**
How a round works:

1️⃣ Your bid is FHE-encrypted client-side — plaintext never leaves your browser
2️⃣ House bid = `FHE.randEuint8(128)`, generated encrypted inside the contract
3️⃣ `won = (bid > house) AND (bid ≤ 127)` computed entirely on ciphertexts
4️⃣ Only the `won` flag is made publicly decryptable

**4/**
The reward is confidential too.

Chips are an ERC-7984 token. The contract mints `select(won, 128 − bid, 0)` as an encrypted amount — nobody sees what you won, and your balance is an encrypted balance only you can decrypt.

**5/**
Fairness: the house bid is created inside the same transaction that settles the round. It can't be previewed, chosen, or changed by anyone — and your sealed bid can't be front-run either.

Anyone can verify the result from the RoundPlayed event. Nobody can see the bids. Ever.

**6/**
Live on Sepolia 👇
🎮 Demo: https://blind-bid-three.vercel.app/
📄 Contract: https://sepolia.etherscan.io/address/0x619d75fE1121f5041e20A09C1f2CEDeD64118Bc9
💻 Code: https://github.com/savaezi/blind-bid
🎥 3-min pitch: [VIDEO_URL]

Beat the house. Reveal nothing. 🔐

@zama_fhe #ZamaDeveloperProgram

---

*Note: the @zama_fhe tag and #ZamaDeveloperProgram hashtag are included as good
practice for discoverability; they were not shown as a formal requirement on the
submission form pages checked.*
