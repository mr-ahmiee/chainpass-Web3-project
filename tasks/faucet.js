// Sends 100 test ETH to an address on the local Hardhat network.
task("faucet", "Sends test ETH on the local network")
  .addPositionalParam("receiver", "The address that will receive the ETH")
  .setAction(async ({ receiver }, { ethers, network }) => {
    if (network.name !== "localhost") {
      throw new Error("The faucet only works with --network localhost");
    }
    const [sender] = await ethers.getSigners();
    const tx = await sender.sendTransaction({ to: receiver, value: ethers.utils.parseEther("100") });
    await tx.wait();
    console.log(`Sent 100 test ETH to ${receiver}`);
  });
