import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QUERY_KEYS } from "./keys";

export type WaitlistEntry = {
  id: string;
  email: string;
  created_at: string;
};

export type ApplicationStatus = "new" | "reviewed" | "rejected";

export type Application = {
  id: string;
  name: string;
  email: string;
  role: string;
  linkedin_url: string;
  cover_letter: string;
  resume_url: string | null;
  created_at: string;
  status: ApplicationStatus;
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw Object.assign(new Error(`Request to ${url} failed`), { status: res.status });
  return res.json();
}

// ── Queries ──────────────────────────────────────────────────────────────────

export function useAdminWaitlist() {
  return useQuery({
    queryKey: QUERY_KEYS.adminWaitlist,
    queryFn: async ({ signal }) =>
      (await request<{ data: WaitlistEntry[] | null }>("/api/admin/waitlist", { signal })).data ?? [],
  });
}

export function useAdminApplications() {
  return useQuery({
    queryKey: QUERY_KEYS.adminApplications,
    queryFn: async ({ signal }) =>
      (await request<{ data: Application[] | null }>("/api/admin/applications", { signal })).data ?? [],
  });
}

// ── Mutations ────────────────────────────────────────────────────────────────

export function useDeleteWaitlistEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`/api/admin/waitlist/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminWaitlist }),
  });
}

export function useDeleteApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`/api/admin/applications/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminApplications }),
  });
}

export function useSetApplicationStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ApplicationStatus }) =>
      request(`/api/admin/applications/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminApplications }),
  });
}
