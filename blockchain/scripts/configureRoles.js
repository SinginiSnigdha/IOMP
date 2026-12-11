const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const deploymentPath = path.join(__dirname, "..", "deployments", "localhost.json");
  if (!fs.existsSync(deploymentPath)) {
    throw new Error("deployments/localhost.json not found. Run deploy.js first.");
  }
  const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
  const [admin, officer, custodian1, custodian2, courtOfficer] = await hre.ethers.getSigners();
  const accessControl = await hre.ethers.getContractAt(
    "ForensicAccessControl",
    deployment.contracts.ForensicAccessControl
  );

  const OFFICER_ROLE = await accessControl.OFFICER_ROLE();
  const CUSTODIAN_ROLE = await accessControl.CUSTODIAN_ROLE();
  const COURT_ROLE = await accessControl.COURT_ROLE();

  const assignments = [
    { role: OFFICER_ROLE, label: "Evidence Officer", addr: officer.address },
    { role: CUSTODIAN_ROLE, label: "Custodian One", addr: custodian1.address },
    { role: CUSTODIAN_ROLE, label: "Custodian Two", addr: custodian2.address },
    { role: COURT_ROLE, label: "Court Officer", addr: courtOfficer.address },
  ];

  for (const item of assignments) {
    const has = await accessControl.hasRole(item.role, item.addr);
    if (!has) {
      const tx = await accessControl.connect(admin).grantRole(item.role, item.addr);
      await tx.wait();
      console.log(`Granted ${item.label} to ${item.addr}`);
    } else {
      console.log(`${item.label} (${item.addr}) already configured.`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

