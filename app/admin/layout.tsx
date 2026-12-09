import { QueryProvider } from "@/components/QueryProvider";

/** The admin dashboard reads its lists through React Query. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <QueryProvider>{children}</QueryProvider>;
}
