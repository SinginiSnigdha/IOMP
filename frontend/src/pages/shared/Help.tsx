import React from "react";

export const HelpPage: React.FC = () => (
  <div className="space-y-6">
    <div>
      <h1 className="text-2xl font-bold text-[#0F172A]">Help & Forensic Workflow Guide</h1>
      <p className="text-sm text-slate-500">Operational procedures for Forensic Ledger roles</p>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      {[
        {
          title: "1. Evidence Acquisition & Encryption",
          body: "Authorized Custodians upload digital artifacts to assigned cases. The backend computes a streaming SHA-256 hash of original bytes, encrypts the payload with AES-256-GCM using a wrapped 256-bit DEK, pins the encrypted object to IPFS (CIDv1), updates the deterministic SHA-256 Merkle tree, and commits the hash & CID to EvidenceRegistry.sol.",
        },
        {
          title: "2. Three-Step Chain of Custody Transfer",
          body: "Transfers require: (1) Current Authorized Custodian initiates request, (2) Administrator authorizes or rejects the transfer, and (3) Receiving Authorized Custodian accepts or rejects custody. Original custody never changes until final acceptance is recorded.",
        },
        {
          title: "3. Evidence Officer (Strictly Read-Only)",
          body: "Evidence Officers inspect assigned cases, evidence metadata, integrity status, and custody timelines in strictly read-only mode. All upload, modification, deletion, approval, and transfer controls are disabled and enforced on backend APIs.",
        },
        {
          title: "4. Independent Court Verification",
          body: "Court Officers retrieve encrypted evidence from IPFS, decrypt under controlled key access, recompute SHA-256, validate Merkle proofs, check blockchain commitments, and verify custody continuity. Technical integrity verification does not independently establish legal admissibility.",
        },
      ].map((card) => (
        <div key={card.title} className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#0F172A]">{card.title}</h2>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">{card.body}</p>
        </div>
      ))}
    </div>
  </div>
);

