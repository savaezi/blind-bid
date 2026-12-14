import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

// Deploys BlindBid. Credentials are read by hardhat.config.ts from the
// environment / Hardhat vars — never hardcode keys here. Either:
//   PRIVATE_KEY=0x... npm run deploy:sepolia          (testnet-only wallet)
// or:
//   npx hardhat vars set MNEMONIC
//   npm run deploy:sepolia
// RPC: SEPOLIA_RPC_URL env, else Infura key, else a public Sepolia RPC.
const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  // Safety: never deploy to Sepolia from the well-known Hardhat test mnemonic
  // (the config default). Set a real testnet deployer first:
  //   npx hardhat vars set MNEMONIC
  const HARDHAT_TEST_ACCOUNT_0 = "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266";
  if (hre.network.name === "sepolia" && deployer.toLowerCase() === HARDHAT_TEST_ACCOUNT_0) {
    throw new Error(
      "Refusing to deploy to Sepolia from the public Hardhat test account. " +
        "Set PRIVATE_KEY (env) or run `npx hardhat vars set MNEMONIC` with a testnet-only deployer wallet first.",
    );
  }

  const deployed = await deploy("BlindBid", {
    from: deployer,
    log: true,
  });

  console.log(`BlindBid contract: ${deployed.address}`);
  console.log(`Network: ${hre.network.name} (chainId ${hre.network.config.chainId})`);
  if (hre.network.name === "sepolia") {
    console.log(`Etherscan: https://sepolia.etherscan.io/address/${deployed.address}`);
    console.log(`Next: set VITE_CONTRACT_ADDRESS=${deployed.address} for the frontend (see README).`);
  }
};
export default func;
func.id = "deploy_blindBid";
func.tags = ["BlindBid"];
