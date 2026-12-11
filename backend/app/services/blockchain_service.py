from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional

from web3 import Web3

from app.config import BASE_DIR, settings


class BlockchainService:
    """Real Web3.py integration with Hardhat/Ethereum Forensic Ledger smart contracts."""

    def __init__(self) -> None:
        self.rpc_url = settings.BLOCKCHAIN_RPC_URL
        self.deployments_file = Path(settings.BLOCKCHAIN_DEPLOYMENTS_FILE)
        if not self.deployments_file.is_absolute():
            self.deployments_file = (BASE_DIR / "backend" / self.deployments_file).resolve()
        self.artifacts_dir = BASE_DIR / "blockchain" / "artifacts" / "contracts"
        self._w3: Optional[Web3] = None

    def _get_web3(self) -> Web3:
        if self._w3 is None:
            self._w3 = Web3(Web3.HTTPProvider(self.rpc_url, request_kwargs={"timeout": 5}))
        return self._w3

    def _load_deployment(self) -> Optional[Dict[str, Any]]:
        if not self.deployments_file.exists():
            return None
        try:
            return json.loads(self.deployments_file.read_text(encoding="utf-8"))
        except Exception:
            return None

    def _load_abi(self, sol_file: str, contract_name: str) -> List[Dict[str, Any]]:
        abi_path = self.artifacts_dir / sol_file / f"{contract_name}.json"
        if not abi_path.exists():
            raise FileNotFoundError(f"Compiled contract ABI not found at {abi_path}")
        data = json.loads(abi_path.read_text(encoding="utf-8"))
        return data["abi"]

    def check_health(self) -> Dict[str, Any]:
        deployment = self._load_deployment()
        try:
            w3 = self._get_web3()
            connected = w3.is_connected()
            if not connected:
                return {
                    "connected": False,
                    "rpc_url": self.rpc_url,
                    "chain_id": settings.BLOCKCHAIN_CHAIN_ID,
                    "block_number": None,
                    "contracts_deployed": bool(deployment),
                    "contracts": deployment.get("contracts", {}) if deployment else {},
                    "status": "offline",
                }
            block_num = w3.eth.block_number
            return {
                "connected": True,
                "rpc_url": self.rpc_url,
                "chain_id": w3.eth.chain_id,
                "block_number": block_num,
                "contracts_deployed": bool(deployment),
                "contracts": deployment.get("contracts", {}) if deployment else {},
                "status": "online" if deployment else "node_online_contracts_not_deployed",
            }
        except Exception as exc:
            return {
                "connected": False,
                "rpc_url": self.rpc_url,
                "chain_id": settings.BLOCKCHAIN_CHAIN_ID,
                "block_number": None,
                "contracts_deployed": bool(deployment),
                "contracts": deployment.get("contracts", {}) if deployment else {},
                "status": f"offline ({exc})",
            }

    def _get_contract(self, sol_file: str, contract_name: str, deployment_key: Optional[str] = None):
        w3 = self._get_web3()
        if not w3.is_connected():
            raise RuntimeError("Blockchain node is offline.")
        deployment = self._load_deployment()
        if not deployment:
            raise RuntimeError("Smart contracts are not deployed (deployments/localhost.json missing).")
        key = deployment_key or contract_name
        addr = deployment["contracts"].get(key)
        if not addr:
            raise RuntimeError(f"Contract '{key}' address missing from deployment file.")
        abi = self._load_abi(sol_file, contract_name)
        return w3, w3.eth.contract(address=Web3.to_checksum_address(addr), abi=abi), deployment

    def _resolve_sender_address(self, w3: Web3, deployment: Dict[str, Any], preferred_address: Optional[str], role_key: str) -> str:
        accounts = w3.eth.accounts
        if preferred_address:
            cs = Web3.to_checksum_address(preferred_address)
            if cs in accounts:
                return cs
        role_addr = deployment.get("roleAccounts", {}).get(role_key)
        if role_addr and Web3.to_checksum_address(role_addr) in accounts:
            return Web3.to_checksum_address(role_addr)
        if accounts:
            return accounts[0]
        raise RuntimeError("No unlocked signer account available on blockchain node.")

    @staticmethod
    def _to_bytes32(hex_str: str) -> bytes:
        clean = hex_str[2:] if hex_str.startswith("0x") else hex_str
        if len(clean) != 64:
            raise ValueError(f"Expected 32-byte hex string, got length {len(clean)}")
        return bytes.fromhex(clean)

    def _send_tx(self, w3: Web3, fn_call, from_addr: str, private_key: str = "") -> Dict[str, Any]:
        if private_key:
            nonce = w3.eth.get_transaction_count(from_addr)
            tx = fn_call.build_transaction(
                {
                    "from": from_addr,
                    "nonce": nonce,
                    "chainId": w3.eth.chain_id,
                    "gas": 1_500_000,
                    "gasPrice": w3.eth.gas_price,
                }
            )
            signed = w3.eth.account.sign_transaction(tx, private_key=private_key)
            tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
        else:
            tx_hash = fn_call.transact({"from": from_addr, "gas": 1_500_000})
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)
        if receipt.status != 1:
            raise RuntimeError(f"Blockchain transaction reverted: {tx_hash.hex()}")
        h = tx_hash.hex()
        if not h.startswith("0x"):
            h = "0x" + h
        return {
            "tx_hash": h,
            "block_number": receipt.blockNumber,
            "gas_used": receipt.gasUsed,
            "from_address": from_addr,
            "status": "confirmed",
            "receipt": receipt,
        }

    def grant_role_onchain(self, role_name: str, account_address: str) -> Dict[str, Any]:
        w3, ac, deployment = self._get_contract("AccessControl.sol", "ForensicAccessControl")
        admin_addr = self._resolve_sender_address(w3, deployment, None, "admin")
        role_map = {
            "Administrator": ac.functions.ADMIN_ROLE().call(),
            "Evidence Officer": ac.functions.OFFICER_ROLE().call(),
            "Authorized Custodian": ac.functions.CUSTODIAN_ROLE().call(),
            "Court Officer": ac.functions.COURT_ROLE().call(),
        }
        role_bytes = role_map.get(role_name)
        if not role_bytes:
            raise ValueError(f"Unsupported role '{role_name}'")
        target = Web3.to_checksum_address(account_address)
        if ac.functions.hasRole(role_bytes, target).call():
            return {"status": "already_granted", "tx_hash": None}
        res = self._send_tx(w3, ac.functions.grantRole(role_bytes, target), admin_addr, settings.ADMIN_SIGNER_PRIVATE_KEY)
        return res

    def register_evidence(
        self,
        evidence_code: str,
        case_code: str,
        sha256_hex: str,
        ipfs_cid: str,
        merkle_root_hex: str,
        custodian_wallet: Optional[str] = None,
    ) -> Dict[str, Any]:
        w3, registry, deployment = self._get_contract("EvidenceRegistry.sol", "EvidenceRegistry")
        sender = self._resolve_sender_address(w3, deployment, custodian_wallet, "custodian1")
        # Ensure sender has CUSTODIAN_ROLE on-chain if using default accounts
        sha_b32 = self._to_bytes32(sha256_hex)
        root_b32 = self._to_bytes32(merkle_root_hex)
        return self._send_tx(
            w3,
            registry.functions.registerEvidence(evidence_code, case_code, sha_b32, ipfs_cid, root_b32, sender),
            sender,
            settings.CUSTODIAN1_SIGNER_PRIVATE_KEY,
        )

    def register_merkle_root(
        self,
        batch_code: str,
        case_code: str,
        merkle_root_hex: str,
        leaf_count: int,
        signer_wallet: Optional[str] = None,
    ) -> Dict[str, Any]:
        w3, merkle, deployment = self._get_contract("MerkleVerification.sol", "MerkleVerification")
        sender = self._resolve_sender_address(w3, deployment, signer_wallet, "custodian1")
        root_b32 = self._to_bytes32(merkle_root_hex)
        return self._send_tx(
            w3,
            merkle.functions.registerMerkleRoot(batch_code, case_code, root_b32, leaf_count),
            sender,
        )

    def request_transfer(
        self,
        evidence_code: str,
        from_wallet: Optional[str],
        to_wallet: Optional[str],
        reason: str,
    ) -> Dict[str, Any]:
        w3, custody, deployment = self._get_contract("ChainOfCustody.sol", "ChainOfCustody")
        sender = self._resolve_sender_address(w3, deployment, from_wallet, "custodian1")
        recipient = self._resolve_sender_address(w3, deployment, to_wallet, "custodian2")
        res = self._send_tx(
            w3,
            custody.functions.requestTransfer(evidence_code, recipient, reason),
            sender,
        )
        # Extract transferId from TransferRequested event
        logs = custody.events.TransferRequested().process_receipt(res["receipt"])
        onchain_id = logs[0]["args"]["transferId"] if logs else None
        res["onchain_transfer_id"] = int(onchain_id) if onchain_id is not None else None
        return res

    def authorize_transfer(self, onchain_transfer_id: int, approved: bool, remarks: str) -> Dict[str, Any]:
        w3, custody, deployment = self._get_contract("ChainOfCustody.sol", "ChainOfCustody")
        admin_addr = self._resolve_sender_address(w3, deployment, None, "admin")
        return self._send_tx(
            w3,
            custody.functions.authorizeTransfer(onchain_transfer_id, approved, remarks),
            admin_addr,
            settings.ADMIN_SIGNER_PRIVATE_KEY,
        )

    def accept_transfer(self, onchain_transfer_id: int, recipient_wallet: Optional[str], remarks: str) -> Dict[str, Any]:
        w3, custody, deployment = self._get_contract("ChainOfCustody.sol", "ChainOfCustody")
        recipient = self._resolve_sender_address(w3, deployment, recipient_wallet, "custodian2")
        return self._send_tx(
            w3,
            custody.functions.acceptTransfer(onchain_transfer_id, remarks),
            recipient,
            settings.CUSTODIAN2_SIGNER_PRIVATE_KEY,
        )

    def reject_incoming_transfer(self, onchain_transfer_id: int, recipient_wallet: Optional[str], remarks: str) -> Dict[str, Any]:
        w3, custody, deployment = self._get_contract("ChainOfCustody.sol", "ChainOfCustody")
        recipient = self._resolve_sender_address(w3, deployment, recipient_wallet, "custodian2")
        return self._send_tx(
            w3,
            custody.functions.rejectIncomingTransfer(onchain_transfer_id, remarks),
            recipient,
        )

    def record_verification(
        self,
        evidence_code: str,
        computed_sha256_hex: str,
        hash_match: bool,
        custody_valid: bool,
        merkle_valid: bool,
        outcome: str,
        court_wallet: Optional[str] = None,
    ) -> Dict[str, Any]:
        w3, registry, deployment = self._get_contract("EvidenceRegistry.sol", "EvidenceRegistry")
        court_addr = self._resolve_sender_address(w3, deployment, court_wallet, "courtOfficer")
        comp_b32 = self._to_bytes32(computed_sha256_hex)
        return self._send_tx(
            w3,
            registry.functions.recordVerification(
                evidence_code, comp_b32, hash_match, custody_valid, merkle_valid, outcome
            ),
            court_addr,
            settings.COURT_SIGNER_PRIVATE_KEY,
        )

    def verify_evidence_onchain(self, evidence_code: str, candidate_sha256_hex: Optional[str] = None) -> Dict[str, Any]:
        try:
            w3, registry, _ = self._get_contract("EvidenceRegistry.sol", "EvidenceRegistry")
            exists = registry.functions.evidenceExists(evidence_code).call()
            if not exists:
                return {"available": True, "exists": False, "hash_match": False}
            rec = registry.functions.getEvidence(evidence_code).call()
            onchain_sha = "0x" + rec[2].hex()
            hash_match = False
            if candidate_sha256_hex:
                cand = candidate_sha256_hex.lower()
                if not cand.startswith("0x"):
                    cand = "0x" + cand
                hash_match = onchain_sha.lower() == cand
            return {
                "available": True,
                "exists": True,
                "evidence_id": rec[0],
                "case_id": rec[1],
                "sha256_hash": onchain_sha,
                "ipfs_cid": rec[3],
                "merkle_root": "0x" + rec[4].hex(),
                "registered_by": rec[5],
                "current_custodian": rec[6],
                "registered_at": rec[7],
                "hash_match": hash_match,
            }
        except Exception as exc:
            return {"available": False, "exists": False, "hash_match": False, "error": str(exc)}

    def verify_merkle_proof_onchain(self, merkle_root: str, leaf_hash: str, proof: List[str]) -> Optional[bool]:
        try:
            _, merkle, _ = self._get_contract("MerkleVerification.sol", "MerkleVerification")
            root_b32 = self._to_bytes32(merkle_root)
            leaf_b32 = self._to_bytes32(leaf_hash)
            proof_b32 = [self._to_bytes32(p) for p in proof]
            return bool(merkle.functions.verifyProof(root_b32, leaf_b32, proof_b32).call())
        except Exception:
            return None


blockchain_service = BlockchainService()

