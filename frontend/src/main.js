import "./style.css";
import { BrowserProvider, Contract, getAddress, isAddress } from "ethers";
import { initSDK, createInstance, SepoliaConfig } from "@zama-fhe/relayer-sdk/web";

const SEPOLIA_CHAIN_ID = 11155111n;
const SEPOLIA_HEX = "0xaa36a7";
const EXPLORER = "https://sepolia.etherscan.io";

const ABI = [
  "function play(bytes32 encryptedBid, bytes inputProof) returns (uint256)",
  "function getRound(uint256 roundId) view returns (address player, bytes32 playerBid, bytes32 houseBid, bytes32 won, bytes32 reward)",
  "function totalRounds() view returns (uint256)",
  "function roundsPlayedBy(address player) view returns (uint256)",
  "function confidentialBalanceOf(address account) view returns (bytes32)",
  "event RoundPlayed(uint256 indexed roundId, address indexed player, bytes32 wonHandle)",
];

const $ = (id) => document.getElementById(id);
const els = {
  connect: $("connect-btn"),
  walletStatus: $("wallet-status"),
  contractInput: $("contract-input"),
  contractLink: $("contract-link"),
  contractWarning: $("contract-warning"),
  slider: $("bid-slider"),
  bidDisplay: $("bid-display"),
  houseDisplay: $("house-display"),
  winChance: $("win-chance"),
  payout: $("payout"),
  riskLabel: $("risk-label"),
  ev: $("ev"),
  shareRow: $("share-row"),
  shareBtn: $("share-btn"),
  againBtn: $("again-btn"),
  play: $("play-btn"),
  steps: $("steps"),
  status: $("status"),
  result: $("result"),
  balanceBtn: $("balance-btn"),
  score: $("stat-score"),
  streak: $("stat-streak"),
  rounds: $("stat-rounds"),
  balance: $("stat-balance"),
  history: $("history"),
  historyEmpty: $("history-empty"),
};

let provider = null;
let signer = null;
let account = null;
let fhevm = null; // relayer-sdk instance, created lazily on first use

// ---------- local score / history (points mirror the confidential chips) ----------
const store = {
  load() {
    try {
      return JSON.parse(localStorage.getItem("blind-bid-v1")) || { score: 0, streak: 0, rounds: 0, history: [] };
    } catch {
      return { score: 0, streak: 0, rounds: 0, history: [] };
    }
  },
  save(state) {
    localStorage.setItem("blind-bid-v1", JSON.stringify(state));
  },
};
let state = store.load();

function short(addr) {
  return addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "";
}
function contractAddress() {
  const value = els.contractInput.value.trim();
  return isAddress(value) ? getAddress(value) : null;
}
function setStatus(message, isError = false) {
  els.status.textContent = message;
  els.status.classList.toggle("error", isError);
}
function setStep(name) {
  els.steps.hidden = false;
  let reached = false;
  for (const li of els.steps.querySelectorAll("li")) {
    if (li.dataset.step === name) {
      li.className = "active";
      reached = true;
    } else {
      li.className = reached ? "" : "done";
    }
  }
}
function finishSteps() {
  for (const li of els.steps.querySelectorAll("li")) li.className = "done";
}

function renderStats() {
  els.score.textContent = state.score;
  els.streak.textContent = state.streak;
  els.rounds.textContent = state.rounds;
  els.historyEmpty.hidden = state.history.length > 0;
  els.history.innerHTML = state.history
    .map(
      (r) => `<li>
        <span class="${r.won ? "win" : "lose"}">${r.won ? `🏆 Won +${r.points} chips` : "💀 House wins"}</span>
        · round #${r.roundId} · your sealed bid was ${r.bid} (only you know that)
        · <a href="${EXPLORER}/tx/${r.txHash}" target="_blank" rel="noreferrer">tx ↗</a>
        <span class="handle">won handle (publicly decryptable): ${r.wonHandle}</span>
        <span class="handle">house bid handle (sealed forever): ${r.houseHandle || "—"}</span>
      </li>`,
    )
    .join("");
}

function renderBid() {
  const bid = Number(els.slider.value);
  els.bidDisplay.textContent = bid;
  els.winChance.textContent = `${Math.round((bid / 128) * 100)}%`;
  els.payout.textContent = `+${128 - bid} chips`;
  // Expected value peaks at bid = 64; label the risk profile so the
  // strategy choice is legible at a glance.
  els.ev.textContent = `${((bid / 128) * (128 - bid)).toFixed(1)} chips/round`;
  els.riskLabel.textContent =
    bid <= 24 ? "🎯 Long shot" : bid <= 48 ? "Bold" : bid <= 80 ? "⚖️ Balanced" : bid <= 104 ? "Cautious" : "🛡️ Safe";
  for (const btn of document.querySelectorAll(".preset")) {
    btn.classList.toggle("active", Number(btn.dataset.bid) === bid);
  }
}

