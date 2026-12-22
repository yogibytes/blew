import { SettingsPanel } from '@/components/merchant-dashboard/settings-panel'
import { getMerchantSettingsData } from '@/lib/merchant/data'

export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  const data = await getMerchantSettingsData()
  return <SettingsPanel data={data} />
}
