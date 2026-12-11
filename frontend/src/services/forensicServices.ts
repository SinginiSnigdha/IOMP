import { api } from "./api";
import type { User } from "../types";

export const authService = {
  async login(payload: { identifier: string; password: string; remember_me: boolean; wallet_address?: string }) {
    const { data } = await api.post<{ access_token: string; expires_in: number; user: User }>("/auth/login", payload);
    return data;
  },
  async register(payload: {
    full_name: string;
    email: string;
    phone_number: string;
    department: string;
    employee_id: string;
    requested_role: string;
    password: string;
    confirm_password: string;
    wallet_address?: string;
    supporting_doc_name?: string;
  }) {
    const { data } = await api.post("/auth/register", payload);
    return data;
  },
  async forgotPassword(email: string) {
    const { data } = await api.post("/auth/forgot-password", { email });
    return data;
  },
  async me() {
    const { data } = await api.get<User>("/auth/me");
    return data;
  },
  async updateWallet(wallet_address: string) {
    const { data } = await api.put<User>("/auth/me/wallet", { wallet_address });
    return data;
  },
  async logout() {
    await api.post("/auth/logout");
  },
};

export const adminService = {
  async listRegistrations(status?: string) {
    const { data } = await api.get("/admin/registrations", { params: status ? { status } : {} });
    return data.items;
  },
  async reviewRegistration(id: number, payload: { approved: boolean; assigned_role?: string; review_notes: string }) {
    const { data } = await api.post(`/admin/registrations/${id}/review`, payload);
    return data;
  },
  async listUsers(params?: { role?: string; status?: string }) {
    const { data } = await api.get("/admin/users", { params });
    return data.items;
  },
  async assignRole(userId: number, role_name: string) {
    const { data } = await api.patch(`/admin/users/${userId}/role`, { role_name });
    return data;
  },
  async updateUserStatus(userId: number, payload: { status: string; is_active: boolean; reason?: string }) {
    const { data } = await api.patch(`/admin/users/${userId}/status`, payload);
    return data;
  },
  async listRoles() {
    const { data } = await api.get("/admin/roles");
    return data.items;
  },
  async getAuditLogs(params?: { action?: string; status?: string; limit?: number }) {
    const { data } = await api.get("/admin/audit-logs", { params });
    return data.items;
  },
  async getSecurityAlerts() {
    const { data } = await api.get("/admin/security-alerts");
    return data;
  },
  async resolveAlert(id: number) {
    const { data } = await api.patch(`/admin/security-alerts/${id}/resolve`);
    return data;
  },
  async getSystemHealth() {
    const { data } = await api.get("/admin/system-health");
    return data;
  },
};

export const caseService = {
  async list(params?: { status?: string; q?: string }) {
    const { data } = await api.get("/cases", { params });
    return data.items;
  },
  async get(id: number) {
    const { data } = await api.get(`/cases/${id}`);
    return data;
  },
  async create(payload: {
    title: string;
    description: string;
    category: string;
    department: string;
    priority: string;
    assigned_user_ids: number[];
  }) {
    const { data } = await api.post("/cases", payload);
    return data;
  },
  async update(id: number, payload: Record<string, string>) {
    const { data } = await api.patch(`/cases/${id}`, payload);
    return data;
  },
  async assign(id: number, user_ids: number[]) {
    const { data } = await api.post(`/cases/${id}/assign`, { user_ids });
    return data;
  },
  async listAssignableUsers() {
    const { data } = await api.get("/cases/assignable-users");
    return data.items;
  },
  async listCaseCustodians(caseId: number) {
    const { data } = await api.get(`/cases/${caseId}/custodians`);
    return data.items;
  },
};

export const evidenceService = {
  async list(params?: {
    case_id?: number;
    status?: string;
    category?: string;
    mine_only?: boolean;
    q?: string;
    page?: number;
    page_size?: number;
  }) {
    const { data } = await api.get("/evidence", { params });
    return data;
  },
  async get(id: number) {
    const { data } = await api.get(`/evidence/${id}`);
    return data;
  },
  async upload(formData: FormData) {
    const { data } = await api.post("/evidence/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 120000,
    });
    return data;
  },
  async getMerkleProof(id: number) {
    const { data } = await api.get(`/evidence/${id}/merkle-proof`);
    return data;
  },
  async downloadDecrypted(id: number, filename: string) {
    const res = await api.get(`/evidence/${id}/download`, { responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

export const custodyService = {
  async getTimeline(evidenceId: number) {
    const { data } = await api.get(`/custody/evidence/${evidenceId}`);
    return data;
  },
  async listAll(limit = 100) {
    const { data } = await api.get("/custody/all", { params: { limit } });
    return data.items;
  },
  async listTransfers(params?: { direction?: string; status?: string }) {
    const { data } = await api.get("/transfers", { params });
    return data.items;
  },
  async requestTransfer(payload: { evidence_id: number; to_user_id: number; reason: string }) {
    const { data } = await api.post("/transfers/request", payload);
    return data;
  },
  async authorizeTransfer(transferId: number, payload: { approved: boolean; remarks: string }) {
    const { data } = await api.post(`/transfers/${transferId}/authorize`, payload);
    return data;
  },
  async respondTransfer(transferId: number, payload: { accept: boolean; remarks: string }) {
    const { data } = await api.post(`/transfers/${transferId}/respond`, payload);
    return data;
  },
};

export const verificationService = {
  async verifyEvidence(evidenceId: number, notes?: string) {
    const { data } = await api.post(`/verification/evidence/${evidenceId}`, { notes });
    return data;
  },
  async history(params?: { evidence_id?: number; outcome?: string }) {
    const { data } = await api.get("/verification/history", { params });
    return data.items;
  },
  async blockchainCheck(evidenceId: number) {
    const { data } = await api.get(`/verification/blockchain/${evidenceId}`);
    return data;
  },
};

export const reportService = {
  async list() {
    const { data } = await api.get("/reports");
    return data.items;
  },
  async generate(payload: { report_type: string; case_id?: number; evidence_id?: number; title?: string }) {
    const { data } = await api.post("/reports/generate", payload);
    return data;
  },
  async download(id: number, reportCode: string) {
    const res = await api.get(`/reports/${id}/download`, { responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${reportCode}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

export const dashboardService = {
  async summary() {
    const { data } = await api.get("/dashboard/summary");
    return data;
  },
  async search(q: string) {
    const { data } = await api.get("/search", { params: { q } });
    return data;
  },
};