let lastResult = null; // { won, roundId } — never includes the bid, so sharing can't leak it
let cipherTimer = null;
function startCipherRoll() {
  const glyphs = ["•••", "▓▒░", "✦✦✦", "▒▓▒", "•••"];
  let i = 0;
  els.houseDisplay.classList.add("cipher-rolling");
  cipherTimer = setInterval(() => {
    els.houseDisplay.textContent = glyphs[i++ % glyphs.length];
  }, 220);
}
function stopCipherRoll() {
  clearInterval(cipherTimer);
  cipherTimer = null;
  els.houseDisplay.classList.remove("cipher-rolling");
}
function celebrate() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let i = 0; i < 28; i++) {
    const el = document.createElement("span");
    el.className = "confetti";
    el.textContent = ["🔐", "✨", "🪙", "🎉"][i % 4];
    el.style.left = `${Math.random() * 100}vw`;
    el.style.animationDelay = `${Math.random() * 0.5}s`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }
}

function refreshPlayButton() {
  const ready = Boolean(account && contractAddress());
  els.play.disabled = !ready;
  els.balanceBtn.disabled = !ready;
  els.contractWarning.hidden = Boolean(contractAddress());
  const addr = contractAddress();
  els.contractLink.hidden = !addr;
  if (addr) els.contractLink.href = `${EXPLORER}/address/${addr}`;
}

// ---------- wallet ----------
async function ensureSepolia() {
  const network = await provider.getNetwork();
  if (network.chainId === SEPOLIA_CHAIN_ID) return;
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: SEPOLIA_HEX }],
    });
  } catch (err) {
    if (err.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: SEPOLIA_HEX,
            chainName: "Sepolia",
            nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
            rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
            blockExplorerUrls: [EXPLORER],
          },
        ],
      });
    } else {
      throw err;
    }
  }
  provider = new BrowserProvider(window.ethereum);
  signer = await provider.getSigner();
}

async function connect() {
  if (!window.ethereum) {
    els.walletStatus.textContent = "No wallet found. Install MetaMask, then refresh this page.";
    return;
  }
  try {
    provider = new BrowserProvider(window.ethereum);
    const accounts = await provider.send("eth_requestAccounts", []);
    account = getAddress(accounts[0]);
    signer = await provider.getSigner();
    await ensureSepolia();
    els.walletStatus.textContent = `Connected: ${short(account)} on Sepolia. Your bids stay sealed — even from us.`;
    els.connect.textContent = short(account);
    refreshPlayButton();
  } catch (err) {
    els.walletStatus.textContent = `Connection failed: ${err.shortMessage || err.message}`;
  }
}

// ---------- FHE ----------
async function getFhevm() {
  if (fhevm) return fhevm;
  await initSDK();
  fhevm = await createInstance({ ...SepoliaConfig, network: window.ethereum });
  return fhevm;
}

async function play() {
  const address = contractAddress();
  if (!address || !signer) return;
  const bid = Number(els.slider.value);
  els.play.disabled = true;
  els.result.hidden = true;
  els.shareRow.hidden = true;
  els.houseDisplay.textContent = "•••";
  startCipherRoll();
  setStatus("");
  try {
    await ensureSepolia();

    setStep("encrypt");
    const sdk = await getFhevm();
    const encrypted = await sdk.createEncryptedInput(address, account).add8(bid).encrypt();

    setStep("send");
    const contract = new Contract(address, ABI, signer);
    const tx = await contract.play(encrypted.handles[0], encrypted.inputProof);

    setStep("confirm");
    setStatus(`Sealed bid sent: ${tx.hash.slice(0, 18)}… waiting for confirmation.`);
    const receipt = await tx.wait();

    let roundId = null;
    let wonHandle = null;
    for (const log of receipt.logs) {
      try {
        const parsed = contract.interface.parseLog(log);
        if (parsed && parsed.name === "RoundPlayed") {
          roundId = parsed.args.roundId.toString();
          wonHandle = parsed.args.wonHandle;
        }
      } catch {
        /* not our event */
      }
    }
    if (!wonHandle) throw new Error("RoundPlayed event not found in the receipt.");

    // Fetch the sealed house-bid handle just to display it — it cannot be decrypted.
    let houseHandle = null;
    try {
      const round = await contract.getRound(roundId);
      houseHandle = round.houseBid;
    } catch {
      /* display only */
    }

    setStep("decrypt");
    // The coprocessor/KMS can lag a few seconds behind block confirmation,
    // so retry the public decryption instead of failing the round.
    let decrypted = null;
    let lastErr = null;
    for (let attempt = 0; attempt < 8 && !decrypted; attempt++) {
      try {
        decrypted = await sdk.publicDecrypt([wonHandle]);
      } catch (err) {
        lastErr = err;
        setStatus(`Result is onchain; waiting for decryption… (attempt ${attempt + 1}/8)`);
        await new Promise((resolve) => setTimeout(resolve, 4000));
      }
    }
    if (!decrypted) throw lastErr || new Error("Public decryption timed out.");
    const won = Boolean(decrypted.clearValues[wonHandle]);
    finishSteps();

    const points = won ? 128 - bid : 0;
    state.score += points;
    state.streak = won ? state.streak + 1 : 0;
    state.rounds += 1;
    state.history.unshift({ roundId, bid, won, points, txHash: receipt.hash, wonHandle, houseHandle });
    state.history = state.history.slice(0, 25);
    store.save(state);
    renderStats();

    stopCipherRoll();
    els.houseDisplay.textContent = "🔒";
    lastResult = { won, roundId };
    els.shareRow.hidden = false;
    if (won) celebrate();
    els.result.hidden = false;
    els.result.className = `result ${won ? "win" : "lose"}`;
    els.result.innerHTML = won
      ? `🏆 You beat the house! +${points} confidential chips minted.<small>The house bid stays sealed forever — nobody will ever know how close it was.</small>`
      : `💀 The house wins this round.<small>Your bid stays sealed too. Lower bid, bigger payout next time?</small>`;
    setStatus(`Round #${roundId} confirmed. Tx: ${receipt.hash}`);
  } catch (err) {
    stopCipherRoll();
    els.houseDisplay.textContent = "•••";
    console.error(err);
    setStatus(`Something went wrong: ${err.shortMessage || err.reason || err.message}`, true);
  } finally {
    refreshPlayButton();
  }
}

