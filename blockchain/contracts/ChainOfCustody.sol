// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./AccessControl.sol";
import "./EvidenceRegistry.sol";

/**
 * @title ChainOfCustody
 * @notice Enforces the 3-step custody transfer state machine:
 *   1. Current Authorized Custodian requests transfer
 *   2. Administrator authorizes or rejects transfer
 *   3. Receiving Authorized Custodian accepts or rejects transfer
 * Updates EvidenceRegistry custodian only upon final acceptance.
 */
contract ChainOfCustody {
    enum TransferStatus {
        Requested,
        Authorized,
        RejectedByAdmin,
        Completed,
        RejectedByRecipient
    }

    struct TransferRequest {
        uint256 transferId;
        string evidenceId;
        address fromCustodian;
        address toCustodian;
        address authorizedBy;
        string reason;
        TransferStatus status;
        uint256 requestedAt;
        uint256 updatedAt;
    }

    struct CustodyEvent {
        string evidenceId;
        string eventType;
        address fromCustodian;
        address toCustodian;
        address actor;
        string remarks;
        uint256 timestamp;
    }

    ForensicAccessControl public immutable accessControl;
    EvidenceRegistry public immutable evidenceRegistry;

    uint256 private _nextTransferId = 1;
    mapping(uint256 => TransferRequest) private _transfers;
    mapping(string => uint256) private _activeTransferForEvidence;
    mapping(string => CustodyEvent[]) private _custodyHistory;

    event TransferRequested(
        uint256 indexed transferId,
        string indexed evidenceIdKey,
        string evidenceId,
        address indexed fromCustodian,
        address toCustodian,
        string reason,
        uint256 timestamp
    );
    event TransferAuthorized(
        uint256 indexed transferId,
        string indexed evidenceIdKey,
        bool approved,
        address indexed admin,
        string remarks,
        uint256 timestamp
    );
    event TransferCompleted(
        uint256 indexed transferId,
        string indexed evidenceIdKey,
        string evidenceId,
        address indexed fromCustodian,
        address toCustodian,
        uint256 timestamp
    );
    event TransferRejectedByRecipient(
        uint256 indexed transferId,
        string indexed evidenceIdKey,
        address indexed recipient,
        string remarks,
        uint256 timestamp
    );
    event CustodyEventLogged(
        string indexed evidenceIdKey,
        string evidenceId,
        string eventType,
        address fromCustodian,
        address toCustodian,
        address actor,
        uint256 timestamp
    );

    modifier onlyAdmin() {
        require(accessControl.hasRole(accessControl.ADMIN_ROLE(), msg.sender), "ChainOfCustody: admin only");
        _;
    }

    modifier onlyCustodian() {
        require(
            accessControl.hasRole(accessControl.CUSTODIAN_ROLE(), msg.sender),
            "ChainOfCustody: custodian only"
        );
        _;
    }

    constructor(address accessControlAddress, address evidenceRegistryAddress) {
        require(accessControlAddress != address(0), "ChainOfCustody: zero access control");
        require(evidenceRegistryAddress != address(0), "ChainOfCustody: zero registry");
        accessControl = ForensicAccessControl(accessControlAddress);
        evidenceRegistry = EvidenceRegistry(evidenceRegistryAddress);
    }

    function requestTransfer(
        string calldata evidenceId,
        address toCustodian,
        string calldata reason
    ) external onlyCustodian returns (uint256) {
        require(evidenceRegistry.evidenceExists(evidenceId), "ChainOfCustody: evidence not found");
        address current = evidenceRegistry.getCurrentCustodian(evidenceId);
        require(current == msg.sender, "ChainOfCustody: caller is not current custodian");
        require(toCustodian != address(0) && toCustodian != current, "ChainOfCustody: invalid recipient");
        require(
            accessControl.hasRole(accessControl.CUSTODIAN_ROLE(), toCustodian),
            "ChainOfCustody: recipient lacks custodian role"
        );
        require(bytes(reason).length > 0, "ChainOfCustody: reason required");
        require(_activeTransferForEvidence[evidenceId] == 0, "ChainOfCustody: active transfer exists");

        uint256 transferId = _nextTransferId++;
        _transfers[transferId] = TransferRequest({
            transferId: transferId,
            evidenceId: evidenceId,
            fromCustodian: current,
            toCustodian: toCustodian,
            authorizedBy: address(0),
            reason: reason,
            status: TransferStatus.Requested,
            requestedAt: block.timestamp,
            updatedAt: block.timestamp
        });
        _activeTransferForEvidence[evidenceId] = transferId;

        _appendEvent(evidenceId, "TRANSFER_REQUESTED", current, toCustodian, msg.sender, reason);
        emit TransferRequested(transferId, evidenceId, evidenceId, current, toCustodian, reason, block.timestamp);
        return transferId;
    }

    function authorizeTransfer(uint256 transferId, bool approved, string calldata remarks) external onlyAdmin {
        TransferRequest storage req = _transfers[transferId];
        require(req.transferId != 0, "ChainOfCustody: transfer not found");
        require(req.status == TransferStatus.Requested, "ChainOfCustody: invalid state for authorization");

        req.authorizedBy = msg.sender;
        req.updatedAt = block.timestamp;

        if (approved) {
            req.status = TransferStatus.Authorized;
            _appendEvent(
                req.evidenceId,
                "TRANSFER_AUTHORIZED",
                req.fromCustodian,
                req.toCustodian,
                msg.sender,
                remarks
            );
        } else {
            req.status = TransferStatus.RejectedByAdmin;
            _activeTransferForEvidence[req.evidenceId] = 0;
            _appendEvent(
                req.evidenceId,
                "TRANSFER_REJECTED_ADMIN",
                req.fromCustodian,
                req.toCustodian,
                msg.sender,
                remarks
            );
        }

        emit TransferAuthorized(transferId, req.evidenceId, approved, msg.sender, remarks, block.timestamp);
    }

    function acceptTransfer(uint256 transferId, string calldata remarks) external onlyCustodian {
        TransferRequest storage req = _transfers[transferId];
        require(req.transferId != 0, "ChainOfCustody: transfer not found");
        require(req.status == TransferStatus.Authorized, "ChainOfCustody: transfer not authorized");
        require(req.toCustodian == msg.sender, "ChainOfCustody: caller is not recipient");
        require(
            evidenceRegistry.getCurrentCustodian(req.evidenceId) == req.fromCustodian,
            "ChainOfCustody: custodian mismatch"
        );

        req.status = TransferStatus.Completed;
        req.updatedAt = block.timestamp;
        _activeTransferForEvidence[req.evidenceId] = 0;

        evidenceRegistry.updateCustodian(req.evidenceId, req.toCustodian);
        _appendEvent(req.evidenceId, "TRANSFER_ACCEPTED", req.fromCustodian, req.toCustodian, msg.sender, remarks);

        emit TransferCompleted(
            transferId,
            req.evidenceId,
            req.evidenceId,
            req.fromCustodian,
            req.toCustodian,
            block.timestamp
        );
    }

    function rejectIncomingTransfer(uint256 transferId, string calldata remarks) external onlyCustodian {
        TransferRequest storage req = _transfers[transferId];
        require(req.transferId != 0, "ChainOfCustody: transfer not found");
        require(req.status == TransferStatus.Authorized, "ChainOfCustody: transfer not authorized");
        require(req.toCustodian == msg.sender, "ChainOfCustody: caller is not recipient");

        req.status = TransferStatus.RejectedByRecipient;
        req.updatedAt = block.timestamp;
        _activeTransferForEvidence[req.evidenceId] = 0;

        _appendEvent(
            req.evidenceId,
            "TRANSFER_REJECTED_RECIPIENT",
            req.fromCustodian,
            req.toCustodian,
            msg.sender,
            remarks
        );
        emit TransferRejectedByRecipient(transferId, req.evidenceId, msg.sender, remarks, block.timestamp);
    }

    function _appendEvent(
        string memory evidenceId,
        string memory eventType,
        address fromCustodian,
        address toCustodian,
        address actor,
        string memory remarks
    ) internal {
        _custodyHistory[evidenceId].push(
            CustodyEvent({
                evidenceId: evidenceId,
                eventType: eventType,
                fromCustodian: fromCustodian,
                toCustodian: toCustodian,
                actor: actor,
                remarks: remarks,
                timestamp: block.timestamp
            })
        );
        emit CustodyEventLogged(evidenceId, evidenceId, eventType, fromCustodian, toCustodian, actor, block.timestamp);
    }

    function getTransfer(uint256 transferId) external view returns (TransferRequest memory) {
        require(_transfers[transferId].transferId != 0, "ChainOfCustody: transfer not found");
        return _transfers[transferId];
    }

    function getActiveTransferId(string calldata evidenceId) external view returns (uint256) {
        return _activeTransferForEvidence[evidenceId];
    }

    function getCustodyEventCount(string calldata evidenceId) external view returns (uint256) {
        return _custodyHistory[evidenceId].length;
    }

    function getCustodyEvent(string calldata evidenceId, uint256 index) external view returns (CustodyEvent memory) {
        require(index < _custodyHistory[evidenceId].length, "ChainOfCustody: index out of bounds");
        return _custodyHistory[evidenceId][index];
    }
}

