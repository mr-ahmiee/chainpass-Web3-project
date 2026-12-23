// Publishes the source code of the deployed contracts, so explorers can show it:
//   npx hardhat run scripts/verify.js --network sepolia      (or polygon)
// Uses Sourcify, which is free and needs no account. Anyone can read the source afterwards.
const NETWORKS = require("../frontend/src/networks.json");
const API = "https://sourcify.dev/server/v2";
const deployments = require("../frontend/src/contracts/deployments.json");

async function request(path, body) {
  const response = await fetch(`${API}${path}`, body && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const answer = await response.json();
  // 404: not verified yet. 409: verified before.
  if (!response.ok && ![404, 409].includes(response.status)) throw new Error(answer.message || `Sourcify answered ${response.status}`);
  return { status: response.status, ...answer };
}

async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  const deployment = deployments[chainId];
  if (chainId === 31337 || !deployment) throw new Error("ChainPass is not deployed on this network.");
  for (const [name, key] of [[NETWORKS[chainId].token, "token"], ["ChainPassTickets", "tickets"], ["PlatformWallet", "platform"]]) {
    const address = deployment[key];
    if ((await request(`/contract/${chainId}/${address}`)).match) { console.log(`${name} ${address}: already verified`); continue; }
    const source = `contracts/${name}.sol:${name}`;
    const build = await artifacts.getBuildInfo(source);
    const { verificationId, status } = await request(`/verify/${chainId}/${address}`, {
      stdJsonInput: build.input, compilerVersion: build.solcLongVersion, contractIdentifier: source, creationTransactionHash: deployment.transactions[key],
    });
    if (status === 409) { console.log(`${name} ${address}: already verified`); continue; }
    let job;
    do {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      job = await request(`/verify/${verificationId}`);
    } while (!job.isJobCompleted);
    if (!job.contract?.match) throw new Error(`${name}: ${job.error?.message || "the source does not match"}`);
    console.log(`${name} ${address}: verified (${job.contract.match})`);
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
