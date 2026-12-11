from __future__ import annotations

import hashlib
from typing import Dict, List


def compute_leaf_hash(evidence_code: str, sha256_hex: str, ipfs_cid: str) -> str:
    """
    Deterministic leaf hashing convention:
      leaf = SHA256(utf8(f"{evidence_code}:{sha256_hex.lower()}:{ipfs_cid}"))
    Returns 0x-prefixed lowercase 64-hex string compatible with Solidity bytes32.
    """
    payload = f"{evidence_code}:{sha256_hex.lower()}:{ipfs_cid}".encode("utf-8")
    return "0x" + hashlib.sha256(payload).hexdigest()


def _hash_pair_sorted(a_hex: str, b_hex: str) -> str:
    """Sorted-pair SHA-256 matching MerkleVerification.sol verifyProof()."""
    a_bytes = bytes.fromhex(a_hex[2:] if a_hex.startswith("0x") else a_hex)
    b_bytes = bytes.fromhex(b_hex[2:] if b_hex.startswith("0x") else b_hex)
    if a_bytes <= b_bytes:
        combined = a_bytes + b_bytes
    else:
        combined = b_bytes + a_bytes
    return "0x" + hashlib.sha256(combined).hexdigest()


def build_merkle_tree(items: List[Dict[str, str]]) -> Dict:
    """
    Build a deterministic SHA-256 Merkle tree from evidence items:
      items: [{evidence_code, sha256, ipfs_cid}]
    Items are sorted by evidence_code before tree construction.
    """
    if not items:
        raise ValueError("Cannot build Merkle tree from empty list.")

    sorted_items = sorted(items, key=lambda x: x["evidence_code"])
    leaves = []
    for item in sorted_items:
        leaf_hash = compute_leaf_hash(
            item["evidence_code"],
            item["sha256"],
            item.get("ipfs_cid") or "",
        )
        leaves.append(
            {
                "evidence_code": item["evidence_code"],
                "sha256": item["sha256"].lower(),
                "ipfs_cid": item.get("ipfs_cid") or "",
                "leaf_hash": leaf_hash,
            }
        )

    levels: List[List[str]] = [[entry["leaf_hash"] for entry in leaves]]
    current = levels[0][:]

    while len(current) > 1:
        if len(current) % 2 == 1:
            current.append(current[-1])
        next_level = []
        for i in range(0, len(current), 2):
            next_level.append(_hash_pair_sorted(current[i], current[i + 1]))
        levels.append(next_level)
        current = next_level

    return {
        "merkle_root": current[0],
        "leaf_count": len(leaves),
        "leaves": leaves,
        "levels": levels,
    }


def generate_merkle_proof(items: List[Dict[str, str]], target_evidence_code: str) -> Dict:
    tree = build_merkle_tree(items)
    leaves = tree["leaves"]
    idx = next((i for i, x in enumerate(leaves) if x["evidence_code"] == target_evidence_code), None)
    if idx is None:
        raise ValueError(f"Evidence {target_evidence_code} not in Merkle batch.")

    proof: List[str] = []
    current_idx = idx
    levels = tree["levels"]

    for level in levels[:-1]:
        working = level[:]
        if len(working) % 2 == 1:
            working.append(working[-1])
        sibling_idx = current_idx + 1 if current_idx % 2 == 0 else current_idx - 1
        proof.append(working[sibling_idx])
        current_idx //= 2

    return {
        "merkle_root": tree["merkle_root"],
        "leaf_hash": leaves[idx]["leaf_hash"],
        "proof": proof,
        "leaf_count": tree["leaf_count"],
    }


def verify_merkle_proof(merkle_root: str, leaf_hash: str, proof: List[str]) -> bool:
    computed = leaf_hash.lower()
    if not computed.startswith("0x"):
        computed = "0x" + computed
    root_norm = merkle_root.lower()
    if not root_norm.startswith("0x"):
        root_norm = "0x" + root_norm

    for sibling in proof:
        sib_norm = sibling.lower()
        if not sib_norm.startswith("0x"):
            sib_norm = "0x" + sib_norm
        computed = _hash_pair_sorted(computed, sib_norm)

    return computed == root_norm

