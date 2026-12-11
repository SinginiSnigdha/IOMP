import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ProtectedRoute } from "./ProtectedRoute";

import { Login, roleHomeRoute } from "../pages/auth/Login";
import { Register } from "../pages/auth/Register";
import { ForgotPassword } from "../pages/auth/ForgotPassword";
import { PendingApproval } from "../pages/auth/PendingApproval";
import { AccessDenied } from "../pages/auth/AccessDenied";

import { AdminDashboard } from "../pages/administrator/AdminDashboard";
import { UserManagement } from "../pages/administrator/UserManagement";
import { RegistrationRequests } from "../pages/administrator/RegistrationRequests";
import { RoleManagement } from "../pages/administrator/RoleManagement";
import { TransferApprovals } from "../pages/administrator/TransferApprovals";
import { AuditLogs } from "../pages/administrator/AuditLogs";
import { SystemSettings } from "../pages/administrator/SystemSettings";

import { OfficerDashboard } from "../pages/evidence-officer/OfficerDashboard";
import { InvestigationStatus } from "../pages/evidence-officer/InvestigationStatus";

import { CustodianDashboard } from "../pages/custodian/CustodianDashboard";
import { UploadEvidence } from "../pages/custodian/UploadEvidence";
import { TransferEvidence } from "../pages/custodian/TransferEvidence";
import { TransfersListPage } from "../pages/custodian/TransfersListPage";

import { CourtDashboard } from "../pages/court-officer/CourtDashboard";
import { EvidenceVerification } from "../pages/court-officer/EvidenceVerification";
import { BlockchainVerification } from "../pages/court-officer/BlockchainVerification";
import { VerificationHistory } from "../pages/court-officer/VerificationHistory";

import { CasesPage } from "../pages/shared/CasesPage";
import { EvidenceRegistryPage } from "../pages/shared/EvidenceRegistryPage";
import { ChainOfCustodyPage } from "../pages/shared/ChainOfCustodyPage";
import { ReportsPage } from "../pages/shared/ReportsPage";
import { Profile } from "../pages/shared/Profile";
import { NotificationsPage } from "../pages/shared/Notifications";
import { HelpPage } from "../pages/shared/Help";

const RootRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={roleHomeRoute(user.role_name)} replace />;
};

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/pending-approval" element={<PendingApproval />} />
      <Route path="/access-denied" element={<AccessDenied />} />

      {/* Administrator */}
      <Route path="/admin" element={<ProtectedRoute allowedRoles={["Administrator"]}><AdminDashboard /></ProtectedRoute>} />
      <Route path="/admin/users" element={<ProtectedRoute allowedRoles={["Administrator"]}><UserManagement /></ProtectedRoute>} />
      <Route path="/admin/registrations" element={<ProtectedRoute allowedRoles={["Administrator"]}><RegistrationRequests /></ProtectedRoute>} />
      <Route path="/admin/roles" element={<ProtectedRoute allowedRoles={["Administrator"]}><RoleManagement /></ProtectedRoute>} />
      <Route path="/admin/cases" element={<ProtectedRoute allowedRoles={["Administrator"]}><CasesPage title="Case Management" /></ProtectedRoute>} />
      <Route path="/admin/evidence" element={<ProtectedRoute allowedRoles={["Administrator"]}><EvidenceRegistryPage /></ProtectedRoute>} />
      <Route path="/admin/custody" element={<ProtectedRoute allowedRoles={["Administrator"]}><ChainOfCustodyPage /></ProtectedRoute>} />
      <Route path="/admin/transfers" element={<ProtectedRoute allowedRoles={["Administrator"]}><TransferApprovals /></ProtectedRoute>} />
      <Route path="/admin/audit-logs" element={<ProtectedRoute allowedRoles={["Administrator"]}><AuditLogs /></ProtectedRoute>} />
      <Route path="/admin/reports" element={<ProtectedRoute allowedRoles={["Administrator"]}><ReportsPage title="Administrative & Forensic Reports" /></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute allowedRoles={["Administrator"]}><SystemSettings /></ProtectedRoute>} />

      {/* Evidence Officer (Strictly Read-Only) */}
      <Route path="/officer" element={<ProtectedRoute allowedRoles={["Evidence Officer"]}><OfficerDashboard /></ProtectedRoute>} />
      <Route path="/officer/cases" element={<ProtectedRoute allowedRoles={["Evidence Officer"]}><CasesPage title="Assigned Investigation Cases (Read-Only)" /></ProtectedRoute>} />
      <Route path="/officer/evidence" element={<ProtectedRoute allowedRoles={["Evidence Officer"]}><EvidenceRegistryPage title="Evidence Registry (Read-Only)" /></ProtectedRoute>} />
      <Route path="/officer/custody" element={<ProtectedRoute allowedRoles={["Evidence Officer"]}><ChainOfCustodyPage /></ProtectedRoute>} />
      <Route path="/officer/status" element={<ProtectedRoute allowedRoles={["Evidence Officer"]}><InvestigationStatus /></ProtectedRoute>} />

      {/* Authorized Custodian */}
      <Route path="/custodian" element={<ProtectedRoute allowedRoles={["Authorized Custodian"]}><CustodianDashboard /></ProtectedRoute>} />
      <Route path="/custodian/cases" element={<ProtectedRoute allowedRoles={["Authorized Custodian"]}><CasesPage title="Assigned Cases" /></ProtectedRoute>} />
      <Route path="/custodian/upload" element={<ProtectedRoute allowedRoles={["Authorized Custodian"]}><UploadEvidence /></ProtectedRoute>} />
      <Route path="/custodian/evidence" element={<ProtectedRoute allowedRoles={["Authorized Custodian"]}><EvidenceRegistryPage mineOnly title="My Evidence in Custody" /></ProtectedRoute>} />
      <Route path="/custodian/custody" element={<ProtectedRoute allowedRoles={["Authorized Custodian"]}><ChainOfCustodyPage /></ProtectedRoute>} />
      <Route path="/custodian/transfer" element={<ProtectedRoute allowedRoles={["Authorized Custodian"]}><TransferEvidence /></ProtectedRoute>} />
      <Route path="/custodian/incoming-transfers" element={<ProtectedRoute allowedRoles={["Authorized Custodian"]}><TransfersListPage direction="incoming" /></ProtectedRoute>} />
      <Route path="/custodian/outgoing-transfers" element={<ProtectedRoute allowedRoles={["Authorized Custodian"]}><TransfersListPage direction="outgoing" /></ProtectedRoute>} />
      <Route path="/custodian/reports" element={<ProtectedRoute allowedRoles={["Authorized Custodian"]}><ReportsPage title="Evidence Reports" /></ProtectedRoute>} />

      {/* Court Officer */}
      <Route path="/court" element={<ProtectedRoute allowedRoles={["Court Officer"]}><CourtDashboard /></ProtectedRoute>} />
      <Route path="/court/cases" element={<ProtectedRoute allowedRoles={["Court Officer"]}><CasesPage title="Submitted Cases" /></ProtectedRoute>} />
      <Route path="/court/verify" element={<ProtectedRoute allowedRoles={["Court Officer"]}><EvidenceVerification /></ProtectedRoute>} />
      <Route path="/court/custody" element={<ProtectedRoute allowedRoles={["Court Officer"]}><ChainOfCustodyPage /></ProtectedRoute>} />
      <Route path="/court/blockchain" element={<ProtectedRoute allowedRoles={["Court Officer"]}><BlockchainVerification /></ProtectedRoute>} />
      <Route path="/court/history" element={<ProtectedRoute allowedRoles={["Court Officer"]}><VerificationHistory /></ProtectedRoute>} />
      <Route path="/court/reports" element={<ProtectedRoute allowedRoles={["Court Officer"]}><ReportsPage title="Court Verification Reports" /></ProtectedRoute>} />

      {/* Shared authenticated pages */}
      <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
      <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
      <Route path="/help" element={<ProtectedRoute><HelpPage /></ProtectedRoute>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

