import { Studio } from "@/components/studio";

export default function Shop() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && process.env.SUPABASE_SECRET_KEY);
  return <Studio mode="shop" configured={configured} />;
}
