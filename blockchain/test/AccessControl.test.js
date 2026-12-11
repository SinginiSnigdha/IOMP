const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ForensicAccessControl", function () {
  it("grants initial admin and enforces role assignment permissions", async function () {
    const [admin, officer, custodian, intruder] = await ethers.getSigners();
    const AccessControl = await ethers.getContractFactory("ForensicAccessControl");
    const ac = await AccessControl.deploy(admin.address);
    await ac.waitForDeployment();

    const ADMIN_ROLE = await ac.ADMIN_ROLE();
    const OFFICER_ROLE = await ac.OFFICER_ROLE();
    const CUSTODIAN_ROLE = await ac.CUSTODIAN_ROLE();

    expect(await ac.hasRole(ADMIN_ROLE, admin.address)).to.equal(true);
    expect(await ac.hasRole(ADMIN_ROLE, intruder.address)).to.equal(false);

    await expect(
      ac.connect(intruder).grantRole(CUSTODIAN_ROLE, intruder.address)
    ).to.be.revertedWith("AccessControl: caller is not an admin");

    await ac.connect(admin).grantRole(OFFICER_ROLE, officer.address);
    await ac.connect(admin).grantRole(CUSTODIAN_ROLE, custodian.address);

    expect(await ac.hasRole(OFFICER_ROLE, officer.address)).to.equal(true);
    expect(await ac.hasRole(CUSTODIAN_ROLE, custodian.address)).to.equal(true);

    await expect(
      ac.connect(admin).revokeRole(ADMIN_ROLE, admin.address)
    ).to.be.revertedWith("AccessControl: cannot self-revoke admin");
  });
});

