// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./AccessControl.sol";

/**
 * @title EvidenceRegistry
 * @notice Immutable on-chain registry for digital forensic evidence commitments.
 * Stores only hashes, IPFS CIDs, case IDs, Merkle roots, and custodian addresses.
 * Never stores plaintext evidence or encryption keys.
 */
contract EvidenceRegistry {
    struct EvidenceRecord {
        string evidenceId;
        string caseId;
        bytes32 sha256Hash;
        string ipfsCid;
        bytes32 merkleRoot;
        address registeredBy;
        address currentCustodian;
        uint256 registeredAt;
        bool exists;
    }

    struct VerificationLog {
        bytes32 computedHash;
        bool hashMatch;
        bool custodyValid;
        bool merkleValid;
        string outcome;
        address verifiedBy;
        uint256 verifiedAt;
    }

    ForensicAccessControl public immutable accessControl;
    address public custodyContract;

    mapping(string => EvidenceRecord) private _evidences;
    mapping(string => VerificationLog[]) private _verifications;
    string[] private _evidenceIds;

    event CustodyContractUpdated(address indexed custodyContract, address indexed updatedBy);
    event EvidenceRegistered(
        string indexed evidenceIdKey,
        string evidenceId,
        string caseId,
        bytes32 sha256Hash,
        string ipfsCid,
        bytes32 merkleRoot,
        address indexed custodian,
        uint256 timestamp
    );
    event CustodianUpdated(
        string indexed evidenceIdKey,
        string evidenceId,
        address indexed previousCustodian,
        address indexed newCustodian,
        uint256 timestamp
    );
    event VerificationRecorded(
        string indexed evidenceIdKey,
        string evidenceId,
        string outcome,
        bool hashMatch,
        address indexed verifiedBy,
        uint256 timestamp
    );

    modifier onlyAdmin() {
        require(accessControl.hasRole(accessControl.ADMIN_ROLE(), msg.sender), "EvidenceRegistry: admin only");
        _;
    }

    modifier onlyCustodian() {
        require(
            accessControl.hasRole(accessControl.CUSTODIAN_ROLE(), msg.sender),
            "EvidenceRegistry: authorized custodian only"
        );
        _;
    }

    modifier onlyCourtOfficer() {
        require(
            accessControl.hasRole(accessControl.COURT_ROLE(), msg.sender),
            "EvidenceRegistry: court officer only"
        );
        _;
    }

    modifier onlyCustodyContract() {
        require(msg.sender == custodyContract && custodyContract != address(0), "EvidenceRegistry: custody contract only");
        _;
    }

    constructor(address accessControlAddress) {
        require(accessControlAddress != address(0), "EvidenceRegistry: invalid access control");
        accessControl = ForensicAccessControl(accessControlAddress);
    }

    function setCustodyContract(address _custodyContract) external onlyAdmin {
        require(_custodyContract != address(0), "EvidenceRegistry: zero custody contract");
        custodyContract = _custodyContract;
        emit CustodyContractUpdated(_custodyContract, msg.sender);
    }

    function registerEvidence(
        string calldata evidenceId,
        string calldata caseId,
        bytes32 sha256Hash,
        string calldata ipfsCid,
        bytes32 merkleRoot,
        address custodian
    ) external onlyCustodian {
        require(bytes(evidenceId).length > 0, "EvidenceRegistry: empty evidenceId");
        require(bytes(caseId).length > 0, "EvidenceRegistry: empty caseId");
        require(sha256Hash != bytes32(0), "EvidenceRegistry: zero sha256");
        require(bytes(ipfsCid).length > 0, "EvidenceRegistry: empty ipfsCid");
        require(custodian != address(0), "EvidenceRegistry: zero custodian");
        require(
            accessControl.hasRole(accessControl.CUSTODIAN_ROLE(), custodian),
            "EvidenceRegistry: custodian lacks role"
        );
        require(!_evidences[evidenceId].exists, "EvidenceRegistry: duplicate evidenceId");

        _evidences[evidenceId] = EvidenceRecord({
            evidenceId: evidenceId,
            caseId: caseId,
            sha256Hash: sha256Hash,
            ipfsCid: ipfsCid,
            merkleRoot: merkleRoot,
            registeredBy: msg.sender,
            currentCustodian: custodian,
            registeredAt: block.timestamp,
            exists: true
        });
        _evidenceIds.push(evidenceId);

        emit EvidenceRegistered(
            evidenceId,
            evidenceId,
            caseId,
            sha256Hash,
            ipfsCid,
            merkleRoot,
            custodian,
            block.timestamp
        );
    }

    function updateCustodian(string calldata evidenceId, address newCustodian) external onlyCustodyContract {
        EvidenceRecord storage rec = _evidences[evidenceId];
        require(rec.exists, "EvidenceRegistry: evidence not found");
        require(newCustodian != address(0), "EvidenceRegistry: zero new custodian");
        address prev = rec.currentCustodian;
        rec.currentCustodian = newCustodian;
        emit CustodianUpdated(evidenceId, evidenceId, prev, newCustodian, block.timestamp);
    }

    function recordVerification(
        string calldata evidenceId,
        bytes32 computedHash,
        bool hashMatch,
        bool custodyValid,
        bool merkleValid,
        string calldata outcome
    ) external onlyCourtOfficer {
        require(_evidences[evidenceId].exists, "EvidenceRegistry: evidence not found");
        _verifications[evidenceId].push(
            VerificationLog({
                computedHash: computedHash,
                hashMatch: hashMatch,
                custodyValid: custodyValid,
                merkleValid: merkleValid,
                outcome: outcome,
                verifiedBy: msg.sender,
                verifiedAt: block.timestamp
            })
        );
        emit VerificationRecorded(evidenceId, evidenceId, outcome, hashMatch, msg.sender, block.timestamp);
    }

    function getEvidence(string calldata evidenceId) external view returns (EvidenceRecord memory) {
        require(_evidences[evidenceId].exists, "EvidenceRegistry: evidence not found");
        return _evidences[evidenceId];
    }

    function evidenceExists(string calldata evidenceId) external view returns (bool) {
        return _evidences[evidenceId].exists;
    }

    function getCurrentCustodian(string calldata evidenceId) external view returns (address) {
        require(_evidences[evidenceId].exists, "EvidenceRegistry: evidence not found");
        return _evidences[evidenceId].currentCustodian;
    }

    function verifyHash(string calldata evidenceId, bytes32 candidateHash) external view returns (bool) {
        require(_evidences[evidenceId].exists, "EvidenceRegistry: evidence not found");
        return _evidences[evidenceId].sha256Hash == candidateHash;
    }

    function getVerificationCount(string calldata evidenceId) external view returns (uint256) {
        return _verifications[evidenceId].length;
    }

    function getVerification(string calldata evidenceId, uint256 index) external view returns (VerificationLog memory) {
        require(index < _verifications[evidenceId].length, "EvidenceRegistry: index out of bounds");
        return _verifications[evidenceId][index];
    }

    function totalEvidenceCount() external view returns (uint256) {
        return _evidenceIds.length;
    }
}

