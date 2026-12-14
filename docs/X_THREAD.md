# Blind Bid — X thread, ready to post

Every post below fits X's 280-character limit (URLs counted as 23, as X does).
The earlier draft in `docs/X_THREAD.md` had posts 1–3 over the limit
(329 / 319 / 306 characters), so they would not have posted as written
without X Premium. This version keeps the same content, trimmed.

Attach a gameplay screenshot or the pitch video to post 1.

---

1/ 🔐 I built Blind Bid — a sealed-bid game where neither bid is revealed.

Bid 1–127 vs the house: low = big payout, low odds; high = small payout, near-guaranteed.

Your bid is encrypted in your browser, the house bid onchain. Only win/lose is public.

https://blind-bid-three.vercel.app/

---

2/ Why can't this exist on a transparent chain?

Public house bid → bid exactly 1 more, win every round.
Public player bids → everyone's strategy visible forever.
Public rewards → they leak the bid (reward = 128 − bid).

Remove encryption and the game breaks. That's the point.

---

3/ How a round works:

1️⃣ Your bid is FHE-encrypted client-side — plaintext never leaves your browser
2️⃣ House bid = FHE.randEuint8(128), encrypted randomness in the contract
3️⃣ won = (bid > house) AND (bid ≤ 127), on ciphertexts
4️⃣ Only won is publicly decryptable

---

4/ The reward is confidential too.

Chips are an ERC-7984 token. The contract mints select(won, 128 − bid, 0) as an encrypted amount — nobody sees what you won, and your balance is encrypted, decryptable only by you.

---

5/ Fairness: the house bid is created inside the same transaction that settles the round. It can't be previewed, chosen, or changed — and your sealed bid can't be front-run either.

Anyone can verify the result. Nobody can see the bids. Ever.

---

6/ Live on Sepolia 👇
🎮 Demo: https://blind-bid-three.vercel.app/
📄 Contract: https://sepolia.etherscan.io/address/0x619d75fE1121f5041e20A09C1f2CEDeD64118Bc9
💻 Code: https://github.com/savaezi/blind-bid
🎥 3-min pitch: https://drive.google.com/file/d/1o3rTLcIw-wqVZN70lHNbUCyJAbq7aK3a/view?usp=sharing

Beat the house. Reveal nothing. 🔐

@zama_fhe #ZamaDeveloperProgram
