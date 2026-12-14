// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint8, euint64, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";

/// @title Blind Bid — Beat the House, Reveal Nothing
/// @notice A sealed-bid game that only works because the bids stay encrypted.
///
/// How a round works:
///  1. The player encrypts a bid (1-127) in the browser and sends only the
///     ciphertext handle + input proof. The plaintext bid never touches the chain.
///  2. The house bid is generated onchain as encrypted randomness
///     (`FHE.randEuint8(128)`, uniform in [0, 127]). Nobody — not the player,
///     not the contract owner, not an explorer — ever sees it.
///  3. The contract computes `won = (playerBid > houseBid) AND (playerBid <= 127)`
///     entirely on ciphertexts, and mints an ERC-7984 confidential reward of
///     `select(won, 128 - playerBid, 0)` chips to the player. Low bids pay more
///     but win less often; that tension is the whole game.
///  4. ONLY the `won` flag is marked publicly decryptable. Neither bid, nor the
///     reward amount, is decryptable by anyone. The player's chip balance is an
///     encrypted ERC-7984 balance only they can decrypt.
///
/// If the bids were public (a transparent chain), the game would instantly
/// break: anyone could see the house bid before playing and always bid exactly
/// one more than it, and every player's strategy would be visible forever.
contract BlindBid is ZamaEthereumConfig, ERC7984 {
    struct Round {
        address player;
        euint8 playerBid;
        euint8 houseBid;
        ebool won;
        euint64 reward;
    }

    /// @notice Highest valid bid. House bid is uniform in [0, MAX_BID].
    uint8 public constant MAX_BID = 127;

    /// @notice Total rounds played by everyone.
    uint256 public totalRounds;

    /// @notice Rounds played per player.
    mapping(address => uint256) public roundsPlayedBy;

    mapping(uint256 => Round) private _rounds;

    /// @notice Emitted once per round. `wonHandle` is the only handle in the
    /// game that anyone may decrypt; both bid handles stay sealed forever.
    event RoundPlayed(uint256 indexed roundId, address indexed player, bytes32 wonHandle);

    constructor() ERC7984("Blind Bid Chips", "BID", "") {}

    /// @notice Play one sealed-bid round against the house.
    /// @param encryptedBid The player's bid, encrypted client-side (externalEuint8).
    /// @param inputProof Proof that the encrypted input is well-formed and bound
    ///        to this contract and the caller.
    /// @return roundId The id of the round that was just played.
    function play(externalEuint8 encryptedBid, bytes calldata inputProof) external returns (uint256 roundId) {
        // Import + verify the encrypted bid. The plaintext is never revealed.
        euint8 playerBid = FHE.fromExternal(encryptedBid, inputProof);

        // Encrypted onchain randomness: uniform in [0, 127], known to nobody.
        euint8 houseBid = FHE.randEuint8(128);

        // The entire game outcome, computed on ciphertexts.
        // Bids above 127 are invalid and can never win (they are not rejected
        // with a revert, because the contract cannot see the bid to check it —
        // validity is folded into the encrypted computation instead).
        ebool won = FHE.and(FHE.gt(playerBid, houseBid), FHE.le(playerBid, MAX_BID));

        // Confidential ERC-7984 reward: 128 - bid chips on a win, 0 on a loss.
        // The amount is computed and minted without ever being revealed.
        euint64 reward = FHE.select(
            won,
            FHE.sub(FHE.asEuint64(128), FHE.asEuint64(playerBid)),
            FHE.asEuint64(0)
        );
        _mint(msg.sender, reward);

        // Keep the ciphertexts usable by this contract in future transactions.
        // Note: no FHE.allow(...) is granted to any account for either bid,
        // so nobody can decrypt them — including the player who placed the bid.
        FHE.allowThis(playerBid);
        FHE.allowThis(houseBid);
        FHE.allowThis(won);
        FHE.allowThis(reward);

        // The single public reveal of the whole game: win or lose.
        FHE.makePubliclyDecryptable(won);

        roundId = totalRounds;
        _rounds[roundId] = Round({
            player: msg.sender,
            playerBid: playerBid,
            houseBid: houseBid,
            won: won,
            reward: reward
        });
        totalRounds = roundId + 1;
        roundsPlayedBy[msg.sender] += 1;

        emit RoundPlayed(roundId, msg.sender, ebool.unwrap(won));
    }

    /// @notice Read a past round. Returns ciphertext handles only; of these,
    /// only `won` is publicly decryptable. The bid handles are opaque pointers.
    function getRound(
        uint256 roundId
    ) external view returns (address player, euint8 playerBid, euint8 houseBid, ebool won, euint64 reward) {
        Round storage round = _rounds[roundId];
        return (round.player, round.playerBid, round.houseBid, round.won, round.reward);
    }
}