// ---------- confidential balance (only the owner can decrypt) ----------
async function decryptBalance() {
  const address = contractAddress();
  if (!address || !signer) return;
  els.balanceBtn.disabled = true;
  try {
    await ensureSepolia();
    const sdk = await getFhevm();
    const contract = new Contract(address, ABI, signer);
    const handle = await contract.confidentialBalanceOf(account);
    if (/^0x0+$/.test(handle)) {
      els.balance.textContent = "0";
      setStatus("No chips yet — win a round first.");
      return;
    }
    const { publicKey, privateKey } = sdk.generateKeypair();
    const startTimestamp = Math.floor(Date.now() / 1000);
    const durationDays = 1;
    const eip712 = sdk.createEIP712(publicKey, [address], startTimestamp, durationDays);
    const signature = await signer.signTypedData(
      eip712.domain,
      { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
      eip712.message,
    );
    const result = await sdk.userDecrypt(
      [{ handle, contractAddress: address }],
      privateKey,
      publicKey,
      signature.replace(/^0x/, ""),
      [address],
      account,
      startTimestamp,
      durationDays,
    );
    els.balance.textContent = result[handle].toString();
    setStatus("Balance decrypted locally. It was never public onchain.");
  } catch (err) {
    console.error(err);
    setStatus(`Balance decryption failed: ${err.shortMessage || err.message}`, true);
  } finally {
    refreshPlayButton();
  }
}

// ---------- init ----------
const envAddress = import.meta.env.VITE_CONTRACT_ADDRESS;
if (envAddress && isAddress(envAddress)) els.contractInput.value = envAddress;
els.slider.addEventListener("input", renderBid);
for (const btn of document.querySelectorAll(".preset")) {
  btn.addEventListener("click", () => {
    els.slider.value = btn.dataset.bid;
    renderBid();
  });
}
els.againBtn.addEventListener("click", () => {
  els.result.hidden = true;
  els.shareRow.hidden = true;
  els.houseDisplay.textContent = "•••";
  els.slider.focus();
});
els.shareBtn.addEventListener("click", async () => {
  if (!lastResult) return;
  // Deliberately no bid and no chip amount: reward = 128 - bid would leak the bid.
  const text = lastResult.won
    ? "🔐 I beat the house at Blind Bid — and neither bid was ever revealed. Sealed bids, encrypted randomness, only win/lose is public."
    : "🔐 The house beat me at Blind Bid — and my bid stays sealed forever. Nobody will ever know how close it was.";
  const url = "https://blind-bid-three.vercel.app/";
  if (navigator.share) {
    try { await navigator.share({ title: "Blind Bid", text, url }); return; } catch { /* fall through to X */ }
  }
  window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, "_blank", "noreferrer");
});
els.contractInput.addEventListener("input", refreshPlayButton);
els.connect.addEventListener("click", connect);
els.play.addEventListener("click", play);
els.balanceBtn.addEventListener("click", decryptBalance);
if (window.ethereum) {
  window.ethereum.on?.("accountsChanged", () => window.location.reload());
  window.ethereum.on?.("chainChanged", () => window.location.reload());
}
renderBid();
renderStats();
refreshPlayButton();
