import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { BlindBid, BlindBid__factory } from "../types";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("BlindBid")) as BlindBid__factory;
  const blindBid = (await factory.deploy()) as BlindBid;
  const blindBidAddress = await blindBid.getAddress();
  return { blindBid, blindBidAddress };
}

describe("BlindBid", function () {
  let signers: Signers;
  let blindBid: BlindBid;
  let blindBidAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }
    ({ blindBid, blindBidAddress } = await deployFixture());
  });

  async function playAs(signer: HardhatEthersSigner, bid: number) {
    const encryptedBid = await fhevm.createEncryptedInput(blindBidAddress, signer.address).add8(bid).encrypt();
    const tx = await blindBid.connect(signer).play(encryptedBid.handles[0], encryptedBid.inputProof);
    const receipt = await tx.wait();
    return receipt;
  }

  it("is an ERC-7984 confidential token (Blind Bid Chips)", async function () {
    expect(await blindBid.name()).to.eq("Blind Bid Chips");
    expect(await blindBid.symbol()).to.eq("BID");
    expect(await blindBid.totalRounds()).to.eq(0n);
  });

  it("plays a round from an encrypted input and emits RoundPlayed", async function () {
    const encryptedBid = await fhevm.createEncryptedInput(blindBidAddress, signers.alice.address).add8(64).encrypt();
    await expect(blindBid.connect(signers.alice).play(encryptedBid.handles[0], encryptedBid.inputProof)).to.emit(
      blindBid,
      "RoundPlayed",
    );
    expect(await blindBid.totalRounds()).to.eq(1n);
    expect(await blindBid.roundsPlayedBy(signers.alice.address)).to.eq(1n);

    const [player, playerBid, houseBid, won, reward] = await blindBid.getRound(0);
    expect(player).to.eq(signers.alice.address);
    // All four values exist only as opaque ciphertext handles.
    for (const handle of [playerBid, houseBid, won, reward]) {
      expect(handle).to.not.eq(ethers.ZeroHash);
    }
  });

  it("won handle public-decrypts to a bool consistent with the confidential reward", async function () {
    const bid = 100;
    await playAs(signers.alice, bid);

    const [, , , wonHandle] = await blindBid.getRound(0);
    const won = await fhevm.publicDecryptEbool(wonHandle);
    expect(won).to.be.a("boolean");

    // The player (and only the player) can decrypt their own ERC-7984 balance.
    // It must be exactly 128 - bid on a win and exactly 0 on a loss, which
    // proves the encrypted comparison + select + mint are consistent even
    // though the house bid itself is never revealed.
    const balanceHandle = await blindBid.confidentialBalanceOf(signers.alice.address);
    const balance = await fhevm.userDecryptEuint(FhevmType.euint64, balanceHandle, blindBidAddress, signers.alice);
    expect(balance).to.eq(won ? BigInt(128 - bid) : 0n);
  });

  it("a bid above 127 can never win and mints nothing", async function () {
    await playAs(signers.alice, 200);
    const [, , , wonHandle] = await blindBid.getRound(0);
    expect(await fhevm.publicDecryptEbool(wonHandle)).to.eq(false);

    const balanceHandle = await blindBid.confidentialBalanceOf(signers.alice.address);
    const balance = await fhevm.userDecryptEuint(FhevmType.euint64, balanceHandle, blindBidAddress, signers.alice);
    expect(balance).to.eq(0n);
  });

  it("a bid of 0 can never beat the house and mints nothing", async function () {
    await playAs(signers.alice, 0);
    const [, , , wonHandle] = await blindBid.getRound(0);
    expect(await fhevm.publicDecryptEbool(wonHandle)).to.eq(false);
  });

  it("neither bid is publicly decryptable — only the won flag is", async function () {
    await playAs(signers.alice, 42);
    const [, playerBidHandle, houseBidHandle, wonHandle] = await blindBid.getRound(0);

    // The won flag is the single public reveal.
    expect(await fhevm.publicDecryptEbool(wonHandle)).to.be.a("boolean");

    // Both bids must refuse public decryption.
    await expect(fhevm.publicDecryptEuint(FhevmType.euint8, playerBidHandle)).to.be.rejected;
    await expect(fhevm.publicDecryptEuint(FhevmType.euint8, houseBidHandle)).to.be.rejected;
  });

  it("multiple rounds and players increment counters independently", async function () {
    await playAs(signers.alice, 10);
    await playAs(signers.alice, 120);
    await playAs(signers.bob, 64);

    expect(await blindBid.totalRounds()).to.eq(3n);
    expect(await blindBid.roundsPlayedBy(signers.alice.address)).to.eq(2n);
    expect(await blindBid.roundsPlayedBy(signers.bob.address)).to.eq(1n);

    const [round2Player] = await blindBid.getRound(2);
    expect(round2Player).to.eq(signers.bob.address);
  });
});
