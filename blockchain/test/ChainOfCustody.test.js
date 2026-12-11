const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ChainOfCustody", function () {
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

    const ChainOfCustody = await ethers.getContractFactory("ChainOfCustody");
    const custody = await ChainOfCustody.deploy(await ac.getAddress(), await registry.getAddress());
    await custody.waitForDeployment();

    await registry.connect(admin).setCustodyContract(await custody.getAddress());

    const sha = "0x75a3037c7da70342ea533efde37ff5934a70c0313db6851ae577dc69fa4906a4";
    const root = "0x1111111111111111111111111111111111111111111111111111111111111111";
    await registry.connect(custodian1).registerEvidence("EV003", "C003", sha, "bafyEv003", root, custodian1.address);

    return { admin, officer, custodian1, custodian2, court, registry, custody };
  }

  it("enforces Request -> Admin Authorize -> Recipient Accept and prevents replay", async function () {
    const { admin, officer, custodian1, custodian2, registry, custody } = await deployFixture();

    await expect(
      custody.connect(officer).requestTransfer("EV003", custodian2.address, "Unauthorized")
    ).to.be.revertedWith("ChainOfCustody: custodian only");

    const txReq = await custody.connect(custodian1).requestTransfer("EV003", custodian2.address, "Forensic analysis");
    await txReq.wait();

    // Duplicate transfer prevented while active
    await expect(
      custody.connect(custodian1).requestTransfer("EV003", custodian2.address, "Duplicate")
    ).to.be.revertedWith("ChainOfCustody: active transfer exists");

    // Cannot accept before Admin authorization
    await expect(
      custody.connect(custodian2).acceptTransfer(1, "Premature")
    ).to.be.revertedWith("ChainOfCustody: transfer not authorized");

    // Non-admin cannot authorize
    await expect(
      custody.connect(custodian1).authorizeTransfer(1, true, "Self-approve")
    ).to.be.revertedWith("ChainOfCustody: admin only");

    await custody.connect(admin).authorizeTransfer(1, true, "Approved for forensic lab");

    // Original custodian remains responsible until recipient accepts
    expect(await registry.getCurrentCustodian("EV003")).to.equal(custodian1.address);

    await expect(
      custody.connect(custodian2).acceptTransfer(1, "Received in sealed bag")
    ).to.emit(custody, "TransferCompleted");

    expect(await registry.getCurrentCustodian("EV003")).to.equal(custodian2.address);
    expect(await custody.getCustodyEventCount("EV003")).to.equal(3);

    // Replay of completed transfer prevented
    await expect(
      custody.connect(custodian2).acceptTransfer(1, "Replay")
    ).to.be.revertedWith("ChainOfCustody: transfer not authorized");
  });
});

