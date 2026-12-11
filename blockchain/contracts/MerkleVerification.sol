// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./AccessControl.sol";

/**
 * @title MerkleVerification
 * @notice Registers case/batch Merkle root commitments and verifies SHA-256 sorted-pair Merkle proofs.
 */
contract MerkleVerification {
    struct MerkleBatch {
        string batchId;
        string caseId;
        bytes32 merkleRoot;
        uint256 leafCount;
        address registeredBy;
        uint256 registeredAt;
        bool exists;
    }

    ForensicAccessControl public immutable accessControl;
    mapping(string => MerkleBatch) private _batches;

    event MerkleRootRegistered(
        string indexed batchIdKey,
        string batchId,
        string caseId,
        bytes32 merkleRoot,
        uint256 leafCount,
        address indexed registeredBy,
        uint256 timestamp
    );

    modifier onlyAdminOrCustodian() {
        require(
            accessControl.hasRole(accessControl.ADMIN_ROLE(), msg.sender) ||
                accessControl.hasRole(accessControl.CUSTODIAN_ROLE(), msg.sender),
            "MerkleVerification: unauthorized"
        );
        _;
    }

    constructor(address accessControlAddress) {
        require(accessControlAddress != address(0), "MerkleVerification: zero access control");
        accessControl = ForensicAccessControl(accessControlAddress);
    }

    function registerMerkleRoot(
        string calldata batchId,
        string calldata caseId,
        bytes32 merkleRoot,
        uint256 leafCount
    ) external onlyAdminOrCustodian {
        require(bytes(batchId).length > 0, "MerkleVerification: empty batchId");
        require(merkleRoot != bytes32(0), "MerkleVerification: zero root");
        require(leafCount > 0, "MerkleVerification: zero leaves");
        require(!_batches[batchId].exists, "MerkleVerification: duplicate batchId");

        _batches[batchId] = MerkleBatch({
            batchId: batchId,
            caseId: caseId,
            merkleRoot: merkleRoot,
            leafCount: leafCount,
            registeredBy: msg.sender,
            registeredAt: block.timestamp,
            exists: true
        });

        emit MerkleRootRegistered(batchId, batchId, caseId, merkleRoot, leafCount, msg.sender, block.timestamp);
    }

    function verifyProof(
        bytes32 root,
        bytes32 leaf,
        bytes32[] calldata proof
    ) public pure returns (bool) {
        bytes32 computed = leaf;
        for (uint256 i = 0; i < proof.length; i++) {
            bytes32 sibling = proof[i];
            if (computed <= sibling) {
                computed = sha256(abi.encodePacked(computed, sibling));
            } else {
                computed = sha256(abi.encodePacked(sibling, computed));
            }
        }
        return computed == root;
    }

    function verifyBatchProof(
        string calldata batchId,
        bytes32 leaf,
        bytes32[] calldata proof
    ) external view returns (bool) {
        require(_batches[batchId].exists, "MerkleVerification: batch not found");
        return verifyProof(_batches[batchId].merkleRoot, leaf, proof);
    }

    function getBatch(string calldata batchId) external view returns (MerkleBatch memory) {
        require(_batches[batchId].exists, "MerkleVerification: batch not found");
        return _batches[batchId];
    }
}

