import { SupportCenter } from "@/components/support/support-center"

export const metadata = {
  title: "Support Center",
  description: "Manage and track your support tickets",
}

export default function SupportPage() {
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto">
        <SupportCenter />
      </div>
    </div>
  )
}
