import type { Metadata } from "next";
import { AdminApp } from "@/components/admin-app";

export const metadata: Metadata = {
  title: "CRUNCHiLL 營運後台",
};

export default function AdminPage() {
  return <AdminApp />;
}
