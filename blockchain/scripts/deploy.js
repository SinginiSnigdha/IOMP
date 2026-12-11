const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const signers = await hre.ethers.getSigners();
  const [admin, officer, custodian1, custodian2, courtOfficer] = signers;

  console.log("Deploying Forensic Ledger contracts with admin:", admin.address);

  const AccessControl = await hre.ethers.getContractFactory("ForensicAccessControl");
  const accessControl = await AccessControl.deploy(admin.address);
  await accessControl.waitForDeployment();
  const accessControlAddr = await accessControl.getAddress();

  const EvidenceRegistry = await hre.ethers.getContractFactory("EvidenceRegistry");
  const evidenceRegistry = await EvidenceRegistry.deploy(accessControlAddr);
  await evidenceRegistry.waitForDeployment();
  const evidenceRegistryAddr = await evidenceRegistry.getAddress();

  const ChainOfCustody = await hre.ethers.getContractFactory("ChainOfCustody");
  const chainOfCustody = await ChainOfCustody.deploy(accessControlAddr, evidenceRegistryAddr);
  await chainOfCustody.waitForDeployment();
  const chainOfCustodyAddr = await chainOfCustody.getAddress();

  const MerkleVerification = await hre.ethers.getContractFactory("MerkleVerification");
  const merkleVerification = await MerkleVerification.deploy(accessControlAddr);
  await merkleVerification.waitForDeployment();
  const merkleVerificationAddr = await merkleVerification.getAddress();

  // Wire custody contract in EvidenceRegistry
  const txWire = await evidenceRegistry.connect(admin).setCustodyContract(chainOfCustodyAddr);
  await txWire.wait();

  // Grant default development roles matching Forensic_Ledger_Dataset.zip accounts
  const OFFICER_ROLE = await accessControl.OFFICER_ROLE();
  const CUSTODIAN_ROLE = await accessControl.CUSTODIAN_ROLE();
  const COURT_ROLE = await accessControl.COURT_ROLE();

  if (officer) await (await accessControl.connect(admin).grantRole(OFFICER_ROLE, officer.address)).wait();
  if (custodian1) await (await accessControl.connect(admin).grantRole(CUSTODIAN_ROLE, custodian1.address)).wait();
  if (custodian2) await (await accessControl.connect(admin).grantRole(CUSTODIAN_ROLE, custodian2.address)).wait();
  if (courtOfficer) await (await accessControl.connect(admin).grantRole(COURT_ROLE, courtOfficer.address)).wait();

  const deploymentInfo = {
    network: hre.network.name,
    chainId: Number((await hre.ethers.provider.getNetwork()).chainId),
    deployedAt: new Date().toISOString(),
    contracts: {
      ForensicAccessControl: accessControlAddr,
      EvidenceRegistry: evidenceRegistryAddr,
      ChainOfCustody: chainOfCustodyAddr,
      MerkleVerification: merkleVerificationAddr,
    },
    roleAccounts: {
      admin: admin.address,
      evidenceOfficer: officer ? officer.address : null,
      custodian1: custodian1 ? custodian1.address : null,
      custodian2: custodian2 ? custodian2.address : null,
      courtOfficer: courtOfficer ? courtOfficer.address : null,
    },
  };

  const deploymentsDir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(deploymentsDir, { recursive: true });
  fs.writeFileSync(
    path.join(deploymentsDir, "localhost.json"),
    JSON.stringify(deploymentInfo, null, 2)
  );

  console.log("Deployment complete:", JSON.stringify(deploymentInfo, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

