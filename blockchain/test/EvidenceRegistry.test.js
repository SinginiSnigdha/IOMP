const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("EvidenceRegistry & MerkleVerification", function () {
  async function deployFixture() {
    const [admin, officer, custodian1, custodian2, court] = await ethers.getSigners();
    const AccessControl = await ethers.getContractFactory("ForensicAccessControl");
    const ac = await AccessControl.deploy(admin.address);
    await ac.waitForDeployment();

    await ac.connect(admin).grantRole(await ac.OFFICER_ROLE(), officer.address);
    await ac.connect(admin).grantRole(await ac.CUSTODIAN_ROLE(), custodian1.address);
    await ac.connect(admin).grantRole(await ac.CUSTODIAN_ROLE(), custodian2.address);
    await ac.connect(admin).grantRole(await ac.COURT_ROLE(), court.address);

    const EvidenceRegistry = await ethers.getContractFactory("EvidenceRegistry");
    const registry = await EvidenceRegistry.deploy(await ac.getAddress());
    await registry.waitForDeployment();

    const MerkleVerification = await ethers.getContractFactory("MerkleVerification");
    const merkle = await MerkleVerification.deploy(await ac.getAddress());
    await merkle.waitForDeployment();

    return { admin, officer, custodian1, custodian2, court, ac, registry, merkle };
  }

  it("allows only Authorized Custodian to register evidence and prevents duplicates", async function () {
    const { officer, custodian1, registry } = await deployFixture();
    const sha = ethers.keccak256(ethers.toUtf8Bytes("sample"));
    const root = ethers.keccak256(ethers.toUtf8Bytes("root"));

    await expect(
      registry.connect(officer).registerEvidence("EV001", "C001", sha, "bafyTest1", root, custodian1.address)
    ).to.be.revertedWith("EvidenceRegistry: authorized custodian only");

    await expect(
      registry.connect(custodian1).registerEvidence("EV001", "C001", sha, "bafyTest1", root, custodian1.address)
    ).to.emit(registry, "EvidenceRegistered");

    await expect(
      registry.connect(custodian1).registerEvidence("EV001", "C001", sha, "bafyTest1", root, custodian1.address)
    ).to.be.revertedWith("EvidenceRegistry: duplicate evidenceId");

    expect(await registry.verifyHash("EV001", sha)).to.equal(true);
    expect(await registry.verifyHash("EV001", ethers.ZeroHash)).to.equal(false);
  });

  it("records court verifications only from Court Officer and verifies SHA-256 Merkle proofs", async function () {
    const { custodian1, court, registry, merkle } = await deployFixture();
    const sha = "0x75a3037c7da70342ea533efde37ff5934a70c0313db6851ae577dc69fa4906a4";
    const leafA = ethers.sha256(ethers.toUtf8Bytes("EV001:abc:cid1"));
    const leafB = ethers.sha256(ethers.toUtf8Bytes("EV002:def:cid2"));
    const ordered = leafA <= leafB ? ethers.concat([leafA, leafB]) : ethers.concat([leafB, leafA]);
    const root = ethers.sha256(ordered);

    await registry.connect(custodian1).registerEvidence("EV001", "C001", sha, "cid1", root, custodian1.address);
    await merkle.connect(custodian1).registerMerkleRoot("BATCH-C001", "C001", root, 2);

    expect(await merkle.verifyBatchProof("BATCH-C001", leafA, [leafB])).to.equal(true);
    expect(await merkle.verifyBatchProof("BATCH-C001", leafA, [ethers.ZeroHash])).to.equal(false);

    await expect(
      registry.connect(custodian1).recordVerification("EV001", sha, true, true, true, "VALID")
    ).to.be.revertedWith("EvidenceRegistry: court officer only");

    await expect(
      registry.connect(court).recordVerification("EV001", sha, true, true, true, "VALID")
    ).to.emit(registry, "VerificationRecorded");
  });
});

