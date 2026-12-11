// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title ForensicAccessControl
 * @notice On-chain Role-Based Access Control for Forensic Ledger.
 * Roles:
 *  - ADMIN_ROLE: System administrator (user approval, role assignment, transfer authorization)
 *  - OFFICER_ROLE: Evidence Officer (read-only off-chain; cannot mutate evidence/custody on-chain)
 *  - CUSTODIAN_ROLE: Authorized Custodian (register evidence, request & accept custody transfers)
 *  - COURT_ROLE: Court Officer (record independent verification outcomes)
 */
contract ForensicAccessControl {
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");
    bytes32 public constant OFFICER_ROLE = keccak256("OFFICER_ROLE");
    bytes32 public constant CUSTODIAN_ROLE = keccak256("CUSTODIAN_ROLE");
    bytes32 public constant COURT_ROLE = keccak256("COURT_ROLE");

    mapping(bytes32 => mapping(address => bool)) private _roles;
    mapping(address => bytes32) private _primaryRole;

    event RoleGranted(bytes32 indexed role, address indexed account, address indexed sender, uint256 timestamp);
    event RoleRevoked(bytes32 indexed role, address indexed account, address indexed sender, uint256 timestamp);

    modifier onlyAdmin() {
        require(_roles[ADMIN_ROLE][msg.sender], "AccessControl: caller is not an admin");
        _;
    }

    constructor(address initialAdmin) {
        require(initialAdmin != address(0), "AccessControl: zero admin address");
        _roles[ADMIN_ROLE][initialAdmin] = true;
        _primaryRole[initialAdmin] = ADMIN_ROLE;
        emit RoleGranted(ADMIN_ROLE, initialAdmin, msg.sender, block.timestamp);
    }

    function hasRole(bytes32 role, address account) public view returns (bool) {
        return _roles[role][account];
    }

    function getPrimaryRole(address account) external view returns (bytes32) {
        return _primaryRole[account];
    }

    function grantRole(bytes32 role, address account) external onlyAdmin {
        require(account != address(0), "AccessControl: zero account");
        require(
            role == ADMIN_ROLE || role == OFFICER_ROLE || role == CUSTODIAN_ROLE || role == COURT_ROLE,
            "AccessControl: invalid role"
        );
        if (!_roles[role][account]) {
            _roles[role][account] = true;
            _primaryRole[account] = role;
            emit RoleGranted(role, account, msg.sender, block.timestamp);
        }
    }

    function revokeRole(bytes32 role, address account) external onlyAdmin {
        require(account != address(0), "AccessControl: zero account");
        require(!(role == ADMIN_ROLE && account == msg.sender), "AccessControl: cannot self-revoke admin");
        if (_roles[role][account]) {
            _roles[role][account] = false;
            if (_primaryRole[account] == role) {
                _primaryRole[account] = bytes32(0);
            }
            emit RoleRevoked(role, account, msg.sender, block.timestamp);
        }
    }
}

